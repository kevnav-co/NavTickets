-- =============================================================================
-- 055 — Inventario real: descuento de stock, historial de movimientos y aviso
--       de stock bajo
-- =============================================================================
-- Hasta ahora `order_inventory_lines` solo registraba qué repuestos se usaron en
-- una orden: el stock (`inventory_items.quantity`) se llevaba a mano y nada avisaba
-- cuando bajaba del mínimo (revisión del código, 08/12/2026, §1.3).
--
-- Esta migración:
--   1. `inventory_movements`: historial de cada cambio de stock causado por una
--      orden (quién, cuándo, cuánto y cómo quedó). Solo lectura por la API; lo
--      escriben los triggers. No tiene FK a `orders` para que el historial
--      sobreviva al borrado de la orden (guarda su número).
--   2. Trigger en `order_inventory_lines`:
--        - INSERT: descuenta `quantity_out` del repuesto;
--        - UPDATE: ajusta la diferencia (o devuelve al repuesto anterior y
--          descuenta del nuevo si cambió el repuesto); sin cambios no hace nada,
--          así el upsert de la cola sin conexión no descuenta dos veces;
--        - DELETE: devuelve la cantidad (también al borrar la orden, en cascada).
--      SECURITY DEFINER: el técnico registra repuestos pero no puede editar el
--      stock directamente (RLS de la 014).
--      El stock puede quedar negativo: el repuesto ya se usó en campo y el número
--      negativo señala que el inventario no cuadra.
--   3. Trigger en `inventory_items`: cuando un repuesto CRUZA su mínimo
--      (`low_stock_threshold` > 0), aviso en la campana para admin y aux_admin de
--      la empresa. Solo al cruzar: no se repite mientras siga bajo el mínimo, ni
--      salta para los repuestos que ya estaban bajo el mínimo antes de esta
--      migración.
--
-- Las 233 líneas registradas antes de esta migración NO se descuentan: ese stock
-- se ajustaba a mano. El descuento automático empieza con las líneas nuevas.
-- Idempotente.
-- =============================================================================

-- ─── 1) Historial de movimientos ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id        uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  inventory_item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  -- Negativo: salida hacia una orden. Positivo: devolución.
  quantity_delta    numeric NOT NULL,
  quantity_after    numeric NOT NULL,
  reason            text NOT NULL CHECK (reason IN ('order_line_added', 'order_line_changed', 'order_line_removed')),
  order_id          uuid,
  order_number      integer,
  actor_auth_id     uuid,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inventory_movements_item_idx    ON public.inventory_movements (inventory_item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS inventory_movements_company_idx ON public.inventory_movements (company_id, created_at DESC);

ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inventory_movements FROM anon, authenticated;
GRANT SELECT ON public.inventory_movements TO authenticated;

DROP POLICY IF EXISTS inventory_movements_read ON public.inventory_movements;
CREATE POLICY inventory_movements_read ON public.inventory_movements
  FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() OR public.current_user_role() = 'super_admin');

-- ─── 2) Mover stock (uso interno de los triggers) ────────────────────────────
CREATE OR REPLACE FUNCTION public.inventory_move(p_item uuid, p_delta numeric, p_reason text, p_order uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_company uuid;
  v_after   numeric;
BEGIN
  IF p_delta IS NULL OR p_delta = 0 THEN
    RETURN;
  END IF;

  UPDATE public.inventory_items
     SET quantity = quantity + p_delta, updated_at = now()
   WHERE id = p_item
  RETURNING company_id, quantity INTO v_company, v_after;

  -- Repuesto borrado (las líneas se borran en cascada con él): nada que registrar.
  IF NOT FOUND THEN
    RETURN;
  END IF;

  INSERT INTO public.inventory_movements
    (company_id, inventory_item_id, quantity_delta, quantity_after, reason, order_id, order_number, actor_auth_id)
  VALUES
    (v_company, p_item, p_delta, v_after, p_reason, p_order,
     -- Al borrar la orden, sus líneas caen en cascada cuando la orden ya no existe:
     -- el número se toma del movimiento anterior de esa misma orden.
     COALESCE((SELECT o.order_number FROM public.orders o WHERE o.id = p_order),
              (SELECT m.order_number FROM public.inventory_movements m
                WHERE m.order_id = p_order AND m.order_number IS NOT NULL
                ORDER BY m.id DESC LIMIT 1)),
     auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.inventory_move(uuid, numeric, text, uuid) FROM PUBLIC, anon, authenticated;

-- ─── 3) Líneas de repuestos de una orden → stock ─────────────────────────────
CREATE OR REPLACE FUNCTION public.inventory_apply_order_line()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.inventory_move(NEW.inventory_item_id, -NEW.quantity_out, 'order_line_added', NEW.order_id);
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.inventory_move(OLD.inventory_item_id, OLD.quantity_out, 'order_line_removed', OLD.order_id);
  ELSIF NEW.inventory_item_id IS DISTINCT FROM OLD.inventory_item_id THEN
    PERFORM public.inventory_move(OLD.inventory_item_id, OLD.quantity_out, 'order_line_changed', OLD.order_id);
    PERFORM public.inventory_move(NEW.inventory_item_id, -NEW.quantity_out, 'order_line_changed', NEW.order_id);
  ELSIF NEW.quantity_out IS DISTINCT FROM OLD.quantity_out THEN
    PERFORM public.inventory_move(NEW.inventory_item_id, OLD.quantity_out - NEW.quantity_out, 'order_line_changed', NEW.order_id);
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.inventory_apply_order_line() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_inventory_apply_order_line ON public.order_inventory_lines;
CREATE TRIGGER trg_inventory_apply_order_line
  AFTER INSERT OR UPDATE OF inventory_item_id, quantity_out OR DELETE ON public.order_inventory_lines
  FOR EACH ROW EXECUTE FUNCTION public.inventory_apply_order_line();

-- ─── 4) Aviso de stock bajo ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.inventory_low_stock_notify()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_was_low boolean := OLD.low_stock_threshold > 0 AND OLD.quantity <= OLD.low_stock_threshold;
  v_is_low  boolean := NEW.low_stock_threshold > 0 AND NEW.quantity <= NEW.low_stock_threshold;
  v_title   text;
  v_body    text;
BEGIN
  IF NOT v_is_low OR v_was_low THEN
    RETURN NULL;
  END IF;

  v_title := 'Stock bajo: ' || NEW.name;
  v_body  := format('Quedan %s %s (mínimo %s). Revisa la reposición.',
                    trim_scale(NEW.quantity), NEW.unit, trim_scale(NEW.low_stock_threshold));

  INSERT INTO public.notifications (company_id, user_id, title, body, text, path, type, read)
  SELECT NEW.company_id, u.id, v_title, v_body, v_title, '/inventory/' || NEW.id, 'alert', false
  FROM public.users u
  WHERE u.company_id = NEW.company_id
    AND u.role IN ('admin', 'aux_admin');

  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.inventory_low_stock_notify() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_inventory_low_stock_notify ON public.inventory_items;
CREATE TRIGGER trg_inventory_low_stock_notify
  AFTER UPDATE OF quantity, low_stock_threshold ON public.inventory_items
  FOR EACH ROW EXECUTE FUNCTION public.inventory_low_stock_notify();

-- ─── 5) Tiempo real: el historial se ve al instante en el detalle del repuesto ─
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.inventory_movements;
EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
END $$;

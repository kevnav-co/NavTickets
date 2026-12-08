-- =============================================================================
-- 056 — Endurecimiento de la base (revisión del código del 08/12/2026, §4 y §5)
-- =============================================================================
-- Sin cambios de comportamiento para la app, salvo el arreglo de la §5: borrar
-- notificaciones propias, que nunca funcionó en producción.
--
-- 1. `search_path` fijo en las 9 funciones que el asesor de Supabase marcaba
--    (`function_search_path_mutable`). Solo `ALTER FUNCTION … SET`, sin tocar
--    los cuerpos.
-- 2. Las funciones SECURITY DEFINER dejan de poder llamarse sin sesión (rol
--    `anon`, `anon_security_definer_function_executable`). El rol `anon` ya no
--    tiene permiso de lectura sobre ninguna tabla de `public`, así que las
--    políticas que usan estos helpers no se evalúan para él: esto solo cierra
--    la puerta de llamarlas directamente por /rest/v1/rpc. Los helpers y las
--    RPC conservan el permiso para `authenticated`; las funciones de trigger no
--    lo necesitan (el permiso de ejecución se comprueba al crear el trigger, no
--    al dispararlo).
-- 3. Políticas RLS que recalculaban `auth.uid()` en cada fila
--    (`auth_rls_initplan`): ahora `(select auth.uid())` / `(select helper())`,
--    que Postgres calcula una vez por consulta. Mismo significado, salvo que
--    `equipment_orders` y `task_participants` pasan a usar
--    `current_company_id()` y así respetan la suspensión de empresas (054).
-- 4. `companies`: las dos políticas SELECT y las dos UPDATE que se solapaban
--    (`multiple_permissive_policies`) se unifican en una por acción, solo para
--    `authenticated`. Mismo resultado.
-- 5. `notif_delete_own` (solo existía en producción) comparaba `auth.uid()` con
--    `notifications.user_id`, que es el id de la fila de `users`: ningún usuario
--    podía borrar sus notificaciones (0 filas, sin error). Ahora compara con
--    `current_user_id()`.
-- 6. Índices para las 13 claves foráneas sin índice (`unindexed_foreign_keys`).
--    Los índices «sin uso» que señala el asesor se conservan: las tablas son
--    pequeñas y las estadísticas, recientes; varios sirven a consultas raras pero
--    necesarias (p. ej. `idx_prt_token` para el reseteo de clave).
--
-- No incluido: mover `pg_net` fuera de `public` (requiere revisar todos los
-- triggers que la usan) ni la protección de claves filtradas de Auth (es un
-- ajuste del panel, no de la base). Idempotente.
-- =============================================================================

-- ─── 1) search_path fijo ─────────────────────────────────────────────────────
ALTER FUNCTION public.update_updated_at_column()          SET search_path = public, pg_temp;
ALTER FUNCTION public.normalize_company_config()          SET search_path = public, pg_temp;
ALTER FUNCTION public.default_built_in_tabs()             SET search_path = public, pg_temp;
ALTER FUNCTION public.assistant_working_hours_valid(jsonb) SET search_path = public, pg_temp;
ALTER FUNCTION public.assistant_service_types_valid(jsonb) SET search_path = public, pg_temp;
ALTER FUNCTION public.request_is_service_role()           SET search_path = public, pg_temp;
ALTER FUNCTION public.try_parse_date(text)                SET search_path = public, pg_temp;
ALTER FUNCTION public.try_parse_time(text)                SET search_path = public, pg_temp;
DO $$
BEGIN
  -- Solo existe donde se aplicaron las migraciones de soporte del equipo local.
  IF to_regprocedure('public.support_tickets_touch()') IS NOT NULL THEN
    ALTER FUNCTION public.support_tickets_touch() SET search_path = public, pg_temp;
  END IF;
END $$;

-- ─── 2) Funciones SECURITY DEFINER: fuera del rol anon ───────────────────────
DO $$
DECLARE
  f text;
  -- Helpers de RLS y RPC que la app llama con sesión: siguen para authenticated.
  helpers text[] := ARRAY[
    'public.current_company_id()', 'public.current_user_id()', 'public.current_user_role()',
    'public.user_can(text)', 'public.is_accounting_manager()',
    'public.admin_impersonate_start(uuid, public.user_role)', 'public.admin_impersonate_stop()'];
  -- Funciones de trigger: nadie las llama directamente.
  triggers text[] := ARRAY[
    'public.companies_restrict_identity_update()', 'public.log_order_seguimiento()',
    'public.orders_set_number()', 'public.prevent_self_privilege_escalation()',
    'public.support_message_notify_author()', 'public.support_ticket_status_notify()'];
BEGIN
  FOREACH f IN ARRAY helpers LOOP
    IF to_regprocedure(f) IS NOT NULL THEN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f);
    END IF;
  END LOOP;
  FOREACH f IN ARRAY triggers LOOP
    IF to_regprocedure(f) IS NOT NULL THEN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    END IF;
  END LOOP;
END $$;

-- ─── 3) Políticas que recalculaban auth.uid() por fila ───────────────────────
DROP POLICY IF EXISTS notifications_view_own ON public.notifications;
CREATE POLICY notifications_view_own ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = (SELECT public.current_user_id()));

DROP POLICY IF EXISTS users_read ON public.users;
CREATE POLICY users_read ON public.users
  FOR SELECT TO authenticated
  USING (
    supabase_auth_id = (SELECT auth.uid())
    OR company_id = (SELECT public.current_company_id())
    OR (SELECT public.current_user_role()) = 'super_admin'
  );

DROP POLICY IF EXISTS equipment_orders_view_same_company ON public.equipment_orders;
CREATE POLICY equipment_orders_view_same_company ON public.equipment_orders
  FOR SELECT TO authenticated
  USING (order_id IN (SELECT o.id FROM public.orders o WHERE o.company_id = (SELECT public.current_company_id())));

DROP POLICY IF EXISTS task_participants_view_same_company ON public.task_participants;
CREATE POLICY task_participants_view_same_company ON public.task_participants
  FOR SELECT TO authenticated
  USING (task_id IN (SELECT t.id FROM public.tasks t WHERE t.company_id = (SELECT public.current_company_id())));

DROP POLICY IF EXISTS "Users see own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users see own push subscriptions" ON public.push_subscriptions
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT public.current_user_id())
    OR (
      company_id = (SELECT public.current_company_id())
      AND (SELECT public.current_user_role()) IN ('admin', 'developer', 'super_admin')
    )
  );

DROP POLICY IF EXISTS "Users insert own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users insert own push subscriptions" ON public.push_subscriptions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT public.current_user_id()));

DROP POLICY IF EXISTS "Users delete own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users delete own push subscriptions" ON public.push_subscriptions
  FOR DELETE TO authenticated
  USING (user_id = (SELECT public.current_user_id()));

-- ─── 4) companies: una política por acción ───────────────────────────────────
DROP POLICY IF EXISTS users_can_view_own_company   ON public.companies;
DROP POLICY IF EXISTS companies_superadmin_select  ON public.companies;
DROP POLICY IF EXISTS companies_read               ON public.companies;
CREATE POLICY companies_read ON public.companies
  FOR SELECT TO authenticated
  USING (
    id = (SELECT public.current_company_id())
    OR (SELECT public.current_user_role()) = 'super_admin'
  );

DROP POLICY IF EXISTS companies_self_update_own    ON public.companies;
DROP POLICY IF EXISTS companies_superadmin_update  ON public.companies;
DROP POLICY IF EXISTS companies_update             ON public.companies;
CREATE POLICY companies_update ON public.companies
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.current_user_role()) = 'super_admin'
    OR (id = (SELECT public.current_company_id()) AND (SELECT public.current_user_role()) IN ('admin', 'developer'))
  )
  WITH CHECK (
    (SELECT public.current_user_role()) = 'super_admin'
    OR (id = (SELECT public.current_company_id()) AND (SELECT public.current_user_role()) IN ('admin', 'developer'))
  );

DROP POLICY IF EXISTS companies_superadmin_insert ON public.companies;
CREATE POLICY companies_superadmin_insert ON public.companies
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_user_role()) = 'super_admin');

-- ─── 5) Borrar notificaciones propias ────────────────────────────────────────
DROP POLICY IF EXISTS notif_delete_own ON public.notifications;
CREATE POLICY notif_delete_own ON public.notifications
  FOR DELETE TO authenticated
  USING (user_id = (SELECT public.current_user_id()));

-- ─── 6) Índices de claves foráneas ───────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_assistant_conversations_client ON public.assistant_conversations (client_id);
CREATE INDEX IF NOT EXISTS idx_assistant_messages_company     ON public.assistant_messages (company_id);
CREATE INDEX IF NOT EXISTS idx_assistant_settings_updated_by  ON public.assistant_settings (updated_by);
CREATE INDEX IF NOT EXISTS idx_assistant_codes_company        ON public.assistant_verification_codes (company_id);
CREATE INDEX IF NOT EXISTS idx_expenses_order                 ON public.expenses (order_id);
CREATE INDEX IF NOT EXISTS idx_seguimientos_user              ON public.seguimientos (user_id);
CREATE INDEX IF NOT EXISTS idx_service_requests_client        ON public.service_requests (client_id);
CREATE INDEX IF NOT EXISTS idx_service_requests_created_by    ON public.service_requests (created_by);
CREATE INDEX IF NOT EXISTS idx_service_requests_order         ON public.service_requests (order_id);
CREATE INDEX IF NOT EXISTS idx_service_requests_technician    ON public.service_requests (proposed_technician_id);
CREATE INDEX IF NOT EXISTS idx_service_requests_reviewed_by   ON public.service_requests (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_support_messages_user          ON public.support_messages (user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user           ON public.support_tickets (user_id);

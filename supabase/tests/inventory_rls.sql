-- =============================================================================
-- Prueba del inventario real (migración 055): descuento de stock por las líneas de
-- repuestos de una orden, historial de movimientos y aviso de stock bajo.
-- Requiere supabase_stubs.sql + migraciones.
--   psql -d nt -f supabase/tests/inventory_rls.sql
-- =============================================================================
\set ON_ERROR_STOP 1
GRANT USAGE ON SCHEMA public TO authenticated, anon;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
-- La 055 deja el historial en solo lectura; la línea anterior se lo vuelve a dar.
REVOKE ALL ON public.inventory_movements FROM authenticated;
GRANT SELECT ON public.inventory_movements TO authenticated;

INSERT INTO companies (id, name) VALUES
 ('5d000000-0000-0000-0000-00000000000a','Inventario A'),
 ('5d000000-0000-0000-0000-00000000000b','Inventario B')
 ON CONFLICT (id) DO NOTHING;
INSERT INTO users (id, company_id, name, role, username, supabase_auth_id) VALUES
 ('5d000000-0000-0000-0001-000000000001','5d000000-0000-0000-0000-00000000000a','Tec A','technician','inv_teca','5d000000-0000-0000-00a0-000000000001'),
 ('5d000000-0000-0000-0001-000000000002','5d000000-0000-0000-0000-00000000000a','Admin A','admin','inv_adma','5d000000-0000-0000-00a0-000000000002'),
 ('5d000000-0000-0000-0001-000000000003','5d000000-0000-0000-0000-00000000000a','Aux A','aux_admin','inv_auxa','5d000000-0000-0000-00a0-000000000003'),
 ('5d000000-0000-0000-0001-000000000004','5d000000-0000-0000-0000-00000000000b','Tec B','technician','inv_tecb','5d000000-0000-0000-00a0-000000000004');
INSERT INTO orders (id, company_id, name, scheduled_date, time_slot) VALUES
 ('5d000000-0000-0000-0002-00000000000a','5d000000-0000-0000-0000-00000000000a','Orden A1','2030-01-07','08:00'),
 ('5d000000-0000-0000-0002-00000000000c','5d000000-0000-0000-0000-00000000000a','Orden A2','2030-01-07','09:00');
INSERT INTO inventory_items (id, company_id, name, unit, quantity, unit_cost, low_stock_threshold) VALUES
 ('5d000000-0000-0000-0003-00000000000a','5d000000-0000-0000-0000-00000000000a','Filtro','unidad',10,5000,4),
 ('5d000000-0000-0000-0003-00000000000b','5d000000-0000-0000-0000-00000000000a','Correa','unidad',3,9000,0),
 ('5d000000-0000-0000-0003-00000000000c','5d000000-0000-0000-0000-00000000000b','Aceite B','litro',20,1000,2);

CREATE OR REPLACE FUNCTION pg_temp.expect_eq(sql text, expected text, label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN EXECUTE sql INTO v;
  IF v IS DISTINCT FROM expected THEN RAISE EXCEPTION 'FALLO: % → %, esperado %', label, v, expected; END IF;
  RAISE NOTICE 'OK  % = %', label, v;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.expect_fail(sql text, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE sql; EXCEPTION WHEN others THEN RAISE NOTICE 'OK  bloqueado: % [%]', label, SQLERRM; RETURN; END;
  RAISE EXCEPTION 'FALLO: % debía ser rechazado', label;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.expect_rows(sql text, n int, label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE c int;
BEGIN EXECUTE 'with r as (' || sql || ' returning 1) select count(*) from r' INTO c;
  IF c <> n THEN RAISE EXCEPTION 'FALLO: % → % filas, esperado %', label, c, n; END IF;
  RAISE NOTICE 'OK  % = % filas', label, c;
END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO authenticated, anon;

-- 1) El técnico registra repuestos: el stock baja aunque él no pueda editar el stock
SET ROLE authenticated;
SET request.jwt.claim.sub = '5d000000-0000-0000-00a0-000000000001';
SELECT pg_temp.expect_rows($q$update inventory_items set quantity = 99 where id = '5d000000-0000-0000-0003-00000000000a'$q$, 0, 'técnico edita el stock a mano');
INSERT INTO order_inventory_lines (id, order_id, inventory_item_id, quantity_out, unit_cost_snapshot) VALUES
 ('5d000000-0000-0000-0004-000000000001','5d000000-0000-0000-0002-00000000000a','5d000000-0000-0000-0003-00000000000a',2,5000);
SELECT pg_temp.expect_eq($q$select quantity::text from inventory_items where id = '5d000000-0000-0000-0003-00000000000a'$q$, '8', 'agregar 2 filtros descuenta (10 → 8)');
SELECT pg_temp.expect_eq($q$select quantity_delta || '/' || quantity_after || '/' || reason || '/' || (order_number is not null)::text || '/' || actor_auth_id from inventory_movements order by id desc limit 1$q$,
  '-2/8/order_line_added/true/5d000000-0000-0000-00a0-000000000001', 'movimiento con cantidad, saldo, orden y autor');

-- 2) Cambiar la cantidad ajusta solo la diferencia
UPDATE order_inventory_lines SET quantity_out = 3 WHERE id = '5d000000-0000-0000-0004-000000000001';
SELECT pg_temp.expect_eq($q$select quantity::text from inventory_items where id = '5d000000-0000-0000-0003-00000000000a'$q$, '7', 'pasar de 2 a 3 descuenta 1 más');

-- 3) El reenvío de la cola sin conexión (upsert sin cambios) no descuenta otra vez
INSERT INTO order_inventory_lines (id, order_id, inventory_item_id, quantity_out, unit_cost_snapshot) VALUES
 ('5d000000-0000-0000-0004-000000000001','5d000000-0000-0000-0002-00000000000a','5d000000-0000-0000-0003-00000000000a',3,5000)
 ON CONFLICT (id) DO UPDATE SET quantity_out = EXCLUDED.quantity_out, unit_cost_snapshot = EXCLUDED.unit_cost_snapshot;
SELECT pg_temp.expect_eq($q$select quantity::text || '/' || (select count(*) from inventory_movements where inventory_item_id = '5d000000-0000-0000-0003-00000000000a') from inventory_items where id = '5d000000-0000-0000-0003-00000000000a'$q$,
  '7/2', 'upsert repetido: mismo stock y sin movimiento nuevo');

-- 4) Cambiar el repuesto de la línea devuelve al anterior y descuenta del nuevo
UPDATE order_inventory_lines SET inventory_item_id = '5d000000-0000-0000-0003-00000000000b', quantity_out = 1 WHERE id = '5d000000-0000-0000-0004-000000000001';
SELECT pg_temp.expect_eq($q$select string_agg(name || '=' || quantity, ',' order by name) from inventory_items where company_id = '5d000000-0000-0000-0000-00000000000a'$q$,
  'Correa=2,Filtro=10', 'cambio de repuesto: filtro vuelve a 10, correa baja a 2');

-- 5) Quitar la línea devuelve el stock
DELETE FROM order_inventory_lines WHERE id = '5d000000-0000-0000-0004-000000000001';
SELECT pg_temp.expect_eq($q$select quantity::text from inventory_items where id = '5d000000-0000-0000-0003-00000000000b'$q$, '3', 'quitar la línea devuelve la correa');

-- 6) Aviso de stock bajo solo al cruzar el mínimo (filtro: mínimo 4)
INSERT INTO order_inventory_lines (order_id, inventory_item_id, quantity_out) VALUES
 ('5d000000-0000-0000-0002-00000000000a','5d000000-0000-0000-0003-00000000000a',6);
RESET ROLE;
SELECT pg_temp.expect_eq($q$select string_agg(u.username, ',' order by u.username) || ' | ' || min(n.title) || ' | ' || min(n.path) from notifications n join users u on u.id = n.user_id where n.path = '/inventory/5d000000-0000-0000-0003-00000000000a'$q$,
  'inv_adma,inv_auxa | Stock bajo: Filtro | /inventory/5d000000-0000-0000-0003-00000000000a', 'cruzar el mínimo avisa a admin y aux_admin');
SET ROLE authenticated;
SET request.jwt.claim.sub = '5d000000-0000-0000-00a0-000000000001';
INSERT INTO order_inventory_lines (order_id, inventory_item_id, quantity_out) VALUES
 ('5d000000-0000-0000-0002-00000000000c','5d000000-0000-0000-0003-00000000000a',1);
RESET ROLE;
SELECT pg_temp.expect_eq($q$select count(*)::text from notifications where path = '/inventory/5d000000-0000-0000-0003-00000000000a'$q$,
  '2', 'seguir bajando bajo el mínimo no repite el aviso');
SELECT pg_temp.expect_eq($q$select quantity::text from inventory_items where id = '5d000000-0000-0000-0003-00000000000a'$q$, '3', 'filtro en 3 (10 - 6 - 1)');

-- 7) Historial: solo lectura y solo de la propia empresa
SET ROLE authenticated;
SET request.jwt.claim.sub = '5d000000-0000-0000-00a0-000000000001';
SELECT pg_temp.expect_fail($q$insert into inventory_movements (company_id, inventory_item_id, quantity_delta, quantity_after, reason) values ('5d000000-0000-0000-0000-00000000000a','5d000000-0000-0000-0003-00000000000a',100,100,'order_line_added')$q$, 'técnico inventa un movimiento');
SELECT pg_temp.expect_fail($q$select public.inventory_move('5d000000-0000-0000-0003-00000000000a', 100, 'order_line_added', null)$q$, 'técnico llama a inventory_move');
SELECT pg_temp.expect_eq($q$select (count(*) > 0)::text from inventory_movements$q$, 'true', 'técnico A ve el historial de A');
SET request.jwt.claim.sub = '5d000000-0000-0000-00a0-000000000004';
SELECT pg_temp.expect_eq($q$select count(*)::text from inventory_movements$q$, '0', 'técnico B no ve el historial de A');
SELECT pg_temp.expect_fail($q$insert into order_inventory_lines (order_id, inventory_item_id, quantity_out) values ('5d000000-0000-0000-0002-00000000000a','5d000000-0000-0000-0003-00000000000c',1)$q$, 'técnico B usa su repuesto en una orden de A');
RESET ROLE;

-- 8) Borrar la orden devuelve el stock y conserva el historial
DELETE FROM orders WHERE id = '5d000000-0000-0000-0002-00000000000c';
SELECT pg_temp.expect_eq($q$select quantity::text from inventory_items where id = '5d000000-0000-0000-0003-00000000000a'$q$, '4', 'borrar la orden A2 devuelve 1 filtro');
SELECT pg_temp.expect_eq($q$select reason || '/' || quantity_delta || '/' || (order_number is not null)::text from inventory_movements where order_id = '5d000000-0000-0000-0002-00000000000c' order by id desc limit 1$q$,
  'order_line_removed/1/true', 'el historial de la orden borrada se conserva');

-- 9) Borrar un repuesto con líneas no falla (las líneas caen en cascada)
DELETE FROM inventory_items WHERE id = '5d000000-0000-0000-0003-00000000000a';
SELECT pg_temp.expect_eq($q$select count(*)::text from order_inventory_lines where inventory_item_id = '5d000000-0000-0000-0003-00000000000a'$q$, '0', 'repuesto borrado sin errores');

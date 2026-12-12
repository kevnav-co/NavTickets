-- =============================================================================
-- Prueba del endurecimiento de la base (migración 056). Requiere supabase_stubs.sql
-- + migraciones.
--   psql -d nt -f supabase/tests/hardening_rls.sql
-- =============================================================================
\set ON_ERROR_STOP 1
GRANT USAGE ON SCHEMA public TO authenticated, anon;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;

INSERT INTO companies (id, name) VALUES
 ('5e000000-0000-0000-0000-00000000000a','Endurecer A'),
 ('5e000000-0000-0000-0000-00000000000b','Endurecer B')
 ON CONFLICT (id) DO NOTHING;
INSERT INTO users (id, company_id, name, role, username, supabase_auth_id) VALUES
 ('5e000000-0000-0000-0001-000000000001','5e000000-0000-0000-0000-00000000000a','Tec A','technician','hd_teca','5e000000-0000-0000-00a0-000000000001'),
 ('5e000000-0000-0000-0001-000000000002','5e000000-0000-0000-0000-00000000000a','Admin A','admin','hd_adma','5e000000-0000-0000-00a0-000000000002'),
 ('5e000000-0000-0000-0001-000000000003','5e000000-0000-0000-0000-00000000000b','Admin B','admin','hd_admb','5e000000-0000-0000-00a0-000000000003');
INSERT INTO notifications (id, company_id, user_id, title, body, text, type) VALUES
 ('5e000000-0000-0000-0005-000000000001','5e000000-0000-0000-0000-00000000000a','5e000000-0000-0000-0001-000000000001','Para Tec A','-','-','info'),
 ('5e000000-0000-0000-0005-000000000002','5e000000-0000-0000-0000-00000000000a','5e000000-0000-0000-0001-000000000002','Para Admin A','-','-','info');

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

-- 1) search_path fijo en las funciones que marcaba el asesor
SELECT pg_temp.expect_eq($q$select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('update_updated_at_column','normalize_company_config','default_built_in_tabs',
    'assistant_working_hours_valid','assistant_service_types_valid','request_is_service_role','try_parse_date','try_parse_time')
    and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')$q$, '0', 'funciones sin search_path fijo');

-- 2) Sin sesión no se llaman las funciones privilegiadas
SET ROLE anon;
SELECT pg_temp.expect_fail($q$select public.current_company_id()$q$, 'anon llama a current_company_id');
SELECT pg_temp.expect_fail($q$select public.user_can('update_order')$q$, 'anon llama a user_can');
SELECT pg_temp.expect_fail($q$select public.admin_impersonate_start('5e000000-0000-0000-0000-00000000000a', 'admin')$q$, 'anon llama a admin_impersonate_start');
SELECT pg_temp.expect_fail($q$select public.admin_impersonate_stop()$q$, 'anon llama a admin_impersonate_stop');
RESET ROLE;

-- 3) Con sesión los helpers siguen funcionando y los triggers siguen disparando
SET ROLE authenticated;
SET request.jwt.claim.sub = '5e000000-0000-0000-00a0-000000000001';
SELECT pg_temp.expect_eq($q$select public.current_company_id()::text$q$, '5e000000-0000-0000-0000-00000000000a', 'técnico A: current_company_id');
SELECT pg_temp.expect_eq($q$select public.user_can('update_order')::text$q$, 'true', 'técnico A: user_can');
SET request.jwt.claim.sub = '5e000000-0000-0000-00a0-000000000002';  -- el admin crea órdenes
INSERT INTO orders (id, company_id, name, scheduled_date, time_slot) VALUES
 ('5e000000-0000-0000-0002-00000000000a','5e000000-0000-0000-0000-00000000000a','Orden A','2030-01-07','08:00');
SELECT pg_temp.expect_eq($q$select (order_number is not null)::text from orders where id = '5e000000-0000-0000-0002-00000000000a'$q$, 'true', 'el trigger de numeración sigue disparando');
SET request.jwt.claim.sub = '5e000000-0000-0000-00a0-000000000001';
SELECT pg_temp.expect_fail($q$update users set role = 'admin' where id = '5e000000-0000-0000-0001-000000000001'$q$, 'el trigger anti-escalada sigue disparando');

-- 4) Notificaciones: cada uno ve y borra solo las suyas (antes no se podía borrar ninguna)
SELECT pg_temp.expect_eq($q$select string_agg(title, ',') from notifications where company_id = '5e000000-0000-0000-0000-00000000000a'$q$, 'Para Tec A', 'técnico A ve solo su notificación');
SELECT pg_temp.expect_rows($q$delete from notifications where id = '5e000000-0000-0000-0005-000000000002'$q$, 0, 'técnico A borra la del admin');
SELECT pg_temp.expect_rows($q$delete from notifications where id = '5e000000-0000-0000-0005-000000000001'$q$, 1, 'técnico A borra la suya');

-- 5) companies: misma lectura y edición que antes, con una política por acción
SELECT pg_temp.expect_eq($q$select count(*)::text from companies where id::text like '5e000000%'$q$, '1', 'técnico A ve solo su empresa');
SELECT pg_temp.expect_rows($q$update companies set theme = theme where id = '5e000000-0000-0000-0000-00000000000a'$q$, 0, 'técnico A no edita su empresa');
SET request.jwt.claim.sub = '5e000000-0000-0000-00a0-000000000002';
SELECT pg_temp.expect_rows($q$update companies set theme = theme where id = '5e000000-0000-0000-0000-00000000000a'$q$, 1, 'admin A edita su empresa');
SELECT pg_temp.expect_rows($q$update companies set theme = theme where id = '5e000000-0000-0000-0000-00000000000b'$q$, 0, 'admin A no edita la empresa B');
SELECT pg_temp.expect_fail($q$insert into companies (name) values ('Nueva por admin')$q$, 'admin crea empresas');
RESET ROLE;
SELECT pg_temp.expect_eq($q$select string_agg(policyname || ':' || cmd, ',' order by policyname) from pg_policies where tablename = 'companies'$q$,
  'companies_read:SELECT,companies_superadmin_insert:INSERT,companies_update:UPDATE', 'una política por acción en companies');

-- 6) Índices de claves foráneas
SELECT pg_temp.expect_eq($q$select count(*)::text from pg_indexes where schemaname = 'public' and indexname in (
  'idx_assistant_conversations_client','idx_assistant_messages_company','idx_assistant_settings_updated_by','idx_assistant_codes_company',
  'idx_expenses_order','idx_seguimientos_user','idx_service_requests_client','idx_service_requests_created_by','idx_service_requests_order',
  'idx_service_requests_technician','idx_service_requests_reviewed_by','idx_support_messages_user','idx_support_tickets_user')$q$, '13', 'índices de claves foráneas');

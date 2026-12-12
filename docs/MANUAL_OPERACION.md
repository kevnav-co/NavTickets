# Manual de operación — NavTickets

Este manual describe cómo desplegar, operar y verificar la seguridad de NavTickets en producción.
No contiene valores de secretos: solo sus nombres y dónde se configuran.

## 1. Componentes

| Componente | Dónde vive | Responsabilidad |
|---|---|---|
| Frontend (PWA React) | Vercel | Interfaz, cola offline (IndexedDB) y sincronización |
| Endpoints `api/edge/*` | Vercel | Proxy Cuenti |
| Base de datos Postgres | Supabase (`hvysnxvuyexacktlwsbm`) | Datos multiempresa protegidos con RLS |
| Edge Functions | Supabase | Tareas programadas, avisos de asignación y soporte, alta de usuarios y empresas, claves |
| Storage | Supabase | Fotos de evidencia, firmas, logos |
| Push | Web Push (VAPID) via Edge Function `send-push` | Notificaciones a dispositivos suscritos |

La seguridad real está en la base de datos (RLS y triggers). La interfaz solo oculta opciones;
nunca debe considerarse una barrera de seguridad.

## 2. Inventario de secretos

| Nombre | Dónde se configura | Uso | Debe coincidir con |
|---|---|---|---|
| `WEBHOOK_SECRET` | Supabase (`supabase secrets`) | Autentica las Edge Functions que llaman los triggers (`on-*-assigned`, `support-*`, `service-request-notify`, `service-request-customer-notify`) y `send-push`. Sin él rechazan todo | Secreto `webhook_secret` de Vault |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | Supabase (`supabase secrets`) | Correo saliente: recuperación de clave, códigos del chat y aviso al cliente al confirmar o rechazar. **Configurados en producción el 18/11/2026** (envío real comprobado); sin ellos las funciones quedan en modo simulado | Cuenta de Gmail con verificación en dos pasos y contraseña de aplicación |
| `webhook_secret` (Vault) | Base de datos, Supabase Vault (`vault.create_secret` / `vault.update_secret`) | Lo envían los triggers a través de `public.webhook_secret()` (migración 044). En Supabase no se puede usar `ALTER DATABASE … SET app.webhook_secret` (permiso denegado) | `WEBHOOK_SECRET` |
| `CRON_SECRET` | Supabase (`supabase secrets`) | Autentica `task-scheduler` y `daily-expiration-check` | Secreto `cron_secret` de Vault |
| `cron_secret` (Vault) | Base de datos, Supabase Vault | Lo envían los jobs de `pg_cron` como `x-cron-secret` a través de `public.cron_secret()` (migración 047) | `CRON_SECRET` |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel (env); automático en Edge Functions | Acceso administrativo desde el servidor | Supabase → Settings → API |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Supabase (`supabase secrets`) | Envío de Web Push (VAPID) | Generados con `web-push generate-vapid-keys` |
| `CUENTI_API_TOKEN`, `CUENTI_EMPRESA_ID`, `CUENTI_USER_ID` | Vercel (env) | Proxy al ERP Cuenti | Cuenta Cuenti de la empresa |
| `CUENTI_COMPANY_ID` | Vercel (env) | Limita el proxy Cuenti a la empresa dueña | `companies.id` de esa empresa |

Retirados el 18/11/2026 por no usarse (comprobado en el código y en los paquetes desplegados): `ONESIGNAL_API_KEY`, `ONESIGNAL_APP_ID` y las siete `VITE_FIREBASE_*` de los secretos de Supabase, y las inyecciones de `VITE_FIREBASE_*` y `VITE_VAPID_KEY` de `vite.config.ts`. `SUPABASE_SERVICE_ROLE_KEY` de Vercel **sí** se usa (proxy de Cuenti, `api/edge/cuenti-proxy.ts`).

Reglas:
- Los secretos se generan con un generador criptográfico (`openssl rand -hex 32`) y se guardan en el gestor de contraseñas.
- Nunca se escriben en el repositorio, en tickets ni en chats. GitGuardian revisa cada PR.
- Las variables `VITE_*` se incrustan en el navegador: nunca deben contener secretos.

## 3. Despliegue de una versión

Orden obligatorio (lo compatible con la versión anterior va primero):

0. Desde la carpeta del repositorio, enlazar la CLI al proyecto de producción y comprobarlo:
   `npx supabase link --project-ref hvysnxvuyexacktlwsbm` y `npx supabase projects list`
   (el proyecto enlazado debe ser `hvysnxvuyexacktlwsbm`). La carpeta `supabase/.temp/` es local
   y no se versiona: nunca se debe confiar en un enlace heredado.
1. Respaldo de la base de datos (Supabase → Database → Backups, o `npx supabase db dump`).
2. Variables y secretos nuevos en Vercel y Supabase (no afectan producción hasta el despliegue).
3. Migraciones: revisar `npx supabase migration list` (o en el SQL Editor:
   `select version, name from supabase_migrations.schema_migrations order by version;`). Si la columna Remote está completa, usar
   `npx supabase db push`; si no, ejecutar en el SQL Editor solo las migraciones nuevas, en orden.
4. Edge Functions modificadas: `npx supabase functions deploy <nombre>`.
5. Ajustar los crons si cambió su autenticación (sección 5).
6. Mergear el PR en `main` y desplegar el frontend (`npm run deploy` si Vercel no lo hace solo).
7. Verificación (sección 6).

Reversión: en Vercel, promover el despliegue anterior; las migraciones son aditivas y cada una
documenta cómo desactivarse; restaurar el respaldo completo solo como último recurso.

## 4. Rotación de secretos

Rotar al menos una vez al año, al salir una persona con acceso o ante sospecha de filtración.

- `WEBHOOK_SECRET`: generar uno nuevo y actualizar en el mismo intervalo `supabase secrets set WEBHOOK_SECRET=…`
  y Vault (`select vault.update_secret(id, '<nuevo>') from vault.secrets where name = 'webhook_secret';`).
  Entre ambos cambios los avisos pueden fallar (no afecta los datos: los triggers nunca bloquean la
  escritura). Para comprobar que coinciden sin ver el valor: la API de secretos de Supabase devuelve el
  SHA-256 del valor, que se compara con `encode(extensions.digest(decrypted_secret, 'sha256'), 'hex')`
  de `vault.decrypted_secrets`. El valor no se guarda en ningún otro sitio: si se pierde, se rota.
- `CRON_SECRET`: actualizar `supabase secrets set CRON_SECRET=…` y Vault
  (`select vault.update_secret(id, '<nuevo>') from vault.secrets where name = 'cron_secret';`). Se
  comprueba igual que `WEBHOOK_SECRET`, comparando los SHA-256.
- Service role de Supabase: regenerar en Supabase → Settings → API y actualizar Vercel.
- VAPID keys: regenerar con `npx web-push generate-vapid-keys` y actualizar en Supabase secrets.
- Cuenti: regenerar en el proveedor y actualizar las variables.

## 5. Tareas programadas

| Job | Cadencia | Función |
|---|---|---|
| `task-scheduler` | `*/5 * * * *` | Recordatorios, vencimientos y tareas recurrentes |
| `daily-expiration-check` | `0 13 * * *` (08:00 Colombia) | Mantenimientos y garantías por vencer |

Los programa `pg_cron` (migración 047, jobs `task-scheduler` y `daily-expiration-check` en
`cron.job`). Cada job ejecuta `public.invoke_scheduled_function('<nombre>')`, que llama a la Edge
Function vía pg_net con `x-cron-secret` tomado de Vault; esa función solo admite estos dos nombres y
no es ejecutable desde la API. Las dos Edge Functions tienen `verify_jwt = false` y rechazan (401)
cualquier llamada sin `x-cron-secret` válido o la service role.

Para lanzar una ejecución a mano: `select public.invoke_scheduled_function('daily-expiration-check');`.

Historia: hasta el 17/11/2026 nunca se habían ejecutado en producción (pg_cron sin instalar, sin
jobs ni `CRON_SECRET`; la clave `schedule` de `config.toml` no la aplica la CLI). Además
`daily-expiration-check` pedía columnas inexistentes (`companies.whatsapp_number`,
`orders.equipment_name`). La primera ejecución avisó a los administradores de lo acumulado
(9 mantenimientos y 13 garantías). El correo y el WhatsApp a clientes siguen simulados.

Comprobación:

```sql
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 10;
select status_code, created from net._http_response order by created desc limit 10;
```

## 6. Verificación después de cada despliegue

Endpoints protegidos (deben responder 401 sin credenciales):

```bash
curl -i <APP_URL>/api/cuenti/clients
curl -i -X POST https://hvysnxvuyexacktlwsbm.supabase.co/functions/v1/on-order-assigned
curl -i -X POST https://hvysnxvuyexacktlwsbm.supabase.co/functions/v1/task-scheduler -H "Authorization: Bearer <ANON_KEY>"
```

Comprobaciones funcionales: iniciar sesión con cada rol, crear y cerrar una orden con equipos,
crear una tarea, enviar un push de prueba, abrir el mapa y revisar la consola del navegador.

## 7. Controles de seguridad automatizados

El CI (`.github/workflows/ci.yml`) bloquea un PR si falla cualquiera de estos controles:

- Tipos (`tsc --noEmit` en 0 errores), pruebas unitarias y build.
- Auditoría de dependencias de producción (`npm audit`).
- Migraciones 001 en adelante sobre Postgres 16 limpio y las pruebas de RLS:
  - `supabase/tests/users_rls.sql`: nadie cambia su propio rol ni salta de empresa.
  - `supabase/tests/tasks_rls.sql`: las tareas solo las modifican sus participantes.
  - `supabase/tests/accounting_rls.sql`: el libro de caja menor es inmutable y no permite fabricar saldo.
  - `supabase/tests/notifications_rls.sql`: nadie fabrica avisos a nombre de otro usuario.
  - `supabase/tests/service_requests_rls.sql`: el asistente nunca confirma; solo los gestores de la
    empresa ven, confirman y rechazan solicitudes; la disponibilidad respeta horario, días bloqueados,
    antelación y órdenes existentes.
- GitGuardian: detección de secretos en cada commit.

Para ejecutar las pruebas SQL en local se sigue la cabecera de cada archivo de `supabase/tests/`.

## 8. Respaldo y restauración

- Supabase realiza respaldos diarios; verificar su retención en Database → Backups.
- Antes de cada migración, respaldo manual (sección 3).
- Restaurar en un proyecto de prueba primero y validar con la sección 6 antes de tocar producción.

## 9. Respuesta a incidentes

1. Contener: si se sospecha filtración de un secreto, rotarlo de inmediato (sección 4).
2. Acotar: revisar Supabase → Logs (API, Auth, Edge Functions) y los registros de Vercel.
3. Corregir: preparar el arreglo en un PR con prueba de regresión; no aplicar cambios directos en producción.
4. Documentar: fecha, alcance, causa, corrección y acciones preventivas.

## 10. Asistente de ventas y servicio técnico

Estado: fases 1 (datos y reglas) y 2 (bandeja del administrador) **en producción desde el 17/11/2026**
(migraciones 042–046); fase 3 (chat web público, §10.6) **en producción desde el 18/11/2026** con el
proveedor simulado (migración 050 y Edge Function `assistant-chat`); fase 4 (configuración del
asistente y aviso al cliente, §10.7) **en producción desde el 18/11/2026** (migración 051 y Edge
Function `service-request-customer-notify`). Todo el código está en `main`. La pestaña y el chat solo
funcionan en empresas con `features.aiAssistant = true` (hoy, Plásticos del Sur). Plan completo:
documento «Asistente de ventas y servicio técnico» en Claude Docs.

### 10.1 Qué agrega la fase 1

| Objeto | Migración | Función |
|---|---|---|
| `service_requests` | 042 | Solicitud que deja el asistente o un gestor (llamada). Estados `borrador` → `pendiente` → `confirmada` / `rechazada` / `cancelada` |
| `assistant_conversations`, `assistant_messages` | 042 | Transcripción de cada conversación; retención por empresa (180 días por defecto) |
| `assistant_settings` | 042 | Horario laboral, servicios y duraciones, días bloqueados, antelación mínima, técnicos que atienden y zona horaria (`America/Bogota` por defecto) |
| `available_slots(empresa, desde, hasta, duración[, técnico])` | 043 | Huecos libres por técnico; rango máximo 31 días |
| `confirm_service_request(solicitud, fecha, hora, duración, técnico)` | 043 | Crea la orden en una sola transacción y marca la solicitud como confirmada |
| `reject_service_request(solicitud, motivo)` | 043 | Rechaza con motivo obligatorio |
| `purge_assistant_transcripts()` | 042 | Borra transcripciones vencidas (solo service role) |
| `confirm_service_request` tolerante al tipo de `orders.equipment_ids` | 045 | En producción es `text[]` (033 local) y en el repo `jsonb` (036); inserta con `jsonb_populate_record` |
| Pestaña «Solicitudes» (`/requests`) | 046 | Bandeja para gestores; visible con el permiso `MANAGE_SERVICE_REQUESTS` y la bandera `aiAssistant` |
| Trigger `trg_service_request_notify_webhook` + Edge Function `service-request-notify` | 046 | Push a admin, supervisor y aux_admin cuando una solicitud queda pendiente |

### 10.2 Controles de seguridad

- **El asistente nunca crea órdenes.** La service role (Edge Function del asistente) no tiene permiso
  de ejecución sobre `confirm_service_request` ni `reject_service_request`, y además esas funciones
  exigen un usuario con sesión. El trigger `service_requests_guard` impide marcar una solicitud como
  confirmada o rechazada fuera de ellas, incluso con la service role.
- **Gestores** = admin, supervisor, aux_admin, developer y super_admin en vista previa
  (`can_manage_service_requests()`), espejo del permiso `MANAGE_SERVICE_REQUESTS` de
  `src/permissions.ts`. Los técnicos no ven solicitudes ni transcripciones.
- **Sin UPDATE ni DELETE por la API** sobre solicitudes. Desde el navegador solo se crean solicitudes
  manuales en `pendiente` y a nombre propio. Una solicitud cerrada no admite cambios.
- **Disponibilidad sin fugas:** `available_slots` devuelve fecha, hora y técnicos libres, nunca datos
  de las órdenes que ocupan un hueco. La Edge Function del asistente debe reenviar al modelo solo
  fecha y hora.
- **Doble reserva:** la confirmación toma un candado por técnico y vuelve a comprobar el hueco; si
  otra orden lo ocupa, falla con «El técnico ya tiene una orden en ese horario».
- **Configuración:** solo admin y developer de la empresa la cambian; horario, servicios y zona
  horaria se validan en la base de datos.

### 10.3 Bandeja del administrador (fase 2)

- Pestaña «Solicitudes»: lista por estado (pendientes, confirmadas, rechazadas, en curso), detalle
  con los datos recogidos y la conversación con el asistente.
- Confirmar: el gestor elige técnico, fecha, hora y duración (puede abrir la agenda del técnico) y
  pulsa «Confirmar y crear la orden». La app avisa antes si el técnico ya tiene una orden en ese
  horario; la base de datos lo vuelve a comprobar. Al terminar abre la orden creada.
- Rechazar: exige motivo.
- «Nueva»: registra una solicitud recibida por teléfono, que queda pendiente.
- Confirmar, rechazar y registrar requieren conexión.
- La Edge Function `service-request-notify` recibe del trigger solo el id de la solicitud y la relee
  con la service role; no confía en el contenido de la petición.

### 10.4 Aplicación en producción (17/11/2026)

1. Respaldo puntual previo (no hay respaldos descargables en el plan actual): `companies` (`tabs`,
   `features`) y la definición de `default_built_in_tabs()`, guardados fuera del repositorio.
2. Migraciones 042, 043, 044, 045 y 046 por la API de administración, cada una en su transacción
   junto con su fila en `supabase_migrations.schema_migrations`.
3. Edge Functions: `service-request-notify` desplegada; `on-order-assigned` y `on-task-assigned`
   redesplegadas desde el repositorio; `verify_jwt = false` en esas tres y en `send-push`.
4. Frontend desplegado en Vercel producción (despliegue anterior para revertir:
   `dpl_6djgv9QRcJiC26SFZqgCpfbs1ESx`).
5. Prueba de extremo a extremo en Plásticos del Sur (empresa de demostración): solicitud
   «Prueba asistente (Claude)» confirmada como `pl_admin` → orden #46 para `pl_tec1` (24/11, 08:00)
   → `on-order-assigned` 200 → notificación interna y `send-push` 200. Solicitud «Prueba push
   gestores (Claude)» → `service-request-notify` 200 → `send-push` para los 3 gestores; después
   rechazada. Ambos registros se conservan como evidencia.

Verificación rápida:

```sql
select version from supabase_migrations.schema_migrations where version >= '042' order by 1;
select has_function_privilege('service_role', 'public.confirm_service_request(uuid,date,time,integer,uuid)', 'execute'),
       has_function_privilege('authenticated', 'public.webhook_secret()', 'execute');   -- ambas false
select status_code, left(content::text, 120) from net._http_response order by created desc limit 5;
```

Reversión: promover el despliegue anterior en Vercel; las migraciones son aditivas (la 044 solo
cambia de dónde leen el secreto las funciones de trigger). Apagar `aiAssistant` oculta la bandeja.

### 10.5 Avisos por webhook y push: fallos encontrados y corregidos (17/11/2026)

Ninguno de los avisos que salen de un trigger llegaba en producción, ni podía llegar un push a un
teléfono. Causas encontradas y corrección aplicada:

| Fallo | Corrección |
|---|---|
| `app.webhook_secret` sin configurar; Supabase no deja fijarlo (`permission denied to set parameter`) | Migración 044: el secreto vive en Vault (`webhook_secret`) y los triggers lo leen con `public.webhook_secret()`, que la API no puede ejecutar. Secreto nuevo en Vault y en `WEBHOOK_SECRET`, comprobado por SHA-256 |
| `on-order-assigned`, `on-task-assigned` y `send-push` con `verify_jwt = true`: el gateway cortaba las llamadas | `verify_jwt = false` (las funciones ya exigen el secreto); fijado también en `supabase/config.toml` |
| El paquete desplegado de `on-order-assigned` no conseguía llamar a `send-push` | Redespliegue desde el repositorio; la respuesta incluye ahora `pushStatus` para diagnosticar desde `net._http_response` |
| La tabla `push_subscriptions` no existía, aunque la 040 constaba como aplicada | Se volvió a aplicar la 040 (tabla, RLS y 3 políticas) |
| La app nunca creaba la suscripción del navegador ni la guardaba en `push_subscriptions` (solo copiaba el endpoint en `users.onesignal_player_id`) | `useWebPush` crea la suscripción con la clave VAPID y la guarda con el cliente de Supabase (idempotente por endpoint) |
| Las funciones de trigger de producción no tenían `search_path` fijo pese a la 039 | La 044 lo fija al recrearlas |

Pendiente: que cada usuario vuelva a activar las notificaciones (botón de campana del encabezado; en
iPhone, con la app instalada en la pantalla de inicio), porque hasta hoy ninguna suscripción se
guardaba. Después, `select count(*) from push_subscriptions;` debe crecer y el siguiente aviso llegará
al teléfono.

**Comprobación del 22/11/2026.** Solo había una suscripción, la del `superadmin`. Un push de prueba
enviado con `send-push` a ese usuario respondió `sent: 1, failed: 0`, así que la cadena del servidor
funciona. Para que el resto de usuarios se suscriba, la app muestra bajo el encabezado un aviso
(`src/utils/pushPrompt.ts`):

- Con el permiso sin pedir: «Activa las notificaciones…», con el botón **Activar**.
- En iPhone o iPad desde Safari sin instalar: cómo añadir la app a la pantalla de inicio, que es el
  único modo en que iOS admite push.
- «Ahora no» lo oculta 7 días en ese navegador. Si el permiso ya está concedido o bloqueado, el aviso
  no aparece; un bloqueo se revierte en los ajustes del navegador.

### 10.6 Chat web público (fase 3)

Estado: **en producción desde el 18/11/2026 con el proveedor simulado** (sin costo de modelo) para
Plásticos del Sur. La migración 050 está aplicada, `assistant-chat` desplegada con `verify_jwt = false`
y el frontend publicado (`dpl_DB3ZK2o1UEJJkc2NfMn6hgtmiJLq`; el anterior, para revertir, es
`dpl_AjsxiV4ioTaZAAKCktafiqLgMKoF`). Falta `ANTHROPIC_API_KEY`: hasta que se configure, cualquier
empresa que no sea de prueba recibe «no disponible» (503).

- **Enlace para clientes:** `https://navtickets.vercel.app/#/asistente/<slug>`. Solo responde para
  empresas con `features.aiAssistant = true`; para las demás muestra «Asistente no disponible», sin
  revelar si la empresa existe. La página se monta fuera de la sesión de la app.
- **Aviso de datos personales** antes del primer mensaje (Ley 1581 de 2012), con la retención de la
  empresa. **Pendiente: revisión del texto por quien lleve lo legal.**
- **Herramientas del modelo:** `consultar_disponibilidad` (solo fechas y horas libres, máximo 14 días),
  `identificar_cliente` (solo con correo verificado; devuelve el nombre del cliente y sus equipos) y
  `guardar_solicitud` (borrador o pendiente; nunca crea órdenes; una propuesta de hueco se vuelve a
  comprobar contra `available_slots`). La empresa y el cliente los fija el servidor.
- **Verificación de correo:** código de 6 dígitos por correo, guardado con hash (tabla
  `assistant_verification_codes`, sin acceso desde la API), 10 minutos de vigencia, 3 envíos por
  conversación y 5 intentos por código. Sin `GMAIL_USER`/`GMAIL_APP_PASSWORD` el correo queda en
  modo simulado y el código solo aparece en los logs de la función.
- **Límites:** 2.000 caracteres por mensaje; 30 mensajes y 300.000 tokens por conversación; 10
  conversaciones nuevas por IP y 300 por empresa en 24 horas; 4 rondas de herramientas por turno. La
  IP se guarda solo como hash con sal.
- **Retención:** pg_cron ejecuta `purge_assistant_transcripts()` a diario (09:00 UTC) y borra las
  conversaciones más antiguas que la retención de la empresa y los códigos vencidos.

Secretos y variables de la Edge Function (Supabase):

| Nombre | Uso |
|---|---|
| `LLM_PROVIDER` | Proveedor de todas las empresas: `anthropic` (si falta) u `openai-compatible` |
| `LLM_BASE_URL`, `LLM_MODEL` | Con `openai-compatible`: URL del endpoint y modelo. Con `anthropic`, `LLM_MODEL` es opcional (por defecto `claude-haiku-5-5`) |
| `LLM_API_KEY` | Clave del proveedor `openai-compatible`; si falta se usa `LLM_TEST_API_KEY` |
| `ANTHROPIC_API_KEY` | Clave de la API de Anthropic, solo con `LLM_PROVIDER=anthropic`. Sin ella, esas empresas reciben «no disponible» (503) |
| `ASSISTANT_SALT` | Sal para el hash de IP y de los códigos (`openssl rand -hex 32`). Si falta se usa `WEBHOOK_SECRET` |
| `ASSISTANT_ALLOWED_ORIGINS` | Orígenes extra permitidos por CORS, separados por comas (además de `APP_URL`) |
| `LLM_TEST_COMPANY_IDS` | Ids de empresas de prueba (separados por comas) |
| `LLM_TEST_PROVIDER` | `mock` (simulado, sin costo) u `openai-compatible`, solo para esas empresas. Una empresa real nunca usa un proveedor de pruebas |
| `LLM_TEST_BASE_URL`, `LLM_TEST_API_KEY`, `LLM_TEST_MODEL` | Solo con `openai-compatible` |

Configuración en producción (18/11/2026), comprobada comparando el SHA-256 de cada valor con el que
devuelve la API de secretos, sin mostrar los valores:

| Nombre | Valor configurado |
|---|---|
| `LLM_TEST_COMPANY_IDS` | `bb08edb1-3b01-4dcd-9ef5-03c7260883b5` (Plásticos del Sur) |
| `LLM_TEST_PROVIDER` | `openai-compatible` desde el 19/11/2026 (antes `mock`). Para volver al simulado: `mock` |
| `LLM_TEST_BASE_URL` | `https://openrouter.ai/api/v1` |
| `LLM_TEST_MODEL` | `nvidia/nemotron-3-ultra-550b-a55b:free` desde el 19/11/2026 (antes `openrouter/free`, que elegía un modelo distinto en cada llamada) |
| `LLM_TEST_API_KEY` | Clave de OpenRouter, guardada por el dueño directamente en Supabase |
| `ASSISTANT_SALT` | Generada con `openssl rand -hex 32` dentro del contenedor; solo existe en Supabase |
| `APP_URL` | `https://navtickets.vercel.app` (ya existía; es el origen permitido por CORS) |
| `ANTHROPIC_API_KEY` | **Sin configurar** |

**Nemotron para toda la app (decisión del dueño, 22/11/2026).** Mientras la app está en pruebas, todas
las empresas usan Nemotron gratuito por OpenRouter:

- `LLM_PROVIDER=openai-compatible`
- `LLM_BASE_URL=https://openrouter.ai/api/v1`
- `LLM_MODEL=nvidia/nemotron-3-ultra-550b-a55b:free`
- La clave sale de `LLM_TEST_API_KEY`, la misma de OpenRouter.

Plásticos del Sur sale de `LLM_TEST_COMPANY_IDS` y usa el proveedor por defecto, así que su chat
prueba el camino que seguirá cualquier empresa. **Riesgo a revisar antes de atender clientes reales:**
los modelos gratuitos pueden registrar o usar los mensajes para entrenar. Con nombres, teléfonos y
direcciones reales eso afecta a la Ley 1581 de 2012: hay que actualizar el aviso de datos o pasar a un
proveedor de pago. Para volver a Anthropic: `LLM_PROVIDER=anthropic` y `ANTHROPIC_API_KEY`.

**Prueba con OpenRouter gratuito (19/11/2026).** Tres turnos en el chat de Plásticos del Sur:

| Turno | Resultado |
|---|---|
| Pregunta por los servicios | Contestó con los servicios configurados |
| Pide disponibilidad | Llamó a `consultar_disponibilidad` y ofreció los huecos reales de la agenda (8–17 s por turno) |
| Deja los datos de la solicitud | La primera vez agotó los 2.048 tokens de salida y el asistente respondió con su mensaje de «respuesta incompleta», sin guardar nada a medias. Al repetirlo guardó la solicitud `3a881e62` en `pendiente`, con el hueco validado |

Esa variación se debe a que `openrouter/free` elige un modelo distinto en cada llamada. Para una demo más estable conviene fijar un modelo `:free` concreto que admita herramientas.

**Prueba con `nvidia/nemotron-3-ultra-550b-a55b:free` (19/11/2026), el modelo que queda configurado.** Los mismos tres turnos salieron bien a la primera:

| Turno | Resultado |
|---|---|
| Servicios | 5 s |
| Disponibilidad | 15 s, con huecos reales vía `consultar_disponibilidad` |
| Datos de la solicitud | 18 s. Guardó la solicitud `6086aee9` en `pendiente` con el hueco validado, y el resumen al cliente aclara que un administrador confirma la cita |

La conversación entera usó unos 14.900 tokens de entrada y 1.900 de salida.

Los modelos gratuitos pueden registrar o usar los mensajes, así que el código solo los permite en empresas de `LLM_TEST_COMPANY_IDS`. Con este proveedor la respuesta llega completa, sin streaming.

Procedimiento de despliegue seguido (repetible):

1. Comprobar que producción está en la 049 y que no existe `assistant_verification_codes`.
2. Aplicar la 050 en una sola transacción junto con
   `INSERT INTO supabase_migrations.schema_migrations (version, name) VALUES ('050','assistant_web')`.
3. Verificar: RLS activo y sin políticas en `assistant_verification_codes`, `anon` sin `EXECUTE` sobre
   `purge_assistant_transcripts()`, job `assistant-purge` (`0 9 * * *`) en `cron.job` y los 3 índices.
4. Fijar los secretos de la tabla anterior (`npx supabase secrets set …` o la API de secretos).
5. `npx supabase functions deploy assistant-chat --project-ref hvysnxvuyexacktlwsbm --no-verify-jwt`.
6. Desplegar el frontend (`npm run deploy`) y comprobar que se sirve el chunk
   `assets/js/PublicAssistantChat-*.js`.

Verificación de extremo a extremo hecha en producción:

| Prueba | Resultado |
|---|---|
| `init` con un slug inexistente | 404 «El asistente no está disponible» |
| Preflight CORS desde un origen ajeno | Sin `Access-Control-Allow-Origin` (el navegador bloquea) |
| `init` con `plasticos-del-sur` | 200, marca de la empresa y aviso de datos |
| «¿Qué disponibilidad tienen?» | Huecos reales de `available_slots` (solo fecha y hora) |
| Mensaje con nombre, teléfono y descripción | Solicitud en `pendiente`; `service-request-notify` respondió 200 y avisó a 3 gestores |
| IP de la conversación | Guardada solo como hash de 64 caracteres |
| Rechazo como `pl_admin` con `reject_service_request` | Solicitud de prueba en `rechazada` |
| Página `/#/asistente/plasticos-del-sur` en un iPhone emulado | Aviso, envío y respuesta correctos, sin errores de consola |

Para pasar al modelo real: guardar `ANTHROPIC_API_KEY` como secreto de Supabase y, si Plásticos del Sur
también debe usarlo, quitar su id de `LLM_TEST_COMPANY_IDS`. No hace falta redesplegar: la función lee
los secretos en cada arranque.

**Respuestas en streaming** (rama `feature/asistente-streaming`, sin desplegar). El chat pide
`stream: true` y la respuesta llega por partes, en NDJSON (un objeto JSON por línea,
`Content-Type: application/x-ndjson`):

| Evento | Significado |
|---|---|
| `{"type":"delta","text":"…"}` | Texto que el modelo va escribiendo (vista previa) |
| `{"type":"done","reply":"…","request":…}` | Respuesta definitiva; **reemplaza** lo transmitido (un rechazo, una respuesta cortada o el texto previo a una herramienta cambian el resultado) |
| `{"type":"error","status":503,"error":"…"}` | El turno falló; el chat quita el texto parcial y muestra el error |

- Cada respuesta termina con exactamente un `done` o un `error`.
- Los errores anteriores al turno (límites, conversación cerrada, proveedor no disponible) siguen llegando como JSON normal con su código HTTP.
- Si el cliente cierra la página a mitad, el turno termina y se guarda igual.
- Las peticiones sin `stream` reciben el JSON de siempre, así que el cambio es compatible con versiones anteriores.
- **Anthropic:** `messages.stream` del SDK.
- **Simulado:** emite por palabras, con 25 ms entre una y otra, para que se vea en la demo.
- **Proveedor compatible con OpenAI:** no transmite y entrega la respuesta completa al final.

Despliegue: redesplegar `assistant-chat` (`--no-verify-jwt`) y el frontend. No hay migración. Después,
comprobar con `curl -N` que los `delta` llegan separados en el tiempo; si el gateway los agrupa, el
chat sigue funcionando, solo que sin el efecto de escritura.

**Formato de las respuestas.** El chat muestra negrita, cursiva, viñetas y listas numeradas con
`src/components/assistant/ChatMarkdown.tsx`:

- construye nodos de React, nunca HTML, así que el texto del modelo no puede inyectar etiquetas;
- los enlaces de Markdown se muestran como texto, no como enlaces;
- quita las comillas invertidas;
- convierte los títulos en una línea en negrita.

El mensaje del cliente se sigue mostrando como texto plano. El prompt (reglas 8 y 9) pide ese formato y prohíbe mostrar al cliente los identificadores internos de los servicios.

Pendiente para fases siguientes: captcha invisible. La configuración y el correo al cliente son la fase 4 (§10.7).

### 10.7 Configuración del asistente y aviso al cliente (fase 4)

Estado: **en producción desde el 18/11/2026**:

- migración 051 aplicada;
- `service-request-customer-notify` desplegada con `verify_jwt = false`;
- frontend publicado.

`GMAIL_USER`/`GMAIL_APP_PASSWORD` configurados el 18/11/2026: los correos salen de verdad. Prueba: una solicitud rechazada como `pl_admin` devolvió `sent: true, stub: false`. Si faltan, los correos quedan en modo simulado y el gestor recibe el aviso en la campana.

**Sección «Asistente»** (Configuración de mi empresa → pestaña «Asistente», o el engranaje de la
bandeja de solicitudes; enlace directo `/#/admin?seccion=asistente`). Solo la ven admin y developer
de empresas con `features.aiAssistant = true`, y el super_admin en vista previa. Edita la fila de
`assistant_settings` (migración 042), que la Edge Function `assistant-chat` y `available_slots` leen en
cada mensaje: **al guardar, el chat ofrece de inmediato el horario y los servicios nuevos**, sin
redesplegar nada.

| Bloque | Qué controla | Columna |
|---|---|---|
| Enlace para tus clientes | Enlace público `https://<app>/#/asistente/<slug>`, botón de copiar y código QR descargable en PNG | — (usa `companies.slug`) |
| Mensaje de bienvenida | Primer mensaje del chat (hasta 1.000 caracteres) | `welcome_message` |
| Horario de atención | Franjas por día (hasta 6 por día, sin cruces) y zona horaria | `working_hours`, `timezone` |
| Servicios | Nombre, tipo de orden (Correctivo/Preventivo) y duración que se reserva (15 min a 12 h). Un servicio guardado conserva su identificador interno al renombrarlo | `service_types` |
| Reglas de la agenda | Antelación mínima (0–720 h), intervalo entre huecos (15, 30 o 60 min), días hacia adelante (1–180) y días bloqueados | `min_lead_hours`, `slot_step_minutes`, `max_days_ahead`, `blocked_dates` |
| Técnicos | Quiénes atienden solicitudes; sin ninguno marcado, todos los asignables | `technician_ids` |
| Privacidad | Días que se conservan las conversaciones (7–730); aparece en el aviso de datos del chat | `retention_days` |
| Vista previa | Huecos que ofrecería hoy el asistente para un servicio, con la configuración guardada (RPC `available_slots`) | — |

La app valida lo mismo que los `CHECK` de la base antes de guardar (y algunas reglas más, como franjas
que se cruzan o un servicio más largo que cualquier franja) y la base vuelve a validarlo. La RLS de la 042
solo deja escribir a admin y developer de la empresa (`can_configure_assistant`).

**Aviso al cliente por correo.** Cuando una solicitud pasa a `confirmada` o `rechazada`, el trigger
`trg_service_request_customer_notify_webhook` (migración 051) llama por pg_net a
`service-request-customer-notify`, firmado con el secreto de Vault como el resto de webhooks. La función
relee la solicitud con la service role y envía al correo de la solicitud (o, si no lo tiene, al del
cliente registrado):

- al confirmar: servicio, fecha, hora de llegada, duración, técnico, número de orden y referencia;
- al rechazar: el motivo que escribió el gestor (la bandeja avisa de que lo leerá el cliente) y la
  referencia.

Si el cliente no dejó correo, si `GMAIL_USER`/`GMAIL_APP_PASSWORD` no están configurados (modo simulado)
o si el envío falla, deja una notificación en la campana a quien revisó la solicitud («Avisa al cliente
de la cita / del rechazo… Avísale por teléfono»). La app nunca afirma que el correo salió. Los datos del
correo se escapan y el asunto no admite saltos de línea; en los logs el correo aparece enmascarado.

Para desplegar (en este orden):

1. Comprobar que producción está en la 050 y que no existe el trigger
   `trg_service_request_customer_notify_webhook`.
2. Aplicar la 051 en una sola transacción con su `INSERT` en `supabase_migrations.schema_migrations`
   (`'051', 'service_request_customer_notify'`).
3. `npx supabase functions deploy service-request-customer-notify --project-ref hvysnxvuyexacktlwsbm --no-verify-jwt`.
4. Desplegar el frontend (`npm run deploy`).
5. Probar: cambiar el horario en la sección, ver la vista previa y preguntar disponibilidad en el chat;
   rechazar una solicitud de prueba con correo y revisar `net._http_response` (200, `stub: true` mientras
   no haya Gmail) y la notificación en la campana.

Verificación de extremo a extremo hecha en producción (18/11/2026, Plásticos del Sur):

| Prueba | Resultado |
|---|---|
| Producción antes del despliegue | En la 050, sin el trigger de la 051 |
| Trigger de la 051 | Activo, `search_path` fijo, firma con `public.webhook_secret()`; `anon` y `authenticated` no lo ejecutan |
| `service-request-customer-notify` sin secreto / con GET | 401 / 405 |
| Un técnico (`pl_tec1`) intenta cambiar la configuración | 0 filas: no la ve ni la modifica |
| `pl_admin` deja el horario en «solo sábado 14:00–18:00» | El chat pasa de ofrecer el jueves 19 a las 08:00 a ofrecer el sábado 21 desde las 14:00, sin redesplegar (salida de la fase 4) |
| Solicitud de prueba con correo `@example.com`, rechazada como `pl_admin` | La función respondió 200 con `stub: true` y `pl_admin` recibió en la campana «Avisa al cliente del rechazo… Avísale por teléfono» |
| Horario original restaurado | El chat vuelve a ofrecer el jueves 19 a las 08:00 |
| Pestaña «Asistente» entrando como `pl_admin` | Pestañas Empresa/Asistente, enlace `https://navtickets.vercel.app/#/asistente/plasticos-del-sur`, QR, técnicos reales y huecos reales en la vista previa, sin errores de consola |

Para enviar correos de verdad: guardar `GMAIL_USER` y `GMAIL_APP_PASSWORD` (contraseña de aplicación de
Google) como secretos de Supabase. Sirven también para la recuperación de clave y los códigos del chat.
No hace falta redesplegar: las funciones leen los secretos en cada arranque.

## 10.8 Fotos y archivos: acotados a la empresa (migración 052, paso 1 de 2)

**Hallazgo (22/11/2026).** En producción, `order-photos` y `equipment-photos` tenían una política de
lectura para el rol `public`: cualquiera con la clave anónima de la app (que va en el navegador) podía
**listar y descargar las fotos de todas las empresas**. Las políticas de subida solo comprobaban el dueño,
no la empresa. Esas políticas venían de la 034 local, que nunca llegó al repositorio.

**Qué cambia**

- **Buckets.** La 052 los crea o ajusta:
  - fotos, públicas por enlace, hasta 10 MB, solo JPEG/PNG/WebP/GIF;
  - `company-assets`, público por enlace (los logos se ven antes de iniciar sesión), hasta 5 MB, solo PNG/JPEG/WebP;
  - ningún bucket admite SVG ni PDF.
- **Sin listado.** Se quitan las políticas `public`. La URL pública de cada archivo sigue funcionando (incluida la caché sin conexión), pero ya nadie puede listar ni leer por la API los objetos de otra empresa.
- **Rutas por empresa.** Las fotos nuevas se guardan como `{company_id}/orders/…` o `{company_id}/equipment/…`; el prefijo lo pone `useSupabaseStorage` con `companyScopedPath` (`src/utils/storagePath.ts`). Los logos van en `companies/{company_id}/…`.
- **Rutas antiguas sin empresa** (`orders/{id}/…`, `equipment/{id}/…`, `equipment_photos/{id}/…`). Se aceptan solo si la orden o el equipo es de la empresa de quien llama. Así no se rompen las fotos existentes ni las subidas que quedaron pendientes sin conexión.
- **Permisos.**
  - Leer, subir y reemplazar: solo dentro de la propia empresa.
  - Borrar: el dueño del archivo o un admin/developer/super_admin, también dentro de su empresa.
  - Logos: solo admin/developer/super_admin.
- **Validación en la app.** Antes de subir se comprueba el tipo real del archivo (sin SVG). La extensión del logo sale del tipo, no del nombre del archivo.

**Despliegue, en este orden**

1. Desplegar el frontend: las rutas nuevas ya las aceptan las políticas viejas.
2. Aplicar la 052 con su registro en `schema_migrations`.
3. Verificar:
   - con la clave anónima, `GET /storage/v1/object/list/order-photos` no devuelve objetos;
   - una foto antigua sigue abriendo por su URL pública;
   - subir una foto nueva la deja en `{company_id}/…`.

Una PWA instalada que aún no se haya actualizado sigue usando rutas sin empresa. Esas rutas se aceptan para órdenes ya guardadas, pero no para una orden nueva creada sin conexión: hay que actualizar la app (el aviso «Nueva versión» de la PWA).

**Paso 2.** Buckets privados con URLs firmadas: hecho con la migración 053, ver §10.9.

Prueba SQL: `supabase/tests/storage_rls.sql` (20 comprobaciones).

**Aplicada en producción el 22/11/2026.** Se publicó primero el frontend (`dpl_3Gsf87FdCogfQhxWdKZ1cYitRQWq`) y después la 052, en una transacción con su registro en `schema_migrations`. Verificación:

| Prueba | Antes | Después |
|---|---|---|
| Listar `order-photos` con la clave anónima | Devolvía las carpetas `orders` y `equipment_photos` | `[]` (también en `equipment-photos` y `company-assets`) |
| Foto antigua por su URL pública | 200 | 200 |
| `pl_tec1` sube un JPEG en `{company_id}/…` | — | 200; se listó y se borró |
| `pl_tec1` sube en la carpeta de otra empresa | — | Rechazado por RLS (403) |
| Subir un SVG | — | Rechazado por el bucket (415) |
| Políticas de `storage.objects` | 6, dos para el rol `public` | 5 `nt_storage_*`, solo para `authenticated` |

## 10.9 Fotos privadas con enlaces firmados (migración 053, paso 2 de 2)

**Objetivo.** Que una foto de orden o de equipo no se pueda abrir con solo conocer su enlace. Tras la 052
nadie podía listar las fotos, pero quien tuviera la URL pública (por ejemplo, copiada de un PDF o de un
correo) la abría sin iniciar sesión.

**Qué cambia**

- **Buckets.** `order-photos` y `equipment-photos` pasan a privados. `company-assets` (logos) sigue público porque la marca se ve en la pantalla de inicio de sesión.
- **Datos.** No se migran: las columnas siguen guardando la URL pública de siempre (o la ruta). La app la convierte al mostrarla.
- **Resolución en la app** (`src/services/storageUrls.ts`):
  - reconoce URLs públicas, firmadas o rutas de los dos buckets de fotos (`privateStorageRef` en `src/utils/storageUrls.ts`); las demás (logos, `data:`, `blob:`, enlaces externos) se usan tal cual;
  - pide los enlaces con `createSignedUrls`, una petición por bucket para todas las fotos de la pantalla;
  - los enlaces duran 1 hora y se guardan en memoria; se renuevan 5 minutos antes de caducar;
  - sin conexión, o si falla la firma, usa la dirección `/storage/v1/object/sign/…` sin token, que el service worker sirve desde su caché.
- **Componentes.** `<StorageImage>` (`src/components/ui/StorageImage.tsx`) sustituye a `<img>` en las 11 vistas con fotos o firmas (órdenes, equipos, clientes, selector de equipos, visor de imágenes, firma).
- **PDF.** `pdfGenerator.ts` descarga cada foto con su enlace firmado antes de incrustarla.
- **Caché sin conexión** (`src/sw.ts`, caché `supabase-storage-signed`). La clave de caché es la dirección sin `token`, así que una foto vista una vez sigue disponible sin conexión aunque su enlace haya caducado. Guarda hasta 300 fotos durante 30 días.

**Quién puede firmar.** Firmar un enlace exige leer el objeto, así que aplican las políticas de la 052: solo
usuarios de la misma empresa, incluidas las rutas antiguas sin empresa si la orden o el equipo es suyo.

**Despliegue, en este orden**

1. Desplegar el frontend: funciona también con los buckets aún públicos.
2. Aplicar la 053 en una transacción con su registro en `schema_migrations`.
3. Verificar: la URL pública responde 400 y las fotos se ven con enlaces `/object/sign/…?token=…`.

Una PWA instalada que no se haya actualizado sigue pidiendo la URL pública y no verá las fotos hasta
actualizar (aviso «Nueva versión»).

**Reversión.** `UPDATE storage.buckets SET public = true WHERE id IN ('order-photos','equipment-photos');`
La app sigue funcionando con buckets públicos, así que no hace falta volver a desplegar.

**Aplicada en producción el 22/11/2026.** Frontend `dpl_GU9iSHNFCeyfn9AaekUMz55WgMH5`, después la 053. Verificación:

| Prueba | Resultado |
|---|---|
| Buckets | `company-assets` público; `equipment-photos` y `order-photos` privados |
| URL pública de una foto | 400 (antes 200) |
| `pl_admin` abre el equipo «Inyectora 180T Engel» con foto | Se ve; la pide por `/object/sign/` con token (200), sin errores en consola |
| Objetos visibles para un usuario de Hoteles Caribe | Sus 7 fotos (4 de equipos, 3 en `order-photos` con rutas antiguas) |
| Objetos visibles para `pl_admin` (Plásticos del Sur) | Solo su foto de prueba |

La foto de prueba (`bb08edb1-…/equipment/4790a4c5-…/imageUrl/…_prueba.png`, un cuadro azul de 64 px) se
dejó en la empresa demo. En `order-photos` queda un archivo huérfano
(`orders/new_order_temp_id/initialPhotos/…_TVP-14-1_1.jpeg`) que ninguna orden referencia y que, por no
tener empresa, ya solo puede leer la service role. Se puede borrar desde el panel de Storage.

## 10.10 Panel del super_admin (migración 054)

**Qué ofrece**, en `Configuración` del super_admin (`/admin`):

- **Empresas.** Cada tarjeta muestra estado, slug, usuarios, órdenes (pendientes) y fecha de la última orden. Acciones: vista previa, usuarios, editar, **suspender/reactivar** y **borrar**.
- **Auditoría** (`/admin?seccion=auditoria`). Altas, suspensiones, reactivaciones, borrados (con la limpieza posterior) y vistas previas, con quién y cuándo. Filtro por acción.
- **Estadísticas** (`/admin/stats`). Ahora cuenta las órdenes de todas las empresas. Antes salía vacío: la RLS de `orders` no deja leer otras empresas al super_admin.

**Suspender una empresa**

- La hace solo el super_admin real (por su fila en `users`, no por el rol de la vista previa) con la RPC `admin_set_company_status`, que guarda el motivo y deja el registro. Un admin no puede cambiar el estado ni de su propia empresa (trigger de la 012 ampliado).
- Efecto inmediato:
  - `current_company_id()` devuelve NULL para sus usuarios, así que la RLS les corta todos los datos y archivos;
  - la app les muestra «Empresa suspendida» con un botón para salir (`my_company_status()`);
  - su asistente público responde 404 como si no existiera.
- No se borra nada. Reactivar devuelve el acceso al instante.
- No se puede suspender una empresa que tenga un super_admin.

**Borrar una empresa**

- Pide escribir el nombre exacto de la empresa.
- Lo hace la Edge Function `delete-company` con la service role:
  1. calcula qué cuentas de Auth y qué archivos tiene la empresa (`admin_company_purge_plan`: carpeta `{company_id}/…`, logos y rutas antiguas de sus órdenes y equipos);
  2. borra las filas (`admin_delete_company_rows`): primero la contabilidad, que referencia a `users` con RESTRICT; después órdenes e inventario (que no tiene FK a `companies`); el resto cae en cascada;
  3. borra los archivos y las cuentas de Auth;
  4. deja dos registros: `company_deleted` y `company_delete_cleanup`, este último con lo que no se pudo borrar (para limpiarlo a mano).
- El DELETE directo de `companies` desde el cliente ya no está permitido: dejaba cuentas de Auth y archivos huérfanos.
- No se puede borrar la empresa propia ni una con super_admin.

**Otros cambios de la 054**

- Índice único de `companies.slug`, que identifica el chat público del asistente. Se comprobó antes que no había repetidos.
- `create-company` ahora guarda el slug (antes se perdía) y registra el alta.

**Correcciones en las Edge Functions que llama el navegador (mismo despliegue)**

| Problema (comprobado en producción el 22/11/2026) | Efecto | Corrección |
|---|---|---|
| `create-company`, `create-user`, `update-user-password`, `request-password-reset` y `reset-password-with-token` respondían 405 al preflight CORS | Desde la app fallaban con «Failed to fetch»: crear empresa o usuario, cambiar la clave y «¿Olvidaste tu clave?» no funcionaban | Helper `_shared/cors.ts` (`withCors`): responde el preflight y añade las cabeceras solo para los orígenes de la app (`APP_URL`, `APP_ORIGIN`, `APP_ALLOWED_ORIGINS`) |
| `request-password-reset` armaba el enlace del correo con la cabecera `Origin` sin validar (no hay `APP_ORIGIN`) | Cualquiera podía pedir el reseteo de otro usuario con `Origin: sitio-falso` y el token viajaba a ese sitio | `appOriginFor`: usa el origen de la petición solo si es de la app; si no, `APP_ORIGIN` o `APP_URL` |
| `create-company` y `create-user` leían `createdUser.id` (la API devuelve `{ user }`) | La fila `users` quedaba sin `supabase_auth_id`: el usuario nuevo no podía entrar | `createdUser.user.id` |

Para probar la app desde otro origen (por ejemplo `http://localhost:8080` contra producción), añadirlo al secreto
`APP_ALLOWED_ORIGINS` (lista separada por comas).

**También en este despliegue.** Al cerrar sesión la app se quedaba en el indicador de carga hasta recargar.
`CompanyContext` dejaba `loading` en `true` cuando ya no había empresa.

**Aplicada en producción el 22/11/2026.** Orden: migración 054 (con su registro en `schema_migrations`),
después las Edge Functions `delete-company`, `create-company`, `create-user`, `update-user-password`,
`request-password-reset`, `reset-password-with-token` y `assistant-chat`, y por último el frontend. Verificación:

| Prueba | Resultado |
|---|---|
| Preflight CORS desde `navtickets.vercel.app` a las seis funciones | Todas responden (401/400 con datos falsos, como corresponde); antes «Failed to fetch» |
| `admin_company_overview()` como super_admin | 9 empresas con usuarios, órdenes y última actividad reales |
| Suspender Plásticos del Sur (demo) | `pl_admin` ve «Empresa suspendida»; el asistente de `plasticos-del-sur` responde 404 |
| Reactivarla | `pl_admin` vuelve a entrar y ve sus fotos firmadas |
| Borrado completo de una empresa desechable con usuario, orden e ingreso | Sin restos en la base; registro `company_deleted` con el nombre |
| `pl_admin` llama a `delete-company`, a `admin_set_company_status`, lee la auditoría o borra su empresa con DELETE | 403, rechazado, 0 filas, 0 filas |
| Cerrar sesión | Aparece la pantalla de entrada sin recargar |

La auditoría de producción conserva esas pruebas: suspensión y reactivación de Plásticos del Sur, y el borrado
de «Borrado Prueba 054».

Prueba SQL: `supabase/tests/companies_admin_rls.sql` (37 comprobaciones).

## 10.11 Recordatorios diarios por correo a los clientes

**Qué hace.** La Edge Function `daily-expiration-check` corre cada día a las 08:00 de Colombia (pg_cron, migración 047). En cada ejecución:

- busca equipos activos con mantenimiento en los próximos 7 días (o ya vencido) y órdenes cerradas cuya garantía vence en los próximos 5 días;
- crea un aviso en la campana y un push para los administradores de la empresa (como antes);
- **nuevo:** envía un correo al cliente, con la marca de la empresa, desde la cuenta de Gmail del proyecto (`GMAIL_USER`). La plantilla está en `_shared/reminders/reminderEmail.ts`, escapa todo el texto y usa fechas en hora de Colombia;
- marca el equipo (`next_maintenance_notification_sent`) o la orden (`warranty_notification_sent`) para no repetir el aviso.

**Cuándo se envía el correo.** Solo si se cumplen las tres condiciones:

1. la empresa activó **«Recordatorios por correo a clientes»** en Configuración → Funcionalidades (`companies.features.clientReminderEmails`, apagado por defecto);
2. la empresa no está suspendida;
3. el cliente tiene un correo válido.

Se dejó apagado por defecto porque los clientes de las empresas demo tienen correos inventados con dominios que pueden ser reales (`andina.co`, `logexpress.co`, `plasticos.co`…): enviarles sería escribir a terceros desde la cuenta de Gmail del proyecto.

**Modo de prueba.** Si existe el secreto `REMINDER_EMAIL_OVERRIDE`, todos los recordatorios van a esa dirección, con el asunto `[Prueba → cli***@dominio] …`. Para salir a producción hay que borrar el secreto:

```bash
npx supabase secrets unset REMINDER_EMAIL_OVERRIDE --project-ref hvysnxvuyexacktlwsbm
```

**WhatsApp.** No está conectado: requiere una cuenta de Twilio. El código anterior solo lo simulaba y se retiró.

**Ejecutarla a mano** (SQL Editor). Hace lo mismo que la ejecución programada, incluido marcar los avisos como enviados:

```sql
SELECT public.invoke_scheduled_function('daily-expiration-check');
-- y luego, con el id que devuelve:
SELECT status_code, content FROM net._http_response WHERE id = <id>;
```

La respuesta resume lo hecho: `maintenance`, `warranty` y `emails` (`sent`, `failed`, `stub` sin Gmail, `disabled` empresa sin la opción, `no_email`, `invalid_email`).

**Puesta en marcha (25/11/2026).**

- Desplegadas `daily-expiration-check` y `service-request-customer-notify`, que comparte el envío (`sendNoticeEmail` en `_shared/email.ts`).
- `REMINDER_EMAIL_OVERRIDE` configurado con el correo de prueba del dueño.
- Opción activada solo en Plásticos del Sur (demo). La orden #33 se dejó con la garantía a 3 días para la prueba.
- Ejecución manual: respuesta 200 con `maintenance: 1`, `warranty: 3` y `emails: { sent: 1, disabled: 2 }`. El correo de la orden #33 llegó a la dirección de prueba. Las dos garantías de Fábricas Andinas y Logística Expresa no se enviaron porque esas empresas no tienen la opción.

**Salida a producción (28/11/2026).** El dueño revisó el correo de prueba.

- Se borró `REMINDER_EMAIL_OVERRIDE`: los recordatorios ya van al cliente.
- La opción quedó activa solo en **Hoteles Caribe LTDA** y se apagó en Plásticos del Sur.
- Ese día ninguna garantía de Hoteles Caribe vencía en 5 días. La primera vence el 06/12/2026, así que el primer correo sale hacia el 01/12/2026.
- Sus dos clientes con correo son «Hotel Caribe Centro» (`sistemas@caribe.com`) y «Resort Playa Dorada» (`central@playadorada.co`), con 7 garantías pendientes cada uno. Son correos cargados el 25/08/2026: hay que confirmar que son reales antes de esa fecha, porque si no el aviso le llega a quien tenga ese dominio.

Pruebas: `supabase/functions/_shared/reminders/reminderEmail.test.ts`.

## 10.12 Inventario real: descuento de stock e historial (migración 055)

**Antes.** Las líneas de repuestos de una orden (`order_inventory_lines`) solo registraban qué se usó: el stock
se llevaba a mano y no había aviso de stock bajo.

**Cómo funciona ahora**, todo en la base con triggers (`supabase/migrations/055_inventory_stock_movements.sql`):

| Acción en la orden | Efecto en el stock |
|---|---|
| Registrar un repuesto | Baja la cantidad registrada |
| Cambiar la cantidad | Ajusta solo la diferencia |
| Cambiar el repuesto de la línea | Devuelve al anterior y descuenta del nuevo |
| Quitar el repuesto, o borrar la orden | Devuelve la cantidad |
| Reenvío de la cola sin conexión (mismo dato) | Nada: no descuenta dos veces |

- Cada cambio queda en **`inventory_movements`**: repuesto, cantidad (negativa = salida), saldo resultante, orden (id y número, que se conserva aunque se borre la orden), autor y fecha. Es de solo lectura para la app: lo escriben los triggers.
- El detalle de cada repuesto muestra sus últimos 30 movimientos.
- El descuento lo hace la base (`SECURITY DEFINER`), así que vale también para el técnico, que registra repuestos pero no puede editar el stock a mano.
- El stock **puede quedar negativo**: el repuesto ya se usó en campo, y el número negativo indica que el inventario no cuadra y hay que ajustarlo.
- El selector de repuestos de la orden muestra cuánto quedará («Quedarán N», en ámbar si queda bajo el mínimo) o «No alcanza: faltan N».

**Aviso de stock bajo.**
- Cuando un repuesto con mínimo (`low_stock_threshold` > 0) **cruza** ese mínimo, llega un aviso a la campana de los usuarios admin y aux_admin de la empresa, con enlace al repuesto.
- No se repite mientras siga bajo el mínimo.
- No salta para los repuestos que ya estaban bajo el mínimo antes de la migración: el 08/12/2026 eran 50 de 103.

**Datos anteriores.** Las 233 líneas registradas antes de la 055 no se descontaron: ese stock se ajustaba a mano.
El descuento empieza con las líneas nuevas. Conviene hacer un conteo físico y corregir las cantidades desde
Inventario → Editar.

**Aplicada en producción el 08/12/2026**, en una transacción con su registro en `schema_migrations`. Verificación
dentro de una transacción no confirmada, para no tocar datos:
- el técnico `pl_tec1` registró 2 «Moldes de inyección (set 4)» en la orden #46;
- el stock pasó de 4 a 2, con el movimiento `-2 / order_line_added / orden #46` y el técnico como autor;
- al cruzar el mínimo (2) saltó el aviso a admin y aux_admin;
- tras deshacer la transacción, el stock volvió a 4, sin movimientos ni avisos.

El frontend (historial y avisos del selector) queda pendiente de desplegar: el token de Vercel no es válido.

Prueba SQL: `supabase/tests/inventory_rls.sql` (18 comprobaciones).

## 10.13 Endurecimiento de la base (migración 056)

Corrige lo que señalaban los asesores de seguridad y rendimiento de Supabase (revisión del código, §4 y §5).
No cambia el comportamiento de la app, salvo el arreglo de las notificaciones.

| Cambio | Detalle |
|---|---|
| `search_path` fijo | 9 funciones (`update_updated_at_column`, `normalize_company_config`, `try_parse_date`…), con `ALTER FUNCTION … SET`, sin tocar los cuerpos |
| Sin sesión no se ejecutan funciones privilegiadas | Se quitó `EXECUTE` a `anon`/`PUBLIC` en 13 funciones `SECURITY DEFINER`. Los helpers de RLS y las RPC siguen para `authenticated`; a las funciones de trigger se les quitó también a `authenticated`, porque el permiso solo se comprueba al crear el trigger |
| RLS calculada una vez por consulta | 8 políticas usan `(select auth.uid())` / `(select helper())`. `equipment_orders` y `task_participants` pasan a `current_company_id()` y respetan la suspensión de empresas |
| `companies` | De 5 políticas solapadas a una por acción: `companies_read`, `companies_update` y `companies_superadmin_insert`, solo para `authenticated` |
| Borrar notificaciones | `notif_delete_own`, que solo existía en producción, comparaba `auth.uid()` con `notifications.user_id` (el id de `users`). Como ningún usuario tiene los dos ids iguales (0 de 35), **nadie podía borrar sus notificaciones**. Ahora compara con `current_user_id()` |
| Índices | 13 claves foráneas sin índice ahora lo tienen |

**Además (fuera de la migración):** se borró de producción la Edge Function `seed-demo`. El código sigue en el
repositorio para sembrar datos de demostración en otro proyecto.

**Regla para funciones nuevas:** toda función `SECURITY DEFINER` lleva `SET search_path = public, pg_temp`,
`REVOKE … FROM PUBLIC, anon` y `GRANT … TO authenticated` solo si la app la llama.

**No incluido:**
- mover `pg_net` fuera de `public`, porque obliga a revisar todos los triggers que la usan;
- la protección de claves filtradas, que es un ajuste del dueño en Authentication → Settings → «Leaked password protection»;
- borrar los índices «sin uso», porque las tablas son pequeñas, las estadísticas recientes y algunos sirven a consultas raras pero necesarias.

**Aplicada en producción el 08/12/2026**, en una transacción con su registro en `schema_migrations`. Resultado de
los asesores:

| Asesor | Antes | Después |
|---|---|---|
| `function_search_path_mutable` | 9 | 0 |
| `anon_security_definer_function_executable` | 13 | 0 |
| `authenticated_security_definer_function_executable` | 26 | 20: RPC y helpers que validan permisos por dentro |
| `auth_rls_initplan` | 8 | 0 |
| `multiple_permissive_policies` | 12 | 0 |
| `unindexed_foreign_keys` | 13 | 0 |

Verificación:
- Recorrido de la app contra producción como `pl_admin` (10 pestañas) y `superadmin` (panel, auditoría y estadísticas): sin errores de consola ni respuestas 4xx de la API.
- En una transacción no confirmada, `pl_admin` borró una notificación propia (1 fila) y ninguna ajena (0).

Prueba SQL: `supabase/tests/hardening_rls.sql` (20 comprobaciones).

## 10.14 Pruebas de las Edge Functions y dos correcciones de recuperación de clave (11/12/2026)

`supabase/functions/_test/edge-functions.test.ts` carga el `index.ts` real de cada función en Vitest, con `Deno` y
Supabase simulados (`_test/harness.ts`, base en memoria que anota cada escritura), y comprueba quién puede
llamarla. Corre con `npm test` y en el CI. Cubre:

- **Contrato:**
  - toda función con `verify_jwt = false` en `config.toml` exige el secreto del webhook o del cron, o está en la lista de públicas a propósito (`assistant-chat`, `request-password-reset` y `reset-password-with-token`);
  - toda función que llama el navegador responde CORS.
- **CORS:** el preflight responde solo al origen de la app, y los rechazos también llevan la cabecera.
- **Webhooks y cron:**
  - sin secreto, con uno falso o con la service role en lugar del secreto: 401 sin tocar la base;
  - sin `WEBHOOK_SECRET` configurado, todo se rechaza;
  - una sesión de super_admin no basta para las tareas programadas.
- **Funciones con sesión:**
  - rol y empresa en `create-user` (un admin no crea fuera de su empresa ni asigna `developer`/`super_admin`);
  - solo super_admin en `create-company` y `delete-company`, con el nombre exacto y nunca la empresa propia;
  - en `update-user-password`, cada uno cambia su clave, un admin solo la de usuarios de su empresa y nunca la de una cuenta protegida.
- **Recuperación de clave:**
  - la respuesta es la misma exista o no el usuario;
  - el token se guarda solo hasheado y sirve una sola vez;
  - un token vencido no sirve.

Las pruebas no simulan RLS; eso lo cubren los `supabase/tests/*_rls.sql`.

**Correcciones** (desplegadas en producción el 11/12/2026: `update-user-password` v30 y `request-password-reset` v28):

| Problema | Efecto | Corrección |
|---|---|---|
| `update-user-password` solo impedía a un admin resetear a un `super_admin` | Un admin podía ponerle clave a un `developer` de su empresa y entrar con esa cuenta, aunque solo el super_admin asigna o retira ese rol (trigger de la 037) | `PROTECTED_ROLES`: la clave de un `super_admin` o un `developer` solo la resetea un super_admin |
| `request-password-reset` buscaba el usuario con `ilike` sin escapar | `_` y `%` son comodines (y PostgREST trata `*` como `%`): «pl_admin» también encontraba «plXadmin», y «%» mandaba el correo al primer usuario. El enlace siempre va al correo del dueño, pero cualquiera podía disparar correos e invalidar el enlace vigente de otro | `escapeLikePattern` y rechazo de `*`. Comprobado en Postgres: `'plXadmin' ilike 'pl\_admin'` es falso |

**Despliegue (11/12/2026).** Desde `main` (commit `8688f82`), sin Docker:

```bash
SUPABASE_ACCESS_TOKEN=<token> npx supabase functions deploy update-user-password request-password-reset --project-ref hvysnxvuyexacktlwsbm --use-api
```

La CLI 3.x pide confirmación antes de tocar producción; en una ejecución sin terminal interactiva hay que añadir
`--yes`. `verify_jwt` sale de `config.toml` y quedó igual que antes: `true` en `update-user-password` y `false` en
`request-password-reset`.

Verificación hecha después del despliegue, sin tocar cuentas reales:

| Prueba | Resultado |
|---|---|
| `npx supabase functions list` | `update-user-password` v30 (`verify_jwt` true) y `request-password-reset` v28 (`verify_jwt` false), ambas `ACTIVE` |
| Preflight `OPTIONS` desde `https://navtickets.vercel.app` a las dos funciones | 204 con `Access-Control-Allow-Origin` de la app |
| Preflight desde un origen ajeno | Sin `Access-Control-Allow-Origin` para ese origen |
| `POST` a `update-user-password` sin token | 401 (`UNAUTHORIZED_NO_AUTH_HEADER`) |
| `POST` a `request-password-reset` con un usuario inexistente y con `*` | 200 `{"ok":true}` en ambos casos |
| Tokens creados en `password_reset_tokens` por esas pruebas | 0 |

## 10.15 Pruebas de extremo a extremo y valores por defecto en las actualizaciones (11/12/2026)

### Pruebas de extremo a extremo

`e2e/` contiene pruebas de Playwright que abren la app compilada en Chromium y la usan como una persona, contra un
Supabase **local** en Docker con todas las migraciones del repositorio (Auth, PostgREST, RLS, Storage y Realtime reales).
Corren en el CI (job «Extremo a extremo») y en local:

```bash
npm run e2e:supabase
```

```bash
npm run test:e2e
```

```bash
npm run e2e:supabase:stop
```

| Pieza | Qué hace |
|---|---|
| `e2e/support/supabase.ts` | Lee la URL y las claves de `supabase status` (las de demostración de la CLI, iguales en todas las instalaciones). **Se niega a correr si la URL no es de esta máquina**: las pruebas crean y borran datos. Fija la CLI en `supabase@3.4.0` |
| `e2e/global-setup.ts` y `e2e/support/seed.ts` | Antes de cada corrida borran y recrean dos empresas de prueba, tres cuentas (admin, técnico y el admin de la otra empresa), cliente, máquina, repuesto y una orden pendiente. La contraseña se genera al azar en cada corrida |
| `e2e/support/test.ts` | Cada prueba falla si la página lanza una excepción, escribe un `console.error`, recibe un 4xx/5xx de la API o de Storage, o intenta hablar con un Supabase en la nube (esa petición se aborta) |
| `e2e/playwright.config.ts` | Compila la app con la URL local en `dist-e2e/` (no pisa `dist/`) y la sirve con `vite preview`. Un solo worker y sin reintentos, para que un fallo intermitente se vea |

Recorridos cubiertos:

- **Entrada:** la clave equivocada muestra el error; el admin entra y ve su empresa; el técnico no puede abrir la gestión del equipo.
- **Navegación:** todas las pestañas del admin y los enlaces directos a orden, cliente, máquina y repuesto abiertos en una pestaña nueva. Este último caso fue el del fallo de las listas vacías (§2.1 de la revisión), y la prueba lo detecta si se quita `useEnsureEquipment`.
- **Aislamiento:** el admin de otra empresa no ve los clientes de esta, ni por la lista ni por enlace directo.
- **Inventario:** el admin registra dos repuestos en la orden y el stock baja de 10 a 8 con su movimiento.
- **Cierre de orden:** el técnico inicia la orden, sube fotos de antes y después al bucket privado, agrega el procedimiento, las observaciones, el aprobador y las dos firmas, y la cierra. La prueba comprueba en la base el estado, los datos de cierre, que las fotos existen en Storage y que la orden conserva su máquina.

Si una imagen de Docker Hub responde 429 (límite de descargas), basta esperar y repetir `npm run e2e:supabase`.

### Valores por defecto de Zod en las actualizaciones parciales (corregido)

En Zod 4 (en el proyecto desde el 21/08/2026), `schema.partial()` sigue aplicando los `.default()`. `updateValidated` lo
usaba, así que cada actualización enviaba también los campos que faltaban con su valor por defecto:

| Acción | Lo que se escribía además |
|---|---|
| Iniciar una orden | `equipment_ids: []`, `observations: ""`, `procedures: []`: la orden perdía sus máquinas |
| Subir una foto a una orden en curso | `status: "Pendiente"`: la orden volvía a pendiente |
| Cambiar el estado de una máquina | `client_id: ""`, `brand: ""`, `gas_type`: se desvinculaba del cliente |
| Editar un usuario | `email: ""`: podía perder su correo de recuperación |
| Marcar una tarea como hecha | `important: false` y los avisos de recordatorio: perdía la marca de importante |

En producción hay un caso con esa firma: la orden #2 de Hoteles Caribe volvió de «En Progreso» a «Pendiente» el
05/10/2026 (tabla `seguimientos`). Las demás órdenes son casi todas de demostración.

Corrección: `parsePartialUpdate` (`src/utils/partialUpdate.ts`) valida con el esquema y devuelve solo las claves que llegaron.
La usan `updateValidated` y `Tasks`. Los valores por defecto quedan solo para crear (`addValidated`). Pruebas:
`src/utils/partialUpdate.test.ts` (fallan 7 de 8 con el comportamiento anterior) y el cierre de orden de las E2E (falla
sin la corrección). Llega a producción con el siguiente despliegue del frontend.

## 10.16 Recarga sin conexión y caché entre usuarios (12/12/2026)

### Recargar sin conexión mostraba la pantalla de entrada (corregido)

Con la sesión abierta, si el técnico recargaba la app sin cobertura, veía el formulario de entrada de 5 a 8 segundos y
luego entraba solo. Parecía que se le había cerrado la sesión. Medido con la prueba E2E: formulario visible a 1, 2, 3 y 5
segundos de la recarga; Inicio a los 8.

| Causa | Detalle |
|---|---|
| `loading` no volvía a `true` | `useUserProfile` (`src/context/AuthContext.tsx`) arranca sin sesión y pone `loading = false`. Cuando aparece la sesión empieza a pedir el perfil, pero no marcaba la carga. Sin perfil y sin carga, `App` pinta el login |
| Reintentos de `postgrest-js` | La petición del perfil sin red se reintenta 3 veces (1 s, 2 s y 4 s) antes de fallar y caer a la copia local del perfil |

Corrección en `useUserProfile`:

- Mientras no termina la primera carga del perfil de esa sesión, devuelve `loading = true` (calculado en el render, porque el primer render con sesión ocurre antes de que corra el efecto). Un `refreshProfile` posterior no vuelve a mostrar "cargando", para no desmontar la app.
- Si `navigator.onLine` es `false`, usa la copia local del perfil de inmediato, sin esperar a que la petición falle.
- Si el perfil salió de la copia local, al volver la conexión (evento `online`) se pide el real, por si cambió el rol o la empresa.

Prueba: `e2e/tests/offline-session.e2e.ts` (recarga sin conexión: Inicio en menos de 3 segundos sin que el formulario
llegue a pintarse, y al volver la red se pide el perfil). Falla sin la corrección.

Efecto sobre las pruebas: el formulario de entrada ahora se oculta en cuanto empieza a cargar el perfil, así que el
helper `login()` de `e2e/support/test.ts` espera a que aparezca el menú («Salir») y no solo a que desaparezca el
formulario. Sin eso, navegar justo después de entrar podía perderse.

### Calendario de Inicio: error al salir rápido (corregido)

`GlobalCalendar` centra el día actual con un `setTimeout` de 200 ms. Si el usuario salía de Inicio antes, el
temporizador leía `scrollWidth` de un nodo que ya no existía y lanzaba una excepción. Ahora el temporizador se cancela
al desmontar y comprueba el nodo. Lo detectaron las pruebas E2E de forma intermitente.

### La caché sin conexión de un usuario la ve el siguiente (corregido en el PR #24)

Comprobado con una prueba E2E determinista (12/12/2026): en el mismo navegador, el admin de la empresa A abre Máquinas y
sale; entra el admin de la empresa B, se queda sin conexión y abre Máquinas: **ve las máquinas de A**. Cerrar sesión no
borra la caché de IndexedDB (`NavTicketOffline`), que es una sola para todo el navegador. Hasta ahora solo se evitaba por
casualidad, cuando el Inicio de B alcanzaba a pedir las máquinas con conexión y su respuesta reemplazaba la caché.

Afecta a dispositivos compartidos (una tableta del taller usada por varios técnicos) y a la vista previa del
super_admin.

Corrección (PR #24, `fix/cache-por-empresa`): cada registro de la caché y de la cola guarda `owner` =
`usuario:empresa`, que `DataContext` fija con `offlineCache.setOwner` antes de que las consultas lean. Solo se lee y se
envía lo del dueño actual; al cambiar de dueño se borra la caché ajena. Las escrituras pendientes de otro dueño se
conservan hasta que ese usuario vuelva a entrar con su sesión. Los datos sin marca, guardados antes del cambio, pasan al
primer usuario que entra en ese navegador, para que un técnico sin conexión no pierda sus datos al actualizar la app.

Pruebas: `src/hooks/useOfflineCache.owner.test.ts` y la E2E `e2e/tests/offline-cache.e2e.ts`. Esta falla siempre sin la
corrección (bloquea la consulta de máquinas de B para que la caché de A no se reemplace por casualidad).

## 10.17 Trabajo sin conexión: la pantalla no reflejaba las escrituras (12/12/2026)

### El técnico no podía iniciar ni cerrar una orden sin cobertura (corregido)

Una prueba E2E nueva (`e2e/tests/order-offline.e2e.ts`) abre una orden con conexión, corta la red y la ejecuta
completa. Sin red, al pulsar «Iniciar» la escritura entraba en la cola (`pendingWrites` de IndexedDB) y se guardaba en
la caché, pero **la pantalla seguía mostrando la orden pendiente**: no había forma de documentarla ni cerrarla hasta
recuperar la conexión. El fallo venía de agosto de 2026 (paso a Supabase).

| Causa | Detalle |
|---|---|
| La consulta no releía la caché | `useSupabaseQuery` lee la caché solo cuando cambia la conectividad. Una escritura local no le avisaba |
| Lo creado sin conexión no entraba en la caché | `addItem` sin red encolaba el registro pero no lo guardaba en la caché, así que tampoco se veía |

Corrección:

- `useOfflineCache.ts` exporta `onLocalCacheChange` y `notifyLocalCacheChange`, un aviso de "cambió esta colección".
- `useSupabaseActions` avisa tras cada escritura sin conexión (`addItem`, `updateItem`, `deleteItem`), y `addItem` ahora guarda el registro nuevo en la caché.
- `useSupabaseQuery`, **solo sin conexión**, vuelve a leer la caché de su colección al recibir el aviso. Con conexión manda el servidor (y Realtime), no la caché.

Comportamiento comprobado al volver la red:

1. La cola sube las escrituras en orden y la orden queda «Cerrado» con sus datos de cierre y su máquina.
2. Las fotos y las firmas tomadas sin red llegan primero en base64. `useBackgroundSync` las sube a `order-photos` unos 5 segundos después y deja solo las URL.

Pruebas: 4 casos nuevos en `useSupabaseQuery.test.tsx` y `useSupabaseActions.test.tsx`, y la E2E del cierre sin
conexión. La E2E falla sin la corrección.

### Entrar desde un enlace llevaba siempre a Inicio (corregido)

Al entrar, `Login` navegaba a `/dashboard`, que no es una ruta. El comodín `*` la redirigía a Inicio un momento
después. Consecuencias:

- Quien abría el enlace de una orden con la sesión vencida (por ejemplo, desde una notificación) terminaba en Inicio y no en la orden.
- En las pruebas E2E, una navegación justo después de entrar podía perderse por esa redirección tardía (fallo intermitente de la prueba de repuestos).

Ahora `Login` no navega: la app queda en la dirección abierta. La ruta `/` ya manda al super_admin a `/admin`. Prueba
nueva en `e2e/tests/auth.e2e.ts`, que falla sin la corrección.

## 11. Diferencias conocidas entre el repositorio y la base de producción (18/11/2026)

`supabase_migrations.schema_migrations` no es una fuente fiable del esquema real: varias migraciones
constan como aplicadas sin que existan sus objetos, y hay objetos que no crea ninguna migración del
repositorio. Antes de cualquier cambio de esquema, comprobar el objeto concreto en la base, no solo la
tabla de migraciones.

| Diferencia | Estado |
|---|---|
| La 040 constaba como aplicada pero `push_subscriptions` no existía | Corregido el 17/11/2026 (se volvió a aplicar la 040) |
| La 035 consta como aplicada (39 sentencias) pero no existían `transactions`, `expenses`, `incomes` ni las funciones `accounting_*` | Corregido el 18/11/2026: la migración 048 crea el módulo y añade la pestaña «Contable» (visible con `features.accounting = true`: Hoteles Caribe, Metalmecánica Andina, Plásticos del Sur) |
| Existían `expense_vat`, `invoices`, `tax_parameters` y `tax_profiles` (vacías, con RLS sin políticas, columnas en camelCase y terminología fiscal de IVA/IRPF/RUT) que no crea ninguna migración ni usa ningún archivo del repositorio | Borradas el 18/11/2026 con la migración 049 (solo si vacías y sin `CASCADE`), tras respaldar su definición. Parecían de otro proyecto (posiblemente Dual-Balance) |
| `orders.equipment_ids` es `text[]` (033 local) en vez de `jsonb` (036 del repositorio) | El código nuevo admite ambos tipos (migración 045) |
| `default_built_in_tabs()` no incluía la entrada `accounting` | Corregido por la 048 (la añade a la lista existente) |
| La versión desplegada de `support-reply-notify` todavía enviaba por OneSignal | Redesplegada desde el repositorio (Web Push vía `send-push`) el 18/11/2026 |

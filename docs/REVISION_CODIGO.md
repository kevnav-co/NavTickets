# Revisión del código de NavTickets

**Fecha:** 08/12/2026
**Base revisada:** `main` en `6258e26` (tras los PR #22 y #23), base de datos de producción `hvysnxvuyexacktlwsbm` con las migraciones hasta la 054.
**Alcance:**
- el frontend (`src/`, 177 archivos y unas 28 000 líneas);
- las Edge Functions (`supabase/functions/`);
- las migraciones y la base de producción, con los asesores de seguridad y rendimiento de Supabase;
- las dependencias y el CI.

Cada punto indica su estado:
- **Hecho:** corregido en la rama `chore/revision-codigo`, el mismo cambio que añade este informe.
- **Pendiente:** propuesto para una próxima tanda.
- **Del dueño:** necesita una acción de quien administra las cuentas.

## Resumen

La base es sólida:
- todas las tablas tienen RLS;
- la política de seguridad de contenido (CSP) está en modo bloqueo;
- la cola sin conexión es idempotente;
- el CI corre tipos, pruebas, build y pruebas SQL de permisos.

La revisión encontró dos fallos funcionales que ya están corregidos:
- **Pantallas vacías.** Varias pantallas mostraban vacías las máquinas o el inventario según por dónde entrara el usuario.
- **Hooks condicionales.** Dos componentes llamaban hooks de React de forma condicional.

También aparecieron un aviso de seguridad que iba a poner rojo el CI y una lista de mejoras de calidad, base de datos y producto.

## 1. Urgente

| # | Hallazgo | Estado |
|---|---|---|
| 1.1 | `dompurify` 3.4.17, que llega con `jspdf`, tiene una vulnerabilidad alta (GHSA-qm7q-q8h9-jg8q). El CI exige 0 vulnerabilidades altas en las dependencias de producción, así que el próximo PR habría salido rojo. El riesgo real era bajo: la app no usa `jspdf.html()`. | **Hecho.** Fijado en 3.5.0 con `overrides` en `package.json`. No se usó la 3.5.1 porque tenía 6 días. |
| 1.2 | Despliegues bloqueados: el token de Vercel guardado en el entorno ya no es válido (Vercel responde «User not found»). Lo mergeado desde el PR #24 (caché sin conexión por usuario y empresa) hasta el #36 (trabajo sin conexión) sigue sin desplegar. | **Del dueño:** generar un token nuevo o desplegar con `npm run deploy`. |
| 1.3 | Usar repuestos en una orden no descuenta el stock y no hay aviso de stock bajo, solo un color en la lista. Quitar un repuesto de la orden no tenía manejo de errores. (Corrección: el fallo al guardar repuestos sí se mostraba en un modal.) | **Hecho** (08/12/2026, migración 055, manual §10.12). |
| 1.4 | El usuario `superadmin` usa la misma clave que la demo, y la protección de Supabase Auth contra claves filtradas está apagada. | **Del dueño:** cambiar la clave y activar «Leaked password protection» en Authentication → Settings. |

## 2. Fallos funcionales encontrados

### 2.1 Máquinas e inventario vacíos según el camino de entrada — **Hecho**

`DataContext` carga las máquinas y el inventario solo cuando alguien llama a `loadEquipment()` o `loadInventory()`, para no retrasar el primer render. Solo «Máquinas», «Inventario», el detalle de orden (inventario) y el detalle de solicitud lo hacían.

Estas 10 pantallas usaban esos datos sin pedirlos, así que llegaban vacíos si no se había pasado antes por «Máquinas» o «Inventario»:
- detalle y lista de órdenes;
- nueva orden (`useOrderForm`);
- detalle y lista de clientes;
- informes;
- formulario y detalle de máquina;
- formulario y detalle de repuesto.

El caso más visible era abrir el enlace directo de una máquina (`/#/equipment/<id>`): se quedaba cargando para siempre.

**Corrección.** Nuevos hooks `useEnsureEquipment()` y `useEnsureInventory()` en `src/context/DataContext.tsx`, llamados en esas 10 pantallas. Se comprobó en el navegador contra producción, como `pl_admin`:
- el enlace directo a la máquina «Inyectora 180T Engel» pasa de quedarse cargando a mostrarse;
- el enlace directo a un repuesto también se muestra;
- no hay errores de consola.

**Regla:** toda pantalla que lea `equipment`, `getEquipmentById`, `inventoryItems` o `getInventoryItemById` de `useData()` debe llamar al hook correspondiente.

### 2.2 Hooks de React llamados de forma condicional — **Hecho**

- `EquipmentDetail.tsx` devolvía el spinner antes de un `useMemo`. Cuando llegaban los datos, el render tenía un hook más, y React falla en ese caso («Rendered more hooks than during the previous render»).
- `TaskDetailModal.tsx` hacía `return null` antes de 14 hooks. Hoy solo se monta con una tarea, así que no fallaba, pero bastaba un cambio en quien lo usa para romperlo.

Se movió el `useMemo` antes de los `return` y el modal se separó en un envoltorio sin hooks más el contenido. Ahora ESLint vigila esta regla en el CI (§3.1).

## 3. Calidad del código

| # | Hallazgo | Estado |
|---|---|---|
| 3.1 | No había ESLint, así que nada vigilaba las reglas de los hooks. Ya hubo un fallo de este tipo en `useOrderForm`, y esta revisión encontró los dos de §2.2. | **Hecho.** `eslint.config.js` con `typescript-eslint` y `react-hooks`, `npm run lint` y un paso «Lint» en el CI. Solo los errores detienen el CI. Quedan 243 avisos para ir bajando: 199 de `any`, 25 de variables sin usar, 13 de dependencias de efectos y 8 de `confirm()`/`prompt()`. |
| 3.2 | Código muerto: <br>- `uploadImageToStorage`, `deleteImageFromStorage` y `getUsername` en `utils/index.ts`; <br>- `utils/storagePaths.ts`, que apuntaba a buckets que no existen (`user-photos`, `client-photos`); <br>- `completeOrderAndUpdateEquipment` repetida en `DataContext`, donde nadie la usaba (la que se usa es la de `useOrderActions`, validada con Zod); <br>- la dependencia `@google/generative-ai`, sin uso. | **Hecho.** Todo retirado. |
| 3.3 | Errores menores que señaló ESLint: <br>- bloques `catch` vacíos; <br>- un `@ts-ignore`; <br>- un `useState` sin usar; <br>- un `new Promise(async …)` en `pdfGenerator.ts`; <br>- espacios Unicode en un comentario; <br>- un escape innecesario; <br>- `let` que debían ser `const`. | **Hecho.** |
| 3.4 | Dos sistemas de avisos: el componente `Toast`, en `AdminPanel` y `CompanyForm`, y `notify`, en el resto. | **Hecho:** `AdminPanel` y `CompanyForm` usan `notify`; `Toast.tsx` borrado. |
| 3.5 | Ocho `confirm()`/`prompt()` del navegador bloquean la pantalla igual que lo hacía `alert()`. | **Hecho:** `confirmDialog`/`promptDialog` (`src/utils/dialog.ts`) y `<DialogHost />`; `no-alert` pasa a error en ESLint. |
| 3.6 | Tres piezas distintas para saber si hay conexión: `useOfflineStatus`, `useConnectivityStatus` y `utils/connectivity`. | **Hecho:** quedan `utils/connectivity` (función pura) y `useConnectivityStatus`; `useOfflineStatus` se borró. Devolvía `isSyncing: false` fijo, así que el aviso «Sincronizando con la nube…» de `App.tsx` nunca aparecía; ahora usa `useData().isSyncing`. |
| 3.7 | Las Edge Functions se llaman a mano con `fetch` en 8 sitios; solo `update-user-password` aparece en 4 archivos. Además, `adminService` repite `toSnakeCase` en vez de usar `caseConverter`. | **Hecho:** `src/services/edgeFunctions.ts` (7 llamadas reemplazadas) y `adminService` usa `toSnakeCase` de `caseConverter`. |
| 3.8 | Componentes de más de 450 líneas: <br>- `OrderDetail` (567); <br>- `OrderSummaryView` (518); <br>- `EquipmentForm` (493); <br>- `NewOrder` (491); <br>- `CompanyForm` (465). | **Hecho (10/12/2026).** Quedan en 294, 190, 259, 147 y 307 líneas: <br>- secciones en `order/summary/`, `order/new/`, `equipment/form/` y `admin/company/`; <br>- lógica pura con tests en `utils/orderTiming.ts`, `utils/equipmentForm.ts`, `utils/companyForm.ts` y `warrantyReopenUpdate` (`utils/warranty.ts`); <br>- hooks `useOrderClosingDraft`, `useWarrantyEvidence` y `useSpeechDictation` (el dictado estaba copiado en dos formularios). <br>Arreglos encontrados al dividir: <br>- en la PWA instalada las fotos de garantía se guardaban en base64 aunque hubiera conexión (comparaba con el texto `Online`); <br>- la foto de garantía se borraba de Storage antes de quitarla de la orden; <br>- la tarjeta de mantenimiento decía «en 1 días» el día del vencimiento; <br>- la barra azul de «Cronometría» no se veía (clase `w-1.s`); <br>- los modales propios de iniciar, reiniciar, desvincular y reabrir por garantía pasan a `confirmDialog`. |
| 3.9 | Restos de otras plataformas: <br>- de Firebase: `firestore.rules`, `database.rules.json`, `storage.rules` y `firestore.indexes.json`; <br>- de un despliegue con Docker/Dokploy: `Dockerfile`, `nginx.conf`, `docker-compose.yml` y `README.dokploy.md`, aunque producción va en Vercel; <br>- `directivas/` y `specs/`, probablemente desactualizados. | Pendiente: confirmar con el dueño y borrarlos o moverlos a `docs/archivo/`. |
| 3.10 | Herramientas de desarrollo con 28 vulnerabilidades altas y 1 crítica: vite, vitest, `@vercel/node`, `vite-plugin-pwa` y sus dependencias. No llegan al navegador, pero sí al equipo y al CI. | **Hecho (10/12/2026):** se quitaron `@vercel/node` y `@vite-pwa/assets-generator` (no se usaban), vite pasa a 6.4.6 y `vite-plugin-pwa` a 2.0.0 (fijadas), y el resto del árbol se actualizó solo con versiones publicadas hasta el 26/11/2026 (`npm … --before=2026-11-26`). `npm audit` completo pasa de 27 altas y 1 crítica a 0 altas, 1 crítica, 6 moderadas y 2 bajas; producción sigue en 0. Build, service worker (82 entradas precargadas) y tests comprobados. Queda: <br>- la crítica es `cross-spawn` 7.0.6, solo explotable en Windows y traída por ESLint y `workbox-build`; su arreglo (7.1.x) salió el 28–29/11/2026 y puede instalarse desde el 13/12/2026; <br>- las moderadas son vitest 4.1.4 (subirla a 4.1.12 hace fallar a npm 10.9 con «Cannot read properties of null (reading 'edgesOut')»; reintentar con un npm más nuevo) y `glob`/`minimatch` dentro de `workbox-build`. |
| 3.11 | El CI usa acciones de GitHub sobre Node 20, que GitHub está retirando. | **Hecho (10/12/2026):** `actions/checkout@v6` y `actions/setup-node@v6` (ambas sobre Node 24) en `ci.yml` y `auto-version.yml`, y el CI corre con Node 22. `engines` sigue en `>=20.0.0` porque Vercel elige su versión de Node a partir de ese campo. |

## 4. Seguridad de la base de datos (asesor de Supabase)

En el resto, lo comprobado está bien:
- no hay tablas sin RLS ni políticas `USING (true)`;
- no hay escrituras permitidas al rol anónimo;
- las dos tablas con RLS y sin políticas (`assistant_verification_codes`, `password_reset_tokens`) son a propósito: solo las usa la service role.

| # | Hallazgo | Estado |
|---|---|---|
| 4.1 | 9 funciones sin `search_path` fijo: `update_updated_at_column`, `support_tickets_touch`, `normalize_company_config`, `default_built_in_tabs`, `assistant_working_hours_valid`, `assistant_service_types_valid`, `request_is_service_role`, `try_parse_date` y `try_parse_time`. | **Hecho** (migración 056, manual §10.13). |
| 4.2 | 13 funciones `SECURITY DEFINER` que puede ejecutar un visitante sin sesión (rol `anon`), entre ellas `admin_impersonate_start`/`_stop` y los helpers `current_*`. Hoy fallan o no hacen nada sin sesión, pero amplían la superficie. | **Hecho** (migración 056). |
| 4.3 | La función `seed-demo` está desplegada en producción. Está protegida con la service role, pero no hace falta allí. | **Hecho** (08/12/2026). |
| 4.4 | La extensión `pg_net` está instalada en el esquema `public`. | Pendiente, baja prioridad: moverla exige revisar los triggers que la usan. |

## 5. Rendimiento de la base de datos (asesor de Supabase)

Con 808 kB de datos todavía no se nota, pero conviene corregirlo antes de crecer.

| # | Hallazgo | Estado |
|---|---|---|
| 5.1 | 8 políticas RLS recalculan `auth.uid()` en cada fila: `users_read`, `notifications_view_own`, `notif_delete_own`, las tres de `push_subscriptions`, `equipment_orders` y `task_participants`. | **Hecho** (migración 056). |
| 5.2 | `companies` tiene 12 políticas permisivas que se solapan (SELECT y UPDATE). | **Hecho** (migración 056). |
| 5.3 | 13 claves foráneas sin índice y 14 índices sin uso. | **Hecho a medias:** creados los 13 índices; los «sin uso» se conservan a propósito (manual §10.13). |
| 5.4 | La app descarga en cada sesión todas las órdenes, clientes y usuarios de la empresa, con suscripción en tiempo real. Hoy son 284 órdenes. | Pendiente a medio plazo: paginar o acotar por fecha cuando una empresa pase de algunos miles. |

## 6. Mejoras de funcionalidad

Ordenadas por valor para una empresa de mantenimiento industrial:

1. **Inventario real** — **Hecho** (migración 055, manual §10.12).
   - Descontar el stock al cerrar la orden, en una RPC transaccional que lo registre por orden.
   - Avisar en la campana y por correo cuando un repuesto quede por debajo de su mínimo.
   - Mostrar el error si falla el guardado de repuestos.
2. **Mantenimientos preventivos automáticos.** Cuando vence la frecuencia de un equipo, crear la orden preventiva, sin técnico o con el técnico habitual. Hoy solo se avisa.
3. **Informe al cliente.** Al cerrar la orden, enviarle por correo el PDF con firmas y fotos, que hoy se descarga a mano. Opcional: un enlace de consulta de la orden.
4. **Costo de cada orden.** Mano de obra (horas por tarifa) más repuestos (ya se guarda `unit_cost_snapshot`), con exportación a Cuenti o a facturación.
5. **Indicadores.**
   - Tiempo medio de reparación.
   - Tiempo de respuesta.
   - Cumplimiento de preventivos.
   - Órdenes y horas por técnico.
   - Equipos con más fallas.
6. **Alertas por prioridad.** Avisar si una orden «Urgente» o «Alta» lleva X horas sin iniciar.
7. **Checklists por tipo de equipo.** Hoy los procedimientos son texto libre; con plantillas, el cierre sería guiado y comparable.
8. **Calendario.** Reprogramar arrastrando y ver la carga de trabajo de cada técnico.
9. **Pendientes anteriores.**
   - Adjuntos en tareas, gastos y soporte.
   - Mensajes leídos en el chat de soporte.
   - Recordatorios por WhatsApp (requiere cuenta en Twilio).

## 7. Pruebas

| Área | Pruebas / archivos |
|---|---|
| `src/utils` | 26 / 36 (antes 19 / 31) |
| `src/services` | 4 / 9 |
| `src/hooks` | 8 / 19 (antes 3 / 17) |
| `src/context` | 1 / 4 |
| `src/components` | 6 / 95 |
| `supabase/functions` | 9 / 37 de lógica de `_shared`, y el control de acceso de las 17 funciones desplegadas (todas menos `seed-demo`; 11/12/2026) |
| `e2e/` (Playwright) | 6 archivos, 15 casos contra Supabase local (12/12/2026) |

**Hecho (11/12/2026): hooks de datos.** `useSyncManager`, `useSupabaseActions`, `useFileHandler` y `useOrderForm` tienen pruebas (49 casos, con IndexedDB simulada por `fake-indexeddb` y Supabase simulado). Al escribirlas aparecieron cinco fallos, ya corregidos:
- **La cola sin conexión no se drenaba al abrir la app.** El efecto miraba `text === 'Online'` (en la PWA instalada es «Híbrido») y el conteo del primer render, que siempre es 0. Las escrituras de una sesión anterior solo subían si la conexión se caía y volvía con la app abierta. Ahora se drena al abrir si hay cola y al reconectar.
- **Una red inestable descartaba escrituras hechas sin conexión.** Cada fallo de red gastaba un reintento y al cuarto la operación se borraba de la cola. Ahora los fallos de red o del servidor (sin respuesta, 408, 429 o 5xx) y los de sesión vencida (`PGRST301`–`PGRST303`) no gastan reintentos y cortan el lote, para no aplicar un `update` antes de su `create`. Solo un rechazo de la base (permisos, restricciones) gasta reintentos (`isTransientError`).
- **`useSupabaseActions` tenía otra copia del drenado de la cola** (`syncPendingWrites`), sin uso y sin el límite de reintentos. Se borró: la única cola es la de `useSyncManager`.
- **Al añadir fotos iniciales con otra ya cargada, se cruzaban las URL.** Se buscaba la URL por la posición en la lista completa y no por la subida, así que la foto nueva quedaba sin URL (o con la de otra). Además, el nombre del archivo no pasaba por `safeFileName`.
- **La fecha de una orden nueva salía en UTC.** Desde las 19:00 de Colombia el formulario proponía el día siguiente, también al crear desde el calendario, y la fecha se calculaba una sola vez al cargar el módulo. Nuevo helper `localDateISO` en `src/utils/date.ts`.

**Hecho (11/12/2026): integración de las Edge Functions.** `supabase/functions/_test/edge-functions.test.ts` (67 casos) carga cada `index.ts` real con Deno y Supabase simulados. Cubre sesión, rol, empresa, secretos de webhook y cron, CORS y el contrato «toda función sin `verify_jwt` tiene su propio control». Aparecieron dos fallos en la recuperación de clave, corregidos y desplegados en producción el 11/12/2026 (manual §10.14):
- `update-user-password` dejaba a un admin resetear la clave de un `developer` de su empresa y entrar con esa cuenta;
- `request-password-reset` buscaba con `ilike` sin escapar los comodines, así que `pl_admin` también encontraba `plXadmin`.

**Hecho (11/12/2026): pruebas de extremo a extremo en el CI.** `e2e/` (Playwright 1.63.0, 11 casos) prueba la app compilada contra un Supabase local en Docker con todas las migraciones del repositorio: Auth, PostgREST, RLS, Storage y Realtime reales, nunca producción (manual §10.15). Cubre:
- la entrada;
- todas las pestañas del admin;
- los enlaces directos en una pestaña nueva;
- el aislamiento entre empresas;
- el descuento de stock;
- el cierre completo de una orden por el técnico, con fotos, firmas y aprobador.

Al escribirlas apareció un fallo grave, ya corregido:
- **Las actualizaciones parciales escribían los valores por defecto de Zod.** En Zod 4 (desde el 21/08/2026), `schema.partial()` sigue aplicando los `.default()`, así que `updateValidated` enviaba también cada campo que faltaba con su valor por defecto. Consecuencias:
  - Iniciar una orden borraba sus máquinas (`equipment_ids: []`), sus observaciones y sus procedimientos.
  - Subir una foto devolvía la orden en curso a «Pendiente».
  - Cambiar el estado de una máquina la desvinculaba del cliente.
  - Editar un usuario podía vaciar su correo.
  - Marcar una tarea como hecha le quitaba la marca de importante.

  En producción hay un caso con esa firma (la orden #2 de Hoteles Caribe volvió de «En Progreso» a «Pendiente» el 05/10/2026). Nuevo helper `parsePartialUpdate` (`src/utils/partialUpdate.ts`), usado por `updateValidated` y por `Tasks`: valida y devuelve solo los campos que llegan.

**Hecho (12/12/2026): recarga sin conexión.** Una prueba E2E nueva (`e2e/tests/offline-session.e2e.ts`) encontró dos fallos más, ya corregidos (manual §10.16):
- **Recargar sin conexión mostraba la pantalla de entrada de 5 a 8 segundos.** `useUserProfile` no marcaba la carga al aparecer la sesión, y la petición del perfil se reintentaba unos 7 segundos antes de caer a la copia local. Ahora marca la carga, usa la copia local de inmediato sin red y pide el perfil real al volver la conexión.
- **El calendario de Inicio lanzaba una excepción al salir de Inicio antes de 200 ms** (`scrollWidth` de un nodo desmontado). El temporizador se cancela al desmontar.

**Hecho (12/12/2026): trabajo sin conexión.** La prueba E2E del cierre sin conexión (`e2e/tests/order-offline.e2e.ts`) encontró que **sin red la pantalla no reflejaba las escrituras**: el técnico pulsaba «Iniciar» y la orden seguía pendiente, así que no podía cerrar nada en campo. `useSupabaseQuery` no releía la caché tras una escritura local, y `addItem` sin red no guardaba el registro nuevo en la caché. Corregido con un aviso de cambios locales (`onLocalCacheChange`), manual §10.17. De paso: `Login` navegaba a `/dashboard`, que no existe, y el rebote a Inicio perdía el enlace abierto con la sesión vencida.

Y confirmó un tercero, corregido en el PR #24 (`offlineCache.setOwner`, manual §10.16): **sin conexión, el usuario siguiente del mismo navegador ve la caché del anterior**, también de otra empresa. Cerrar sesión no borra IndexedDB. La prueba (`e2e/tests/offline-cache.e2e.ts`) falla siempre sin la corrección.

De paso se vio que la semilla de las pruebas no puede borrar una empresa con repuestos registrados en órdenes si empieza por la empresa: el trigger de la 055 anota la devolución contra una empresa que ya se está borrando. `delete-company` no tiene ese problema porque `admin_delete_company_rows` borra primero las órdenes; la semilla sigue el mismo orden.

## 8. Orden de trabajo propuesto

1. Hecho en esta rama: dompurify, ESLint en el CI, código muerto, hooks condicionales y carga diferida (§1.1, §2, §3.1–3.3).
2. Hecho: inventario real (§1.3 y §6.1), migración 055 aplicada en producción el 08/12/2026.
3. Hecho: endurecimiento y rendimiento de la base (§4.1–4.3 y §5.1–5.3), migración 056 aplicada en producción el 08/12/2026. De paso apareció y se corrigió un fallo: nadie podía borrar sus notificaciones (manual §10.13).
4. Hecho: limpieza de duplicados (§3.4–3.7) y división de componentes grandes (§3.8).
5. Hecho: herramientas de desarrollo y CI (§3.10 y §3.11). Pendiente menor: `cross-spawn` 7.1.x desde el 13/12/2026 y vitest 4.1.12 cuando npm deje de fallar.
6. Funcionalidades nuevas según prioridad del negocio (§6.2 en adelante).

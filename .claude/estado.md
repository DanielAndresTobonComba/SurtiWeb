# Estado del proyecto (SurtiWeb)

Leer esto primero en cada sesión en vez de releer el código. Arquitectura y comandos: CLAUDE.md y COMANDOS.md. Trampas repetidas: napkin.md.

## Cómo mantener este archivo (reglas para Claude)
1. Al empezar la sesión: correr `git rev-parse --short HEAD` y `git status --short`, y compararlos con "Sincronizado con" de abajo. Si hay commits nuevos o archivos cambiados que no están listados (el usuario editó a mano), leer esos diffs y actualizar este archivo en segundo plano, sin que lo pida.
2. Después de cualquier cambio (mío o detectado), actualizar este archivo: qué hay hoy, problemas, pendientes y la línea "Sincronizado con".
3. Cada vez que se hagan cambios, cerrar la respuesta con un recordatorio corto de los **Pendientes** de abajo.
4. No hacer commit ni push; el usuario revisa y commitea.

**Sincronizado con:** HEAD `6d53d81` (commits del usuario: `09dda93`, `1e625e2` feedback de botones, `6d53d81` "modificando cabecera de commits"). Sin commitear: `.gitignore` (ahora ignora `.claude/estado.md`), `tests/capturas.spec.js` (contraseñas fijas → aleatorias por corrida), `tests/RESULTADOS-PRUEBAS.md` (nuevo) y este archivo. Última actualización: 2026-12-08.

## Git
Repo `DanielAndresTobonComba/SurtiWeb` (rama `main`), **PÚBLICO desde 2026-12-08** para que el tutor tenga acceso (antes era privado). Revisión de seguridad del repo hecha ese día: sin llaves privadas, service account, número de WhatsApp ni rastro corporativo en archivos ni en historial; lo único público son la apiKey/appId/clave reCAPTCHA de Firebase (públicas por diseño, se protegen en consola) y el correo personal en los commits. Este archivo se agregó a `.gitignore` (lista debilidades conocidas); sigue versionado en commits anteriores hasta que el usuario corra `git rm --cached .claude/estado.md`. Identidad local personal (no la global corporativa); remoto por el alias SSH `github-personal` (clave `~/.ssh/id_ed25519_personal`). El Firebase CLI está logueado con la cuenta personal (`firebase login:list`, verificado 2026-11-29). Commits sin trailer `Co-Authored-By`. Historial reescrito a un solo commit limpio (2026-11-29) para sacar los logs del emulador y el número de WhatsApp.

Secretos fuera del repo: el número de WhatsApp vive en `js/config.js` (ignorado; plantilla en `config.example.js`) y la service account en `~/.config/surtiweb/`.

## Qué hay hoy
App web estática (HTML + ES modules, sin build) en Firebase Hosting + Firestore + Auth, plan Spark. ~3.000 líneas de app, ~2.000 de tests. Funcional: login con roles, catálogo en vivo, factura con borrador local, pedido con reserva de stock transaccional, envío por WhatsApp, pestañas admin (Pedidos, Productos, Cuentas). Reglas de Firestore son la única barrera de seguridad (ocultar pestañas con `hidden` es cosmético; `app.js` además no inicializa las secciones admin si el usuario no es admin). Suites: reglas (node:test), concurrencia (Playwright + emuladores), URLs sin PII, capturas.

Tamaños útiles: app.js 335, FirestoreOrderRepository 186, firestore.rules 106, PendingOrdersView 208, ProductsAdminView 199, ProductSelectorView 173, AccountsView 165, styles.css 501.

## Última corrida de tests
2026-12-08, todo en emuladores y todo pasó:
- `test:seguridad`: 31 de 31 (3,1 s).
- `test:emulador` (concurrencia): 30 clientes, 12 productos con stock 15, canastas de 2 a 4 productos, todos envían a la vez, semilla 2026 → 22 pedidos registrados, 8 avisos de faltante, 0 errores; stock final = inicial − vendido en los 12 productos (118 vendidas, 62 quedan). Enviar → pedido registrado: mediana 4,5 s, máx 12 s. Enviar → aviso de faltante: mediana 9,8 s, máx 12,5 s (el camino lento). Total 39 s.
- `test:urls`: 309 URLs revisadas, 0 con datos sensibles; login no usable sin JS; aviso a los 2 intentos restantes y bloqueo tras 5 fallos.
- `capturas`: 25 imágenes en `tests/capturas/` (ignoradas por git), 18 s.
- Segunda corrida el mismo día: igual resultado (22 pedidos, 8 faltantes, 0 errores; vendido 122, final 58). Los tiempos varían entre corridas (mediana de carga de página 3.755 → 1.875 ms). Resultados completos en `tests/RESULTADOS-PRUEBAS.md`.

## Mapa rápido de dónde tocar
- Todos los comandos (tests, seed, deploy) explicados: `COMANDOS.md` en la raíz.
- Pedido/stock: `orders/infrastructure/FirestoreOrderRepository.js` (placeOrder, _close, watchPending) + `isOrderReservation` en `firestore.rules`.
- Factura: `invoice/domain/Invoice.js` (syncWithCatalog, limitToStock) + `InvoiceTableView`.
- Cableado y flujo de envío: `js/app.js` (reserveStock, bootstrap*).
- Botones Ingresar y Cerrar sesión: `withFeedback(button, task)` en `js/core/buttonFeedback.js` (spinner mientras corre, palomita 700 ms al terminar; clases `is-loading`/`is-success` en `styles.css`). Probado solo visualmente en una página de prueba; no se corrieron las suites de Playwright.
- Búsquedas: `js/core/search.js` (`normalize`, `MIN_SEARCH_LENGTH`), usado por selector, admin de productos y cuentas.
- Cuentas: `FirebaseAccountRepository` (app secundaria, contraseña aleatoria, correo de reset).
- Config pública Firebase: `js/core/firebase.js`. CSP, headers y archivos excluidos del hosting: `firebase.json`.

## Problemas conocidos en el código (auditoría 2026-11-29, sin arreglar)
1. Editar un producto desde Productos escribe `stock` absoluto desde una lista cargada una sola vez: pisa descuentos de pedidos hechos mientras tanto (sobreventa). Fix: `increment(nuevo - viejo)` o enviar `stock` solo si cambió.
2. Cualquier cliente puede crear pedidos `pendiente` sin productos (las reglas no exigen reservas): spam en Pedidos.
3. `ProductRepository.getAll()` y su implementación están sin uso (código muerto).
4. Admin abre 3 lecturas completas del catálogo (catálogo vivo + pedidos + lista de Productos).
5. Número de factura `FV-SW-######` viene de localStorage: dos dispositivos repiten números (el código de pedido es lo que identifica de verdad).
6. Revisión de seguridad profunda (agente con `fable` u Opus, probando ataques en el emulador) propuesta, pendiente de confirmación del usuario.

## Pendientes

**Hacer ya**
- **Repo público:** restringir la apiKey de Firebase por dominio (Google Cloud → Credenciales) y activar App Check en "Aplicar" es ahora lo más importante; cualquiera puede leer la apiKey en GitHub. Correr `git rm --cached .claude/estado.md` y commitear; decidir si reescribir el historial para quitar versiones anteriores de este archivo.
- Redesplegar el hosting (`firebase deploy --only hosting`): `https://surtiweb.web.app/firestore-debug.log` está público (200) y contiene la ruta local. `firebase.json` ya excluye `*.md` y `*.log` (commiteado en `09dda93`), pero el sitio no se actualiza hasta el deploy.
- Borrar los dos `firestore-debug.log` del disco (ya ignorados; se regeneran con el emulador).
- Borrar la llave de service account (`~/.config/surtiweb/serviceAccountKey.json`) en la consola si no se va a re-sembrar pronto.

**Revisar en Google Cloud y Firebase (consola; Claude no puede verlo)**
Claude solo tiene la carpeta de código: no accede a tu cuenta de Google, y lo desplegado puede diferir de lo que hay en el repo. El usuario debe mirar estos puntos y pasar capturas o el texto para que Claude los revise:
- **Google Cloud → APIs y servicios → Credenciales:** la apiKey debe tener restricción de aplicación "Sitios web" con solo `surtiweb.web.app` y `surtiweb.firebaseapp.com`, y restricción de API (Identity Toolkit, Firestore, Token Service, App Check).
- **Authentication → Configuración → Dominios autorizados:** solo los propios; quitar `localhost` si ya no se usa.
- **Authentication → Método de acceso:** solo correo/contraseña; ver si el registro libre está permitido.
- **Authentication → Plantillas:** el correo de restablecer contraseña debe apuntar al dominio propio.
- **App Check:** si Firestore y Auth están en "Aplicar" o "Monitoreo" (hoy en monitoreo: no bloquea nada); la clave de reCAPTCHA solo con los dominios propios. Activar "Aplicar" cuando el sitio funcione sin errores.
- **Firestore → Reglas:** que lo publicado sea igual a `firestore.rules`, y la fecha de la última publicación.
- **Firestore → Índices y Uso:** consumo diario frente al límite gratis de Spark.
- **IAM (Google Cloud):** quién tiene acceso al proyecto y con qué rol (buscar cuentas corporativas).
- **Cuentas de servicio:** cuántas llaves existen; borrar las que no se usen.
- **Hosting:** qué versión está publicada y qué archivos contiene.

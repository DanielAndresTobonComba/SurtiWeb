# Estado del proyecto (SurtiWeb)

Leer esto primero en cada sesión en vez de releer el código. Actualizar al cerrar cualquier cambio relevante (fecha abajo). Arquitectura y comandos: ver CLAUDE.md. Trampas repetidas: ver napkin.md.

Última actualización: 2026-11-29 (auditoría inicial con ponytail; solo se movió `normalize` a core).

## Git
Repo privado `DanielAndresTobonComba/SurtiWeb` (rama `main`). Identidad local personal (no la global corporativa); remoto por el alias SSH `github-personal` (clave `~/.ssh/id_ed25519_personal`). Commits sin trailer `Co-Authored-By`. El push lo hace el usuario salvo que pida lo contrario. Historial reescrito a un solo commit limpio (2026-11-29) para sacar los logs del emulador y el número de WhatsApp.

Secretos fuera del repo: el número de WhatsApp vive en `js/config.js` (ignorado; plantilla en `config.example.js`) y la service account en `~/.config/surtiweb/`.

## Qué hay hoy
App web estática (HTML + ES modules, sin build) en Firebase Hosting + Firestore + Auth, plan Spark. ~3.000 líneas de app, ~2.000 de tests. Funcional: login con roles, catálogo en vivo, factura con borrador local, pedido con reserva de stock transaccional, envío por WhatsApp, pestañas admin (Pedidos, Productos, Cuentas). Reglas de Firestore son la única barrera de seguridad. Suites: reglas (node:test), concurrencia (Playwright + emuladores), URLs sin PII, capturas.

Tamaños útiles: app.js 335, FirestoreOrderRepository 186, firestore.rules 106, PendingOrdersView 208, ProductsAdminView 199, ProductSelectorView 173, AccountsView 165, styles.css 501.

## Mapa rápido de dónde tocar
- Pedido/stock: `orders/infrastructure/FirestoreOrderRepository.js` (placeOrder, _close, watchPending) + `isOrderReservation` en `firestore.rules`.
- Factura: `invoice/domain/Invoice.js` (syncWithCatalog, limitToStock) + `InvoiceTableView`.
- Cableado y flujo de envío: `js/app.js` (reserveStock, bootstrap*).
- Cuentas: `FirebaseAccountRepository` (app secundaria, contraseña aleatoria, correo de reset).
- Config pública Firebase: `js/core/firebase.js`. CSP y headers: `firebase.json`.

## Problemas conocidos (auditoría 2026-11-29, sin arreglar)
1. Editar un producto desde Productos escribe `stock` absoluto desde una lista cargada una sola vez: pisa descuentos de pedidos hechos mientras tanto (sobreventa). Fix: `increment(nuevo - viejo)` o enviar `stock` solo si cambió.
2. Cualquier cliente puede crear pedidos `pendiente` sin productos (las reglas no exigen reservas): spam en Pedidos.
3. `ProductRepository.getAll()` y su implementación están sin uso (código muerto).
4. ~~`normalize` y `MIN_SEARCH_LENGTH` duplicados~~ → resuelto 2026-11-29: viven en `js/core/search.js`.
5. Admin abre 3 lecturas completas del catálogo (catálogo vivo + pedidos + lista de Productos).
6. Número de factura `FV-SW-######` viene de localStorage: dos dispositivos repiten números (el código de pedido es lo que identifica de verdad).
7. App Check está en modo monitoreo, no obliga.

## Pendientes del usuario (consola, no se hacen desde el código)
- Restringir la apiKey de Firebase por dominio (Google Cloud → Credenciales).
- Activar App Check en modo obligatorio cuando el sitio ya funcione sin errores.
- Borrar la llave de service account (`~/.config/surtiweb/serviceAccountKey.json`) en Firebase Console si no se va a re-sembrar pronto.
- Borrar los dos `firestore-debug.log` del disco (ya están ignorados; se regeneran con el emulador).

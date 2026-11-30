# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Contexto de sesión

Al empezar, leer `.claude/napkin.md` (reglas repetidas) y `.claude/estado.md` (estado actual, problemas y pendientes) en vez de releer el código. Seguir las reglas de mantenimiento de `estado.md`: detectar con `git status`/`git rev-parse` si el usuario editó a mano y actualizarlo en segundo plano; actualizarlo tras cada cambio; y cerrar cada respuesta que haga cambios con un recordatorio corto de sus Pendientes. No hacer commit ni push (lo hace el usuario). Usar ponytail en tareas de código.

## Qué es

SurtiWeb: app web para un distribuidor de Alquería (Colombia). Los clientes arman una factura desde el catálogo y la envían por WhatsApp; al enviarla se reserva el stock en Firestore y el admin confirma o cancela el pedido en la pestaña Pedidos. Admins también gestionan productos y cuentas. La UI y los mensajes al usuario están en español; los comentarios del código en inglés.

## Stack y comandos

- Sin build ni bundler: HTML + CSS + ES modules nativos. Firebase se importa desde el CDN de gstatic (`https://www.gstatic.com/firebasejs/12.19.0/...`), no desde npm. Si se cambia la versión, hay que cambiarla en todos los imports (incluidos los `.replace(...)` de `tests/seguridad.test.js`).
- Plan gratuito Spark: no hay Cloud Functions ni Admin SDK en el navegador. Toda la seguridad vive en [firestore.rules](firestore.rules).
- Servir local: cualquier servidor estático en la raíz (los tests usan `python3 -m http.server 5510 --directory .`). Ojo: localmente la app apunta al proyecto Firebase **real** (`surtiweb`); solo los tests la redirigen a los emuladores.
- Deploy: `firebase deploy` (hosting sirve la raíz `.`, ignorando `scripts/`, `tests/`, `data/`; ver CSP estricta en [firebase.json](firebase.json) — cualquier dominio nuevo de scripts/conexiones debe añadirse ahí). `firebase deploy --only firestore:rules` para las reglas.
- Seed del catálogo: `cd scripts && npm run seed` sube `data/products.json` a `products` (id = código del producto). Necesita la service account en `~/.config/surtiweb/serviceAccountKey.json` o `SURTIWEB_SERVICE_KEY`. Se niega a correr si hay reservas pendientes.

Tests (todo desde `tests/`, requiere Firebase CLI; los scripts `pre*` copian `../firestore.rules` a `tests/`):

- `npm run test:seguridad` — suite `node:test` + `@firebase/rules-unit-testing` contra el emulador de Firestore. Replaya ataques contra las reglas reales y el código real de pedidos.
- `npm run test:emulador` — Playwright (viewport de móvil) contra emuladores Auth/Firestore. Un solo spec: `npx firebase emulators:exec --config firebase.json --project surtiweb "TARGET=emulator npx playwright test concurrencia.spec.js"`.
- `npm run test:urls` — revisa que no viaje PII/secretos en URLs. `npm run capturas` — screenshots a `tests/capturas/`. Ambos se saltan salvo con su variable (`URLS=1`, `CAPTURAS=1`).
- `npm run test:produccion` — `TARGET=prod` contra https://surtiweb.web.app con datos `PRUEBA-…`; toca el proyecto real, pedir confirmación antes de correrlo.
- `concurrencia.spec.js` se parametriza con env vars (`USUARIOS`, `STOCK`, `SEMILLA`, `ESCALONADO_MS`, …; ver cabecera del archivo).

Los specs de Playwright no modifican la app: interceptan `js/core/firebase.js` con `context.route` para inyectar `connectAuthEmulator`/`connectFirestoreEmulator` y bloquean llamadas a Firebase real y WhatsApp. `seguridad.test.js` copia los módulos de dominio y `FirestoreOrderRepository.js` a `tests/.tmp/` reescribiendo los imports del CDN a `firebase/firestore`; si cambian esos imports o rutas, hay que actualizar ese loader.

## Arquitectura

`js/features/<slice>/{domain,application,infrastructure,ui}` (hexagonal por feature): `auth`, `catalog`, `invoice`, `orders`, `accounts`, `whatsapp`. Los puertos en `domain/` son clases base abstractas que los adaptadores de `infrastructure/` extienden; los casos de uso reciben adaptadores por constructor. [js/app.js](js/app.js) es el único composition root y el único archivo que cruza fronteras entre slices; las vistas se montan con `.mount({ ...elementos DOM })` usando ids de [index.html](index.html). Las secciones admin se inicializan perezosamente al abrir su pestaña (Pedidos arranca de inmediato para mostrar el contador). `js/core/firebase.js` es la única instancia de Firebase (App Check solo en hosts de producción).

Flujos que atraviesan varios archivos:

- **Acceso**: un usuario de Firebase Auth sin documento `users/{uid}` no puede leer nada. El rol (`admin`/`client`) vive en ese documento y solo admins lo crean. Ocultar pestañas en la UI es cosmético. Crear cuenta (`FirebaseAccountRepository`) registra al usuario en una app Firebase secundaria descartable (para no cerrar la sesión del admin), con contraseña aleatoria, y le envía un correo de reset para que ponga la suya. Eliminar cuenta solo borra el perfil; el login de Auth hay que borrarlo en la consola.
- **Pedido y stock**: `PlaceOrderUseCase` → `FirestoreOrderRepository.placeOrder` corre una transacción que crea `orders/{id}` (solo quién/cuándo, `status: 'pendiente'`) y en cada producto baja `stock`, pone `lastOrderId` y agrega `reservations[orderId] = {quantity, price, name}`. Las reglas (`isOrderReservation`) validan cada producto contra sí mismo y contra la orden creada en la misma transacción (`getAfter`). Errores de contención se reintentan con backoff (hasta 12); falta de stock lanza `StockShortageError`, y `app.js` ajusta la factura con `invoice.limitToStock` y ofrece consultar por WhatsApp. Confirmar/cancelar quita la reserva (cancelar devuelve las unidades).
- **Factura**: borrador en localStorage por uid (`LocalStorageInvoiceDraftStore`), se borra al cerrar sesión. El catálogo es en vivo (`onSnapshot`) y `invoice.syncWithCatalog` re-sincroniza precios/stock/productos ocultos en cada cambio.
- **WhatsApp**: `WhatsAppWebSender` abre wa.me con el mensaje de `InvoiceMessageFormatter`; incluye el código de pedido (`orderCode`) para que el admin lo identifique. Número destino en `WHATSAPP_NUMBER` de `js/config.js`, que no se versiona: tras clonar, copiar `js/config.example.js` a `js/config.js` (sin él la app y los tests no cargan).

Al cambiar campos de `products`, `orders` o `users`, actualizar en conjunto: la whitelist `hasOnly([...])` en `firestore.rules`, el repositorio correspondiente, `data/products.json`/seed si aplica, y `tests/seguridad.test.js`.

## Elección de modelo

La sesión usa `opusplan` (`.claude/settings.json`): Opus en modo plan, Sonnet al ejecutar.

- Tareas difíciles (reglas de Firestore, pedidos/stock, concurrencia, seguridad, cambios entre varios slices): si llegan fuera del modo plan, sugerir entrar en modo plan antes de editar, para que Opus diseñe el cambio.
- Si durante la ejecución aparece un bug que ya resistió un intento, o algo delicado que el plan no cubría → subagente `tarea-dificil` (Opus).
- Tareas mecánicas (buscar, leer/resumir, textos de UI, CSS puntual, datos) → subagente `tarea-simple` (Haiku), sin preguntar.
- Lo demás se resuelve directamente. No delegar cambios de una o dos líneas que ya se tienen en contexto: el subagente arranca sin contexto y cuesta más.

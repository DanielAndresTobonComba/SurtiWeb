# Comandos de SurtiWeb

Todos se ejecutan en la terminal de tu Mac. Requisitos: Node.js, Python 3, Firebase CLI (`firebase`) y, para los tests de navegador, Playwright (se instala con `npm install`).

## Preparación (una sola vez)

```
cd tests && npm install        # dependencias de los tests (Playwright, Firebase, etc.)
cd scripts && npm install      # dependencias del seed (firebase-admin)
cp js/config.example.js js/config.js   # solo en un clon nuevo; luego pon el número real
firebase login                 # solo para desplegar o usar el emulador con tu cuenta
```

## Ver la app en local

```
python3 -m http.server 5510 --directory .
```
Sirve la carpeta en http://localhost:5510. **Ojo:** en local la app habla con el proyecto Firebase **real** (`surtiweb`), no con datos de prueba. Solo los tests la redirigen a emuladores.

## Tests (todos desde `tests/`)

Los emuladores son copias falsas de Firestore y Auth que corren en tu computador: no tocan datos reales. Cada comando copia primero `../firestore.rules` a `tests/`.

| Comando | Qué hace |
|---|---|
| `npm run test:seguridad` | Ataca las reglas de Firestore con casos reales (leer pedidos ajenos, subirse el rol, falsear precios, etc.) y comprueba que el servidor los rechaza. Es el test de seguridad principal. Usa un proyecto falso (`demo-seguridad`). |
| `npm run test:emulador` | Abre un navegador de verdad con tamaño de celular y simula clientes usando la app contra los emuladores. Incluye la prueba de concurrencia. |
| `npx firebase emulators:exec --config firebase.json --project surtiweb "TARGET=emulator npx playwright test concurrencia.spec.js"` | Corre solo la prueba de concurrencia: muchos clientes piden a la vez y verifica que nunca se venda más stock del que hay. |
| `npm run test:urls` | Revisa que ninguna dirección (URL) que viaja por el navegador lleve datos personales ni secretos. Solo corre con este comando. |
| `npm run capturas` | Toma capturas de pantalla de cada pantalla de la app en `tests/capturas/`. |
| `npm run reporte` | Abre el reporte HTML del último `test:emulador` en el navegador. |
| `npm run test:produccion` | **Cuidado:** corre contra https://surtiweb.web.app y el proyecto Firebase real, creando datos `PRUEBA-…`. Úsalo solo si de verdad quieres probar producción. |

La prueba de concurrencia se ajusta con variables antes del comando, por ejemplo `USUARIOS=50 STOCK=10 ESCALONADO_MS=5000`:
- `USUARIOS` cantidad de clientes simultáneos (30 por defecto)
- `STOCK` unidades iniciales de cada producto (15)
- `PRODUCTOS_MIN` / `PRODUCTOS_MAX` productos por pedido (2 a 4)
- `CANTIDAD_MAX` unidades máximas por producto (3)
- `SEMILLA` misma semilla = mismos pedidos, para comparar corridas (2026)
- `ESCALONADO_MS` 0 = todos envían a la vez; 10000 = repartidos en 10 s

## Seed del catálogo (desde `scripts/`)

```
cd scripts && npm run seed
```
"Seed" (semilla) significa **cargar los datos iniciales**: sube `data/products.json` a la colección `products` de Firestore, usando el código del producto como id. Si lo corres otra vez, actualiza los productos existentes en vez de duplicarlos. Va al proyecto **real**. Necesita la llave de service account en `~/.config/surtiweb/serviceAccountKey.json` (o la ruta en la variable `SURTIWEB_SERVICE_KEY`). Se niega a correr si hay pedidos pendientes con reservas, para no borrar el stock apartado.

## Despliegue (desde la raíz del proyecto)

```
firebase deploy                         # publica hosting (la web) y las reglas
firebase deploy --only hosting          # solo la web
firebase deploy --only firestore:rules  # solo las reglas de seguridad
```
Estos comandos modifican el sitio real. El hosting publica la raíz del proyecto, salvo lo que está en `ignore` dentro de `firebase.json`.

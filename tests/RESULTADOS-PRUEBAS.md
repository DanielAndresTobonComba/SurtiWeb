# Resultados de las pruebas de SurtiWeb

Fecha: 8 de diciembre de 2026. Todo se ejecutó en emuladores locales de Firestore y Auth (sin tocar datos reales), con un navegador Chromium de tamaño de celular (393 × 852). La prueba de producción no se ejecutó. Cada prueba se corrió **dos veces** el mismo día; abajo van los datos de la segunda corrida y, donde importa, la comparación con la primera.

## Resumen

| Prueba | Resultado | Duración |
|---|---|---|
| Reglas de seguridad (`npm run test:seguridad`) | 31 de 31 casos pasan, 0 fallan | 2,8 s (1.ª corrida: 3,1 s) |
| Concurrencia y flujo completo (`npm run test:emulador`) | Pasa. 30 clientes, 22 pedidos registrados, 8 avisos de faltante, 0 errores | 29,4 s (1.ª: 36,5 s) |
| Privacidad en URLs (`npm run test:urls`) | Pasa. 309 URLs revisadas, 0 con datos sensibles | 9,6 s (1.ª: 9,4 s) |
| Capturas (`npm run capturas`) | Pasa. 25 imágenes generadas | 18,3 s (1.ª: 18,3 s) |

## 1. Concurrencia y flujo completo

**Escenario:** 30 clientes · 12 productos con stock inicial 15 · canastas de 2 a 4 productos y 1 a 3 unidades por producto · semilla 2026 · todos envían al mismo tiempo.

**Resultado:** pedidos registrados 22 de 30 · avisos de faltante 8 · errores 0.

### Rendimiento (milisegundos, 2.ª corrida)

| Paso | Mediciones | Mín | Mediana | 90% | Máx | Promedio |
|---|---|---|---|---|---|---|
| Carga de la página | 30 | 710 | 1.875 | 3.275 | 3.652 | 1.976 |
| Inicio de sesión | 30 | 891 | 1.494 | 2.109 | 2.307 | 1.528 |
| Buscar y elegir un producto | 88 | 70 | 443 | 764 | 1.690 | 461 |
| Agregar a la factura | 88 | 55 | 210 | 479 | 1.000 | 266 |
| Enviar → pedido registrado | 22 | 981 | 4.012 | 8.286 | 10.062 | 4.774 |
| Enviar → aviso de faltante | 8 | 8.459 | 9.199 | 9.948 | 11.060 | 9.313 |

### Comparación de medianas entre las dos corridas (ms)

| Paso | 1.ª corrida | 2.ª corrida |
|---|---|---|
| Carga de la página | 3.755 | 1.875 |
| Inicio de sesión | 1.639 | 1.494 |
| Buscar y elegir un producto | 437 | 443 |
| Agregar a la factura | 191 | 210 |
| Enviar → pedido registrado | 4.474 | 4.012 |
| Enviar → aviso de faltante | 9.822 | 9.199 |

### Stock por producto (2.ª corrida)

| Producto | Inicial | Pedido por clientes | Vendido | Final |
|---|---|---|---|---|
| Leche Entera Alquería 1L | 15 | 26 | 14 | 1 |
| Leche Deslactosada Alquería 1L | 15 | 8 | 7 | 8 |
| Leche Alquería Chocolate 200ml | 15 | 17 | 13 | 2 |
| Yogurt Alquería Fresa 200g | 15 | 19 | 15 | 0 |
| Yogurt Griego Alquería Natural 150g | 15 | 6 | 5 | 10 |
| Kumis Alquería 1L | 15 | 12 | 7 | 8 |
| Queso Campesino Alquería 250g | 15 | 16 | 14 | 1 |
| Arequipe Alquería 250g | 15 | 12 | 7 | 8 |
| Crema de Leche Alquería 200ml | 15 | 10 | 10 | 5 |
| Leche en Polvo Alquería 900g | 15 | 10 | 10 | 5 |
| Avena Alquería Lista 1L | 15 | 9 | 6 | 9 |
| Bon Yurt Alquería 150g | 15 | 30 | 14 | 1 |
| **Total** | **180** | **175** | **122** | **58** |

Final = inicial − vendido en los 12 productos, y ninguno queda negativo. En la 1.ª corrida se vendieron 118 unidades y quedaron 62; la diferencia se debe a que cada vez gana el turno un grupo distinto de clientes. En las dos corridas hubo 22 pedidos registrados, 8 avisos de faltante y 0 errores.

### Resultado por cliente (2.ª corrida)

| Cliente | Productos | Unidades | Total | Resultado | Código | Envío (ms) |
|---|---|---|---|---|---|---|
| Cliente Prueba 01 | 3 | 6 | $16.800 | Pedido registrado | SWFR9U | 3477 |
| Cliente Prueba 02 | 4 | 5 | $19.900 | Pedido registrado | HB9YHX | 8305 |
| Cliente Prueba 03 | 3 | 6 | $16.200 | Aviso de faltante | — | 9436 |
| Cliente Prueba 04 | 4 | 8 | $30.600 | Aviso de faltante | — | 8948 |
| Cliente Prueba 05 | 2 | 3 | $11.100 | Pedido registrado | 7NQ2HT | 5657 |
| Cliente Prueba 06 | 4 | 10 | $44.200 | Pedido registrado | OK8GWV | 8112 |
| Cliente Prueba 07 | 2 | 5 | $11.300 | Pedido registrado | N40PB7 | 6280 |
| Cliente Prueba 08 | 2 | 5 | $60.900 | Pedido registrado | BYU18N | 1832 |
| Cliente Prueba 09 | 3 | 8 | $92.800 | Pedido registrado | T6HRRH | 3714 |
| Cliente Prueba 10 | 4 | 6 | $17.200 | Aviso de faltante | — | 9468 |
| Cliente Prueba 11 | 3 | 7 | $25.000 | Aviso de faltante | — | 9472 |
| Cliente Prueba 12 | 3 | 6 | $34.400 | Aviso de faltante | — | 8459 |
| Cliente Prueba 13 | 4 | 9 | $36.200 | Aviso de faltante | — | 8961 |
| Cliente Prueba 14 | 2 | 4 | $64.600 | Pedido registrado | U7FOEJ | 3060 |
| Cliente Prueba 15 | 2 | 4 | $23.700 | Pedido registrado | LF3GVO | 2040 |
| Cliente Prueba 16 | 2 | 5 | $17.300 | Pedido registrado | I4DRCK | 4014 |
| Cliente Prueba 17 | 4 | 6 | $21.500 | Pedido registrado | 7UEU9Y | 9477 |
| Cliente Prueba 18 | 2 | 4 | $19.200 | Pedido registrado | ZMVYHT | 1556 |
| Cliente Prueba 19 | 3 | 7 | $33.400 | Pedido registrado | QR5QTT | 4009 |
| Cliente Prueba 20 | 3 | 7 | $24.400 | Pedido registrado | MPZDS6 | 10062 |
| Cliente Prueba 21 | 4 | 4 | $13.300 | Pedido registrado | WUOHRG | 7837 |
| Cliente Prueba 22 | 3 | 8 | $44.300 | Pedido registrado | UJBFZN | 981 |
| Cliente Prueba 23 | 4 | 9 | $46.100 | Pedido registrado | ZTHY5Y | 6544 |
| Cliente Prueba 24 | 2 | 4 | $13.400 | Aviso de faltante | — | 11060 |
| Cliente Prueba 25 | 3 | 5 | $14.000 | Pedido registrado | QOVM8C | 5924 |
| Cliente Prueba 26 | 2 | 6 | $12.900 | Pedido registrado | CFNBW8 | 1096 |
| Cliente Prueba 27 | 4 | 7 | $30.200 | Aviso de faltante | — | 8700 |
| Cliente Prueba 28 | 3 | 5 | $44.700 | Pedido registrado | THE2IH | 2202 |
| Cliente Prueba 29 | 2 | 2 | $8.700 | Pedido registrado | ZPBDAB | 1196 |
| Cliente Prueba 30 | 2 | 4 | $19.700 | Pedido registrado | WYV9YQ | 7650 |

## 2. Privacidad en URLs

Se usó la app como una persona (login, pedido, recuperar contraseña, crear cuenta y buscar cuentas) registrando todas las URLs que pidió el navegador.

- URLs registradas: **309**.
- Formulario de login usable sin JavaScript: **no**.
- Aviso al quedar 2 intentos: **sí**. Bloqueo tras 5 fallos, aun con la contraseña correcta: **sí**.

| Dato buscado | URLs que lo contienen |
|---|---|
| Contraseña del cliente | 0 |
| Contraseña del admin | 0 |
| Correo del cliente | 0 |
| Correo del admin | 0 |
| Correo de la cuenta nueva | 0 |
| Nombre del cliente | 0 |
| Nombre de la cuenta nueva | 0 |
| Token de sesión (JWT) | 0 |

Destinos contactados: servidor local (`127.0.0.1:5510`), emuladores de Firestore (`127.0.0.1:8080`) y Auth (`127.0.0.1:9099`), `identitytoolkit.googleapis.com`, `wa.me` y `www.gstatic.com`.

## 3. Reglas de seguridad

31 de 31 casos pasan (2,8 s), en tres grupos:
- **Flujo correcto:** reservar con precio y nombre reales, pedido de 40 productos, cancelar devuelve exactamente lo reservado y no se puede cancelar dos veces, confirmar deja el stock vendido, producto ocultado a mitad de compra, precio cambiado antes de enviar, el admin edita un producto sin borrar reservas.
- **Ataques:** precio o nombre falso, reservar más unidades de las descontadas, firmar como otro negocio, tocar reservas ajenas, reusar un pedido, stock negativo, producto oculto, leer datos ajenos, cuenta sin perfil, subirse a admin, cambiar precios o cerrar su propio pedido, HTML o textos gigantes.
- **Abuso de la API:** tipos cambiados, campos extra, rutas manipuladas, cadenas de inyección, consultas sin filtro, cliente que cambia su propio nombre o correo, admin que intenta quitarse el rol.

## 4. Capturas de pantalla

25 imágenes en `tests/capturas/` (git las ignora): `01-inicio-sesion`, `02-inicio-sesion-error`, `03-recuperar-contrasena`, `04-recuperar-contrasena-enviado`, `05-facturacion-vacia`, `06-facturacion-buscador`, `07-facturacion-factura`, `08-facturacion-popup-vaciar`, `09-facturacion-popup-enviar`, `10-whatsapp-mensaje`, `11-facturacion-aviso-faltante`, `12-facturacion-factura-ajustada`, `13-pedidos-pendientes`, `14-pedidos-popup-confirmar`, `15-pedidos-popup-cancelar`, `16-productos-buscador`, `17-productos-resultados`, `18-productos-popup-nuevo`, `19-productos-creado`, `20-productos-popup-editar`, `21-productos-popup-eliminar`, `22-cuentas`, `23-cuentas-creada`, `24-cuentas-busqueda`, `25-cuentas-popup-eliminar`.

## Limitaciones

- Son datos de emuladores en un computador de desarrollo; los tiempos en el sitio publicado serán distintos.
- La concurrencia se midió en dos corridas. Los tiempos varían entre corridas (por ejemplo, la carga de página pasó de 3.755 a 1.875 ms de mediana).
- No se ejecutó la prueba de producción (`npm run test:produccion`).
- No hay pruebas dirigidas de componentes individuales de la interfaz; el inicio de sesión se ejercita dentro de la prueba de concurrencia.

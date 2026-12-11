# Plataforma DICOM

Tienda en línea, cotizador y panel de administración de DICOM.

## Qué hay hasta ahora (fase 1, núcleo)

| Archivo | Qué hace |
| --- | --- |
| `src/nucleo/configuracion.ts` | Valores de negocio: factores por marca, IVA, corte de envío, envío gratis desde $2,000, tope de 30 kg, horario de actualización |
| `src/nucleo/precios.ts` | Costo (precio DIBSA × factor), precio de venta, IVA y utilidad por producto y por pedido |
| `src/nucleo/entrega.ts` | Avisos "se envía hoy", "mayor tiempo de entrega", "consultar", cuenta regresiva del corte y cálculo del envío ($199 con IVA incluido; gratis desde $2,000 antes de IVA; piezas de más de 30 kg o de peso por confirmar se cotizan aparte) y montos del pedido (total = subtotal con IVA + $199; se guarda el envío sin IVA, $171.55) |
| `src/nucleo/importar-dibsa.ts` | Lee el archivo de DIBSA, une repetidos, deduce categoría y decide el horario de actualización |
| `db/esquema.sql` | Estructura de la base de datos (PostgreSQL / Supabase), con bitácora de inventario |
| `.github/workflows/actualizar-dibsa.yml` | Actualización automática del catálogo desde DIBSA (ver abajo) |
| `pruebas/nucleo.test.ts` | Pruebas automáticas de todas las reglas |
| `src/pedidos/crear-pedido.ts` | `POST /api/pedidos`: la página manda cliente, dirección, factura y piezas; el servidor revisa existencia y calcula subtotal, envío, IVA y total con el catálogo vigente (el navegador nunca manda precios) |
| `src/pedidos/catalogo-servidor.ts` | Catálogo del servidor (precio, costo, existencia, peso, solo cotizar) armado con las mismas reglas que el catálogo de la página |
| `src/pedidos/cors.ts` | Permite que la página llame a la API desde otro dominio (solo el de `URL_SITIO`) |
| `pruebas/pedidos.test.ts` | Pruebas de la creación de pedidos: montos, envío, errores y CORS |
| `src/pagos/configuracion-pagos.ts` | Lee las variables de entorno del cobro y los correos (ver `.env.ejemplo`) |
| `src/pagos/mercadopago.ts` | Mercado Pago Checkout Pro: crea la liga de pago (total con IVA, MXN), consulta pagos y valida la firma de las notificaciones |
| `src/pagos/crear-pago.ts` | `POST /api/pagos/crear`: liga de pago de un pedido pendiente, con el total guardado |
| `docs/guia-mercado-pago.md` | Guía paso a paso para preparar la cuenta de Mercado Pago |
| `src/pagos/webhook.ts` | `POST /api/pagos/webhook`: confirma el pago con Mercado Pago, marca el pedido pagado y manda los correos |
| `src/pagos/correo.ts` | Correos con Resend: aviso interno de pedido pagado (con utilidad) y confirmación al cliente |
| `src/pagos/pedidos.ts` | Pedido y repositorio en memoria (la base de datos llega con Supabase) |
| `src/pagos/servidor-prueba.ts` | Servidor local para crear pedidos y probar un pago en el entorno de pruebas |
| `pruebas/pagos.test.ts` | Pruebas del cobro, sin conexión a internet |

## Actualización automática desde DIBSA

- GitHub Actions descarga el archivo de existencias de DIBSA y el de ISB de lunes a viernes a las 9:00, 15:00 y 19:00, y el sábado a las 9:00 y 13:00 (hora del centro de México).
- Si una descarga falla, el archivo de DIBSA pesa menos de 1 MB, el de ISB menos de 100 KB, o alguno no trae la columna `ID_PRODUCTO`, el proceso se detiene y `sitio/datos.json` no se toca.
- El exportador tampoco escribe `sitio/datos.json` (termina con error) si al archivo de DIBSA le faltan las columnas `ID_PRODUCTO`, `MARCA`, `PRECIO_UNITARIO` o alguna sucursal, si salen menos de 10,000 piezas, o si salen menos del 70 % de las que había (a mano, `--forzar` se salta solo esta última revisión). Solo corre una actualización a la vez.
- Precio de venta: costo (precio DIBSA × factor de la marca) + 25 % de utilidad.
- Solo se publican piezas con existencia, también las de "solo cotizar". No se publican los renglones de cobro o servicio de DIBSA (flete, anticipo, cargo por orden mínima, servicios digitales).
- Pieza sin peso conocido: peso por confirmar (`kg = -1`, su envío se cotiza) solo si por su tamaño parece grande (regla de la dueña, 2026-12-11; constantes en `src/catalogo/reglas-catalogo.ts`): rodamiento con peso estimado de más de 30 kg o, si sus medidas son aproximadas, agujero de 150 mm o más; chumacera o soporte con agujero de 110 mm o más; pieza de 2.5 m o más de largo (guías, flechas y husillos de 3 o 6 m). Retenes, bandas, lubricantes, accesorios, manguitos, insertos, rótulas, seguidores, lineales, bujes, coples y cadenas nunca, salvo cadena desde $60,000. Si no se puede leer el tamaño (conos y tazas TIMKEN en pulgadas, piezas sin designación conocida), desde $60,000 de precio de venta. Lo demás se vende normal.
- ISB es inventario propio en CDMX: su existencia sale de `https://italiarodamientos.com/wp-content/stock-i.csv` (opción `--isb` del exportador) y su precio, de DIBSA. Una pieza ISB que no está en ese archivo queda sin existencia; las que solo están en ese archivo (sin precio de DIBSA) no se publican.
- Si todo sale bien, genera `sitio/datos.json` y lo guarda en el repositorio solo cuando cambió.
- Para correrla a mano: pestaña Actions > "Actualizar catálogo DIBSA" > Run workflow.
- El horario está en UTC dentro del archivo; México centro no usa horario de verano, así que no cambia durante el año.

## Cómo probar

```
npm run pruebas
npm run importar -- ruta/al/stock.csv
```

Pago de prueba: copiar `.env.ejemplo` a `.env`, llenarlo con credenciales de prueba de Mercado Pago y correr `npm run pagos:prueba` (abre `http://localhost:3000/pedido/PRUEBA-0001`). Para recibir notificaciones, `URL_SITIO` debe ser una dirección pública que llegue a ese puerto.

Pedido de prueba: con el servidor corriendo, `POST http://localhost:3000/api/pedidos` crea un pedido y regresa su folio y montos; luego `/pedido/FOLIO` lo cobra. El catálogo sale del `stock.csv` indicado en `STOCK_CSV` (y `STOCK_ISB_CSV`); sin ellos usa un catálogo mínimo de ejemplo (6205-2RS SKF, 6305-2Z FAG, UCP205-16 SKF, 23240-E1-K FAG de más de 30 kg y una polea Martin que solo se cotiza).

Requiere Node 22.18 o superior. No hay dependencias que instalar.

## Pendiente de definir por DICOM

- Correo para solicitudes ("Consultar tiempo de entrega"). Los avisos de pedido pagado van a Ventas_Dicom@distind.com.mx, dist.ind.com@gmail.com y covarrubias@distind.com.mx (`CORREO_PEDIDOS`).
- Repositorio de GitHub, dominio y cuentas (Vercel, Supabase, Mercado Pago, PAC).

## Nomenclatura (2026-11-15)
`src/nucleo/nomenclatura.ts` lee cada número de parte y decide si se publica, con qué pieza se une (chumaceras J7), su tipo, medidas (agujero de chumaceras en pulgadas, casquillos HK/BK) y la lista de **datos de la ficha**: solo lo que aplica a esa pieza (por ejemplo "Jaula de latón", "Juego interno C3"), sin explicar códigos. Pruebas en `pruebas/nomenclatura.test.ts`. Interruptor para códigos con "/" en `configuracion.ts`.

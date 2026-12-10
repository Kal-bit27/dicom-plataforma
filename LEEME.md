# Plataforma DICOM

Tienda en línea, cotizador y panel de administración de DICOM.

## Qué hay hasta ahora (fase 1, núcleo)

| Archivo | Qué hace |
| --- | --- |
| `src/nucleo/configuracion.ts` | Valores de negocio: factores por marca, IVA, corte de envío, tope de 35 kg, horario de actualización |
| `src/nucleo/precios.ts` | Costo (precio DIBSA × factor), precio de venta, IVA y utilidad por producto y por pedido |
| `src/nucleo/entrega.ts` | Avisos "se envía hoy", "mayor tiempo de entrega", "consultar", y envío gratis |
| `src/nucleo/importar-dibsa.ts` | Lee el archivo de DIBSA, une repetidos, deduce categoría y decide el horario de actualización |
| `db/esquema.sql` | Estructura de la base de datos (PostgreSQL / Supabase), con bitácora de inventario |
| `pruebas/nucleo.test.ts` | Pruebas automáticas de todas las reglas |
| `src/pagos/configuracion-pagos.ts` | Lee las variables de entorno del cobro y los correos (ver `.env.ejemplo`) |
| `src/pagos/mercadopago.ts` | Mercado Pago Checkout Pro: crea la liga de pago (total con IVA, MXN), consulta pagos y valida la firma de las notificaciones |
| `src/pagos/crear-pago.ts` | `POST /api/pagos/crear`: liga de pago de un pedido pendiente, con el total guardado |
| `docs/guia-mercado-pago.md` | Guía paso a paso para preparar la cuenta de Mercado Pago |
| `src/pagos/webhook.ts` | `POST /api/pagos/webhook`: confirma el pago con Mercado Pago, marca el pedido pagado y manda los correos |
| `src/pagos/correo.ts` | Correos con Resend: aviso interno de pedido pagado (con utilidad) y confirmación al cliente |
| `src/pagos/pedidos.ts` | Pedido y repositorio en memoria (la base de datos llega con Supabase) |
| `src/pagos/servidor-prueba.ts` | Servidor local con un pedido de ejemplo para probar un pago en el entorno de pruebas |
| `pruebas/pagos.test.ts` | Pruebas del cobro, sin conexión a internet |

## Cómo probar

```
npm run pruebas
npm run importar -- ruta/al/stock.csv
```

Pago de prueba: copiar `.env.ejemplo` a `.env`, llenarlo con credenciales de prueba de Mercado Pago y correr `npm run pagos:prueba` (abre `http://localhost:3000/pedido/PRUEBA-0001`). Para recibir notificaciones, `URL_SITIO` debe ser una dirección pública que llegue a ese puerto.

Requiere Node 22.18 o superior. No hay dependencias que instalar.

## Pendiente de definir por DICOM

- Utilidad sobre el costo (hoy 20% provisional).
- Correo para avisos de pedido y solicitudes.
- Repositorio de GitHub, dominio y cuentas (Vercel, Supabase, Mercado Pago, PAC).

## Nomenclatura (2026-11-15)
`src/nucleo/nomenclatura.ts` lee cada número de parte y decide si se publica, con qué pieza se une (chumaceras J7), su tipo, medidas (agujero de chumaceras en pulgadas, casquillos HK/BK) y la lista de **datos de la ficha**: solo lo que aplica a esa pieza (por ejemplo "Jaula de latón", "Juego interno C3"), sin explicar códigos. Pruebas en `pruebas/nomenclatura.test.ts`. Interruptor para códigos con "/" en `configuracion.ts`.

# Guía: preparar tu cuenta de Mercado Pago para la tienda DICOM

Esta guía es para ti, Kal. Son los pasos que solo tú puedes hacer, porque piden entrar a tu cuenta. El código de la tienda ya está listo para usarlos.

**Regla de oro:** las claves (credenciales) nunca se pegan en el chat ni en un correo. Se guardan en un lugar seguro (por ejemplo, un gestor de contraseñas) y después se capturan en el panel del servidor donde viva la página (variables de entorno). Si una clave se filtra, se puede regenerar en el mismo panel.

## Cómo funciona el cobro (en sencillo)

1. El cliente arma su carrito y da clic en **Pagar**.
2. La tienda le pide a Mercado Pago una "liga de pago" con el total del pedido (con IVA, en pesos). La liga dura 48 horas.
3. El cliente paga en la pantalla segura de Mercado Pago (tarjeta de crédito o débito, y lo que tengas activado: OXXO, transferencia, etc.). Los datos de la tarjeta nunca pasan por nuestra página.
4. Mercado Pago avisa a la tienda en automático (esto se llama **webhook**). La tienda comprueba directamente con Mercado Pago que el pago esté aprobado y que el monto sea exacto.
5. Si todo cuadra: el pedido se marca **PAGADO**, te llega un correo con el pedido (incluye tu costo y utilidad, solo para ti) y al cliente le llega su confirmación.
6. Si alguien paga dos veces el mismo pedido, te llega una alerta para que hagas el reembolso.

La factura (CFDI) la emite DICOM; Mercado Pago solo cobra. Nunca se menciona a DIBSA al cliente.

## Paso 1. Crear la aplicación

1. Entra a [Tus integraciones](https://www.mercadopago.com.mx/developers/panel/app) con tu cuenta de Mercado Pago de DICOM.
2. Da clic en **Crear aplicación**.
3. Nombre: `Tienda DICOM`.
4. Tipo de solución: **Pagos online**. Si pregunta si usas una plataforma de e-commerce, responde **No** (la tienda es propia).
5. Producto a integrar: **Checkout Pro**.
6. Acepta los términos y crea la aplicación.

## Paso 2. Credenciales de prueba (para practicar sin dinero real)

1. Dentro de la aplicación, en el menú de la izquierda, busca **Credenciales de prueba**.
2. Verás dos datos: **Public Key** y **Access Token**. El Access Token de prueba empieza con `TEST-`.
3. Copia el **Access Token** y guárdalo en tu gestor de contraseñas con el nombre `MP_ACCESS_TOKEN (prueba)`.

## Paso 3. Cuentas de prueba (un comprador falso)

1. En la aplicación, entra a **Cuentas de prueba** y crea una cuenta de tipo **Comprador** (país México).
2. Guarda su usuario y contraseña. Con esa cuenta harás compras de práctica.
3. Tarjetas de prueba (no cobran nada):

| Tarjeta | Número | Código | Vence |
| --- | --- | --- | --- |
| Mastercard crédito | 5474 9254 3267 0366 | 123 | 11/30 |
| Visa crédito | 4075 5957 1648 3764 | 123 | 11/30 |
| Visa débito | 4189 1412 2126 7633 | 123 | 11/30 |

En "Nombre del titular" escribe `APRO` para un pago aprobado, `OTHE` para uno rechazado o `CONT` para uno pendiente. Haz las compras de prueba en una ventana de incógnito.

## Paso 4. Notificaciones automáticas (webhook)

Esto es lo que permite que el pago se compruebe solo.

1. En la aplicación, entra a **Webhooks > Configurar notificaciones**.
2. **URL modo pruebas:** `https://TU-DOMINIO/api/pagos/webhook` (cambia TU-DOMINIO por el de la tienda cuando esté publicada; mientras tanto lo dejamos pendiente y te aviso cuál poner).
3. En **Eventos**, marca solo **Pagos**.
4. Da clic en **Guardar**. Aparecerá una **clave secreta**. Revélala y guárdala en tu gestor de contraseñas como `MP_WEBHOOK_SECRET`.

## Paso 5. Correo donde recibirás los pedidos

Necesito que me digas a qué correo quieres que lleguen los avisos de pedidos pagados (por ejemplo `pedidos@tu-dominio.mx`). Ese dato sí lo puedes escribir en el chat, no es secreto.

Para mandar correos desde la tienda usaremos **Resend** (tiene plan gratuito, suficiente para empezar):

1. Crea una cuenta en [resend.com](https://resend.com).
2. En **Domains**, agrega tu dominio y copia los registros DNS que te muestre en el panel de tu dominio (donde lo compraste). Así los correos salen como `ventas@tu-dominio.mx` y no caen en spam.
3. En **API Keys**, crea una clave y guárdala como `RESEND_API_KEY`.

## Paso 6. Pasar a producción (cobros reales)

Hazlo solo cuando las compras de prueba funcionen.

1. En la aplicación, entra a **Credenciales de producción** y actívalas. Te pedirá datos del negocio (giro, sitio web). Usa los datos de DICOM.
2. Guarda el **Access Token de producción** (empieza con `APP_USR-`) como `MP_ACCESS_TOKEN (producción)`. Este es el más delicado: nunca lo compartas.
3. En **Webhooks**, llena también la **URL modo producción** con la misma dirección `https://TU-DOMINIO/api/pagos/webhook`.

## Dónde se capturan las claves

Cuando la página esté publicada (plan: Vercel), en el panel del proyecto, en **Settings > Environment Variables**, se dan de alta:

| Variable | Qué es |
| --- | --- |
| `MP_ACCESS_TOKEN` | Access Token de Mercado Pago (primero el de prueba, luego el de producción) |
| `MP_WEBHOOK_SECRET` | Clave secreta del webhook |
| `URL_SITIO` | Dirección de la tienda, por ejemplo `https://tu-dominio.mx` |
| `CORREO_PEDIDOS` | Correo donde recibes los pedidos |
| `RESEND_API_KEY` | Clave de Resend |
| `CORREO_REMITENTE` | Correo desde el que sale todo, por ejemplo `ventas@tu-dominio.mx` |

Te acompaño en ese paso cuando lleguemos.

## Comisiones

Mercado Pago cobra una comisión por cada venta (varía según el plazo en que quieras recibir el dinero). El correo de cada pedido te muestra cuánto te llegó neto. Tus tarifas exactas aparecen en tu cuenta de Mercado Pago, en la sección de costos o tarifas.

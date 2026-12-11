# Seguridad de la tienda DICOM (en sencillo)

Esta hoja explica qué protege a la tienda, qué debe hacer ventas y qué hacer si algo se detiene.

## Qué protecciones hay hoy

- **Catálogo automático con revisiones.** Tres veces al día (dos los sábados) GitHub baja los archivos de DIBSA e ISB y arma el catálogo del sitio. Antes de publicarlo revisa que el archivo sea creíble. Si algo no cuadra, **no publica nada** y el sitio se queda con el catálogo anterior. Se detiene cuando:
  - al archivo le faltan columnas, o salen menos de 10,000 piezas;
  - salen menos del 70 % de las piezas que había;
  - más del 0.5 % de los renglones traen datos imposibles (precio de DIBSA menor a $1 o más de 100,000 piezas en una sucursal). Si son pocos, solo esos renglones se quitan y el resto se publica;
  - más del 2 % de las piezas bajan a menos de la mitad de su precio anterior.
- **Base de datos cerrada.** Cuando se active la base de datos (Supabase), ninguna tabla se puede leer ni cambiar con la clave pública: solo el servidor de la tienda tiene acceso. Así nadie puede ver datos de clientes, marcar un pedido como pagado o cambiar precios desde fuera.
- **Pago en línea (cuando se active):** el servidor calcula el total con sus propios precios; la página no manda precios.

## Regla para ventas mientras los pedidos llegan por correo o WhatsApp

Hoy no hay servidor: el pedido llega como un texto que arma la página del cliente. **El cliente puede editar ese texto** antes de mandarlo (precios, cantidades, totales, existencias).

Por eso: **ventas siempre toma el precio y la existencia de su propio sistema**, nunca de los totales o precios que vienen en el correo o en el mensaje. El mensaje solo sirve para saber qué piezas y cuántas quiere el cliente. Si el precio del mensaje no coincide con el del sistema, vale el del sistema.

## Si la actualización automática se detiene

1. GitHub te manda un correo: "Run failed: Actualizar catalogo DIBSA". El sitio **sigue funcionando** con el catálogo anterior; no hay prisa.
2. Abre el correo y entra a la ejecución en rojo; en el paso "Generar sitio/datos.json" está el motivo en español, con la regla que se rompió y ejemplos de piezas (por ejemplo "regla de bajadas de precio: … 6208-2RS de $120 a $0.50").
3. Compara esas piezas con lo que ves en el sistema de DIBSA o pregunta a DIBSA:
   - **Si es un error de DIBSA** (precios en cero, archivo cortado): no hagas nada. La siguiente actualización lo intentará de nuevo y publicará cuando el archivo esté bien.
   - **Si el cambio es real** (por ejemplo, DIBSA bajó muchos precios a propósito): pide a quien mantiene el sitio que corra la actualización una vez con `--forzar`. Esa opción se salta las revisiones de piezas, renglones no válidos y bajadas de precio (no la de columnas ni la del mínimo de 10,000 piezas).
4. Si falla varios días seguidos, avisa a quien mantiene el sitio.

## Antes de activar los pagos en línea

- [ ] La base de datos se creó con `db/esquema.sql` completo (incluye la parte final de "Seguridad"). Para comprobarlo, en Supabase → Table Editor cada tabla debe decir "RLS enabled".
- [ ] Las claves (Mercado Pago, la clave `service_role` de Supabase, correo) están solo en las variables de entorno del servidor, nunca en la página, en el repositorio ni en un chat. La clave `service_role` nunca va en la página.
- [ ] Ver `docs/guia-mercado-pago.md` para las claves de Mercado Pago y el aviso de pago (webhook).
- [ ] En la plataforma donde viva el servidor está activado un límite de solicitudes por minuto (rate limit) para que nadie pueda saturar la tienda o probar folios a la fuerza.
- [ ] Se hizo una compra de prueba completa y el correo de "pedido pagado" llegó con el monto correcto.

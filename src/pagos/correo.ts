// Correos del cobro, enviados con la API HTTP de Resend (sin dependencias).
// Los textos al cliente solo hablan de DICOM y nunca muestran costos ni utilidad.
import type { ConfiguracionPagos } from './configuracion-pagos.ts';
import type { PagoMercadoPago } from './mercadopago.ts';
import type { DireccionEnvio, Pedido } from './pedidos.ts';

export interface ContenidoCorreo {
  asunto: string;
  html: string;
  texto: string;
}

export interface Correo extends ContenidoCorreo {
  para: string;
}

export async function enviarCorreo(
  correo: Correo, config: ConfiguracionPagos, fetchFn: typeof fetch = fetch,
): Promise<void> {
  if (!config.resendApiKey || !config.correoRemitente) {
    throw new Error('No se puede enviar el correo: faltan RESEND_API_KEY o CORREO_REMITENTE');
  }
  const r = await fetchFn('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.resendApiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: config.correoRemitente,
      to: [correo.para],
      subject: correo.asunto,
      html: correo.html,
      text: correo.texto,
    }),
  });
  if (!r.ok) {
    let detalle = '';
    try { detalle = ((await r.json()) as { message?: string }).message ?? ''; } catch { /* sin JSON */ }
    throw new Error(`Resend rechazó el correo "${correo.asunto}" (HTTP ${r.status})${detalle ? `: ${detalle}` : ''}`);
  }
}

export function escaparHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const formatoPesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const pesos = (n: number) => formatoPesos.format(n);
const h = escaparHtml;

function direccionEnLineas(d: DireccionEnvio): string[] {
  return [
    d.calle,
    d.colonia ? `Col. ${d.colonia}` : '',
    `${d.ciudad}, ${d.estado}, C.P. ${d.codigo_postal}`,
    d.referencias ? `Referencias: ${d.referencias}` : '',
  ].filter(Boolean);
}

function tablaRenglones(pedido: Pedido): string {
  const filas = pedido.renglones.map((r) => `<tr>`
    + `<td>${h(r.numero_de_parte)}</td><td>${h(r.marca)}</td>`
    + `<td style="text-align:right">${r.cantidad}</td>`
    + `<td style="text-align:right">${pesos(r.precio_unitario)}</td>`
    + `<td style="text-align:right">${pesos(r.precio_unitario * r.cantidad)}</td></tr>`).join('');
  return `<table cellpadding="4" style="border-collapse:collapse">`
    + `<tr><th>Número de parte</th><th>Marca</th><th>Cantidad</th><th>Precio unitario (+ IVA)</th><th>Importe</th></tr>`
    + `${filas}</table>`
    + `<p>Subtotal: ${pesos(pedido.subtotal)}<br>IVA: ${pesos(pedido.iva)}<br><b>Total: ${pesos(pedido.total)}</b></p>`;
}

function renglonesEnTexto(pedido: Pedido): string {
  return pedido.renglones.map((r) =>
    `- ${r.cantidad} x ${r.marca} ${r.numero_de_parte} a ${pesos(r.precio_unitario)} + IVA = ${pesos(r.precio_unitario * r.cantidad)}`,
  ).join('\n')
    + `\nSubtotal: ${pesos(pedido.subtotal)}\nIVA: ${pesos(pedido.iva)}\nTotal: ${pesos(pedido.total)}`;
}

// Aviso interno a DICOM: incluye costo y utilidad.
export function correoAvisoPedidoPagado(pedido: Pedido, pago: PagoMercadoPago): ContenidoCorreo {
  const direccion = direccionEnLineas(pedido.direccion_envio);
  const neto = pago.netoRecibido;
  const utilidad = pedido.utilidad === null ? 'sin calcular' : pesos(pedido.utilidad);
  const html = `<h2>Pedido pagado ${h(pedido.folio)}</h2>`
    + `<p><b>Cliente:</b> ${h(pedido.nombre)}<br><b>Correo:</b> ${h(pedido.correo)}<br>`
    + `<b>Teléfono:</b> ${h(pedido.telefono ?? 'no indicado')}</p>`
    + `<p><b>Enviar a:</b><br>${direccion.map(h).join('<br>')}</p>`
    + tablaRenglones(pedido)
    + `<p><b>Pago Mercado Pago:</b> ${h(pago.id)} (${h(pago.estado)})<br>`
    + `<b>Neto recibido:</b> ${neto === null ? 'no informado' : pesos(neto)}</p>`
    + `<p><b>Interno:</b> costo ${pesos(pedido.costo_total)} · utilidad ${utilidad}</p>`;
  const texto = `Pedido pagado ${pedido.folio}\n\n`
    + `Cliente: ${pedido.nombre}\nCorreo: ${pedido.correo}\nTeléfono: ${pedido.telefono ?? 'no indicado'}\n\n`
    + `Enviar a:\n${direccion.join('\n')}\n\n`
    + `${renglonesEnTexto(pedido)}\n\n`
    + `Pago Mercado Pago: ${pago.id} (${pago.estado})\n`
    + `Neto recibido: ${neto === null ? 'no informado' : pesos(neto)}\n\n`
    + `Interno: costo ${pesos(pedido.costo_total)} · utilidad ${utilidad}\n`;
  return { asunto: `Pedido pagado ${pedido.folio} · ${pesos(pedido.total)}`, html, texto };
}

// Confirmacion al cliente. Sin costos, sin utilidad y sin mencionar proveedores.
export function correoConfirmacionCliente(pedido: Pedido): ContenidoCorreo {
  const direccion = direccionEnLineas(pedido.direccion_envio);
  const aviso = 'A este correo te enviaremos tu factura y, si llegara a ocurrir, '
    + 'cualquier aviso de cancelación o reembolso.';
  const html = `<h2>Gracias por tu compra, ${h(pedido.nombre)}</h2>`
    + `<p>Recibimos el pago de tu pedido <b>${h(pedido.folio)}</b> en DICOM.</p>`
    + tablaRenglones(pedido)
    + `<p><b>Se enviará a:</b><br>${direccion.map(h).join('<br>')}</p>`
    + `<p>${aviso}</p><p>DICOM</p>`;
  const texto = `Gracias por tu compra, ${pedido.nombre}\n\n`
    + `Recibimos el pago de tu pedido ${pedido.folio} en DICOM.\n\n`
    + `${renglonesEnTexto(pedido)}\n\n`
    + `Se enviará a:\n${direccion.join('\n')}\n\n${aviso}\n\nDICOM\n`;
  return { asunto: `DICOM · Pedido ${pedido.folio} pagado`, html, texto };
}

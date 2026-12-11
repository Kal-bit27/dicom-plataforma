// Correos del cobro, enviados con la API HTTP de Resend (sin dependencias).
// Los textos al cliente solo hablan de DICOM y nunca muestran costos ni utilidad.
import { envioConIva } from '../nucleo/entrega.ts';
import type { ConfiguracionPagos } from './configuracion-pagos.ts';
import type { PagoMercadoPago } from './mercadopago.ts';
import type { DireccionEnvio, Pedido } from './pedidos.ts';

export interface ContenidoCorreo {
  asunto: string;
  html: string;
  texto: string;
}

export interface Correo extends ContenidoCorreo {
  para: string;               // uno o varios correos separados por comas (CORREO_PEDIDOS)
  responderA?: string;        // Reply-To
  copiaOculta?: string;       // CCO, uno o varios separados por comas
}

// "a@x.mx, b@y.com" -> ["a@x.mx", "b@y.com"]
export function listaDeCorreos(para: string): string[] {
  return para.split(',').map((c) => c.trim()).filter(Boolean);
}

export async function enviarCorreo(
  correo: Correo, config: Pick<ConfiguracionPagos, 'resendApiKey' | 'correoRemitente'>, fetchFn: typeof fetch = fetch,
): Promise<void> {
  if (!config.resendApiKey || !config.correoRemitente) {
    throw new Error('No se puede enviar el correo: faltan RESEND_API_KEY o CORREO_REMITENTE');
  }
  const r = await fetchFn('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.resendApiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: config.correoRemitente,
      to: listaDeCorreos(correo.para),
      subject: correo.asunto,
      html: correo.html,
      text: correo.texto,
      ...(correo.responderA ? { reply_to: correo.responderA } : {}),
      ...(correo.copiaOculta ? { bcc: listaDeCorreos(correo.copiaOculta) } : {}),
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

const ENVIO_POR_COTIZAR = 'Envío por cotizar: un asesor le confirma el costo';

function lineaEnvio(pedido: Pedido): string {
  if (pedido.envio_por_cotizar) return ENVIO_POR_COTIZAR;
  // El cliente ve lo que paga de envio, con el IVA ya incluido ($199.00).
  return pedido.envio > 0 ? `Envío: ${pesos(envioConIva(pedido.envio))} (IVA incluido)` : 'Envío: gratis';
}

// El envio se muestra con su IVA incluido ($199.00), asi que el renglon de IVA
// es solo el de las piezas: Subtotal + IVA + Envio = Total, al centavo. (El
// pedido guarda en `iva` tambien el IVA del envio, para la factura.)
function ivaDeLasPiezas(pedido: Pedido): number {
  return Math.round((pedido.total - pedido.subtotal - envioConIva(pedido.envio)) * 100) / 100;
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
    + `<p>Subtotal: ${pesos(pedido.subtotal)}<br>IVA: ${pesos(ivaDeLasPiezas(pedido))}<br>`
    + `${h(lineaEnvio(pedido))}<br><b>Total: ${pesos(pedido.total)}</b></p>`;
}

function renglonesEnTexto(pedido: Pedido): string {
  return pedido.renglones.map((r) =>
    `- ${r.cantidad} x ${r.marca} ${r.numero_de_parte} a ${pesos(r.precio_unitario)} + IVA = ${pesos(r.precio_unitario * r.cantidad)}`,
  ).join('\n')
    + `\nSubtotal: ${pesos(pedido.subtotal)}\nIVA: ${pesos(ivaDeLasPiezas(pedido))}\n${lineaEnvio(pedido)}\nTotal: ${pesos(pedido.total)}`;
}

function facturaEnLineas(pedido: Pedido): string[] {
  const f = pedido.factura;
  if (!f) return ['No pidió factura'];
  return [
    `RFC: ${f.rfc}`, `Razón social: ${f.razon_social}`,
    `Régimen fiscal: ${f.regimen ?? 'no indicado'}`, `Uso del CFDI: ${f.uso_cfdi ?? 'no indicado'}`,
    `C.P. fiscal: ${f.codigo_postal}`,
  ];
}

// Aviso interno a DICOM: incluye costo y utilidad.
export function correoAvisoPedidoPagado(pedido: Pedido, pago: PagoMercadoPago): ContenidoCorreo {
  const direccion = direccionEnLineas(pedido.direccion_envio);
  const factura = facturaEnLineas(pedido);
  const neto = pago.netoRecibido;
  const utilidad = pedido.utilidad === null ? 'sin calcular' : pesos(pedido.utilidad);
  const html = `<h2>Pedido pagado ${h(pedido.folio)}</h2>`
    + `<p><b>Cliente:</b> ${h(pedido.nombre)}<br><b>Correo:</b> ${h(pedido.correo)}<br>`
    + `<b>Teléfono:</b> ${h(pedido.telefono ?? 'no indicado')}</p>`
    + `<p><b>Enviar a:</b><br>${direccion.map(h).join('<br>')}</p>`
    + `<p><b>Factura:</b><br>${factura.map(h).join('<br>')}</p>`
    + tablaRenglones(pedido)
    + `<p><b>Pago Mercado Pago:</b> ${h(pago.id)} (${h(pago.estado)})<br>`
    + `<b>Neto recibido:</b> ${neto === null ? 'no informado' : pesos(neto)}</p>`
    + `<p><b>Interno:</b> costo ${pesos(pedido.costo_total)} · utilidad ${utilidad}</p>`;
  const texto = `Pedido pagado ${pedido.folio}\n\n`
    + `Cliente: ${pedido.nombre}\nCorreo: ${pedido.correo}\nTeléfono: ${pedido.telefono ?? 'no indicado'}\n\n`
    + `Enviar a:\n${direccion.join('\n')}\n\n`
    + `Factura:\n${factura.join('\n')}\n\n`
    + `${renglonesEnTexto(pedido)}\n\n`
    + `Pago Mercado Pago: ${pago.id} (${pago.estado})\n`
    + `Neto recibido: ${neto === null ? 'no informado' : pesos(neto)}\n\n`
    + `Interno: costo ${pesos(pedido.costo_total)} · utilidad ${utilidad}\n`;
  return { asunto: `Pedido pagado ${pedido.folio} · ${pesos(pedido.total)}`, html, texto };
}

// Confirmacion al cliente. Sin costos, sin utilidad y sin mencionar proveedores.
export function correoConfirmacionCliente(pedido: Pedido): ContenidoCorreo {
  const direccion = direccionEnLineas(pedido.direccion_envio);
  const aviso = 'A este correo le enviaremos su factura y, si llegara a ocurrir, '
    + 'cualquier aviso de cancelación o reembolso.';
  const html = `<h2>Gracias por su compra, ${h(pedido.nombre)}</h2>`
    + `<p>Recibimos el pago de su pedido <b>${h(pedido.folio)}</b> en DICOM.</p>`
    + tablaRenglones(pedido)
    + `<p><b>Se enviará a:</b><br>${direccion.map(h).join('<br>')}</p>`
    + `<p>${aviso}</p><p>DICOM</p>`;
  const texto = `Gracias por su compra, ${pedido.nombre}\n\n`
    + `Recibimos el pago de su pedido ${pedido.folio} en DICOM.\n\n`
    + `${renglonesEnTexto(pedido)}\n\n`
    + `Se enviará a:\n${direccion.join('\n')}\n\n${aviso}\n\nDICOM\n`;
  return { asunto: `DICOM · Pedido ${pedido.folio} pagado`, html, texto };
}

// Notificaciones (webhook) de Mercado Pago. Usa Request/Response estandar para
// poder montarse despues tal cual en una ruta de Next.js:
//   export const POST = (req: Request) => manejarWebhook(req, deps);
//
// Reglas:
// - Firma invalida o con `ts` de mas de 48 horas (o mas de 10 minutos en el
//   futuro): 401. Asi no sirve reenviar una notificacion vieja capturada.
// - Pago reembolsado, con contracargo o cancelado (y es el pago guardado en el
//   pedido): el pedido cambia de estado y se avisa una sola vez a ventas.
// - Nunca se confia en el cuerpo: el pago se vuelve a consultar en Mercado Pago.
// - Si falla la consulta a Mercado Pago (o la base de datos): 500, para que
//   Mercado Pago reintente.
// - Todo lo demas responde 200 (aunque no cambie nada), porque reintentar no
//   lo arreglaria. Los casos raros quedan en la bitacora del servidor.
import type { ConfiguracionPagos } from './configuracion-pagos.ts';
import {
  correoAvisoPedidoPagado, correoConfirmacionCliente, enviarCorreo, escaparHtml, type Correo,
} from './correo.ts';
import { consultarPago, ErrorMercadoPago, validarFirma, type PagoMercadoPago } from './mercadopago.ts';
import type { EstadoReverso, Pedido, RepositorioPedidos } from './pedidos.ts';

export interface DependenciasWebhook {
  config: ConfiguracionPagos;
  repositorio: RepositorioPedidos;
  fetchFn?: typeof fetch;
  enviar?: (correo: Correo) => Promise<void>;
  ahora?: () => number;       // ms; para las pruebas
}

const TOLERANCIA_MONTO = 0.01;
export const ANTIGUEDAD_MAXIMA_FIRMA_SEG = 48 * 60 * 60;
export const ADELANTO_MAXIMO_FIRMA_SEG = 10 * 60;

// Estado del pago en Mercado Pago -> estado del pedido.
const REVERSOS: Record<string, EstadoReverso> = {
  refunded: 'REEMBOLSADO',
  charged_back: 'CONTRACARGO',
  cancelled: 'CANCELADO',
};
const DESCRIPCION_REVERSO: Record<EstadoReverso, string> = {
  REEMBOLSADO: 'reembolsado',
  CONTRACARGO: 'con contracargo',
  CANCELADO: 'cancelado',
};

// Folios cuyos correos se estan enviando ahora en este proceso: evita que un
// reintento simultaneo los mande por segunda vez.
const enviandoAvisos = new Set<string>();

const respuesta = (status: number, mensaje: string) => Response.json({ mensaje }, { status });

export async function manejarWebhook(request: Request, deps: DependenciasWebhook): Promise<Response> {
  if (request.method !== 'POST') return respuesta(405, 'Método no permitido');
  const url = new URL(request.url);
  let cuerpo: { type?: string; topic?: string; data?: { id?: string | number } } = {};
  try {
    const texto = await request.text();
    if (texto) cuerpo = JSON.parse(texto);
  } catch { /* cuerpo vacio o no JSON: se usa solo la URL */ }

  // La firma se calcula con data.id de la URL, como indica Mercado Pago.
  const idEnUrl = url.searchParams.get('data.id');
  const firmaValida = validarFirma({
    xSignature: request.headers.get('x-signature'),
    xRequestId: request.headers.get('x-request-id'),
    dataId: idEnUrl,
    secreto: deps.config.webhookSecret,
    ahora: deps.ahora?.(),
    toleranciaSeg: ANTIGUEDAD_MAXIMA_FIRMA_SEG,
    toleranciaFuturoSeg: ADELANTO_MAXIMO_FIRMA_SEG,
  });
  if (!firmaValida) {
    console.warn('Webhook de Mercado Pago con firma inválida: se rechaza');
    return respuesta(401, 'Firma inválida');
  }

  const tipo = url.searchParams.get('type') ?? url.searchParams.get('topic') ?? cuerpo.type ?? cuerpo.topic;
  if (tipo !== 'payment') return respuesta(200, `Notificación ignorada (${tipo ?? 'sin tipo'})`);

  // El id sale solo de la URL firmada: el cuerpo no esta firmado.
  const idPago = idEnUrl;
  if (!idPago) return respuesta(400, 'Falta data.id');

  try {
    return await procesarPago(idPago, deps);
  } catch (error) {
    console.error(`Webhook: no se pudo procesar el pago ${idPago}; Mercado Pago reintentará.`, error);
    return respuesta(500, 'Error al procesar el pago');
  }
}

async function procesarPago(idPago: string, deps: DependenciasWebhook): Promise<Response> {
  const { config, repositorio } = deps;
  let pago: PagoMercadoPago;
  try {
    pago = await consultarPago(idPago, config, deps.fetchFn);
  } catch (error) {
    // El panel de Mercado Pago ("simular notificación") manda ids falsos: 400/404.
    // Reintentar no lo arreglaría, así que se responde 200.
    if (error instanceof ErrorMercadoPago && (error.estado === 400 || error.estado === 404)) {
      console.warn(`Webhook: Mercado Pago no reconoce el pago ${idPago} (HTTP ${error.estado}); se ignora.`);
      return respuesta(200, 'Pago no encontrado en Mercado Pago');
    }
    throw error;
  }

  const reverso = REVERSOS[pago.estado];
  if (reverso) return procesarReverso(pago, reverso, deps);
  if (pago.estado !== 'approved') {
    console.info(`Webhook: pago ${pago.id} en estado ${pago.estado} (${pago.detalleEstado ?? '-'}); sin cambios.`);
    return respuesta(200, `Pago ${pago.estado}: sin cambios`);
  }
  const folio = pago.referenciaExterna;
  const pedido = folio ? await repositorio.buscarPorFolio(folio) : null;
  if (!folio || !pedido) {
    console.error(`Webhook: pago aprobado ${pago.id} sin pedido conocido (referencia ${folio ?? 'vacía'}). Revisar a mano.`);
    return respuesta(200, 'Pedido no encontrado');
  }
  const montoValido = Number.isFinite(pago.monto) && Math.abs(pago.monto - pedido.total) <= TOLERANCIA_MONTO + 1e-9;
  if (pago.moneda !== 'MXN' || !montoValido) {
    console.error(`Webhook: el pago ${pago.id} (${pago.monto} ${pago.moneda}) no coincide con el total `
      + `del pedido ${folio} (${pedido.total} MXN). No se marca como pagado. Revisar a mano.`);
    return respuesta(200, 'El monto no coincide con el pedido');
  }
  if (pedido.estado !== 'PENDIENTE_DE_PAGO') {
    if (pedido.estado === 'CANCELADO') {
      console.error(`Webhook: pago aprobado ${pago.id} para el pedido CANCELADO ${folio}. Revisar reembolso.`);
    }
    if (pedido.pago_id !== pago.id) {
      await alertarPagoDuplicado(pedido, pago, deps);
    } else if (pedido.estado === 'PAGADO' && !pedido.aviso_enviado && !enviandoAvisos.has(folio)) {
      // Reintento de Mercado Pago: la vez anterior los correos no salieron.
      await enviarAvisos(pedido, pago, deps);
    }
    return respuesta(200, `Pedido ${folio} ya en estado ${pedido.estado}`);
  }

  const pagadoEn = pago.fechaAprobado ? new Date(pago.fechaAprobado) : new Date();
  const cambio = await repositorio.marcarPagado(folio, {
    pagoId: pago.id,
    pagadoEn: Number.isNaN(pagadoEn.getTime()) ? new Date() : pagadoEn,
    pagoEstado: pago.estado,
    pagoNeto: pago.netoRecibido,
  });
  // Otra notificacion lo marco primero: ella manda los correos.
  if (!cambio) {
    const actual = await repositorio.buscarPorFolio(folio);
    if (actual && actual.pago_id !== pago.id) await alertarPagoDuplicado(actual, pago, deps);
    return respuesta(200, `Pedido ${folio} ya estaba pagado`);
  }

  await enviarAvisos({ ...pedido, estado: 'PAGADO', pago_id: pago.id }, pago, deps);
  return respuesta(200, `Pedido ${folio} pagado`);
}

// Reembolso, contracargo o cancelacion. Solo cuenta si es el pago guardado en
// el pedido; marcarReverso cambia el estado una sola vez, asi que las
// notificaciones repetidas no mandan otra alerta.
async function procesarReverso(
  pago: PagoMercadoPago, estado: EstadoReverso, deps: DependenciasWebhook,
): Promise<Response> {
  const folio = pago.referenciaExterna;
  const pedido = folio ? await deps.repositorio.buscarPorFolio(folio) : null;
  if (!folio || !pedido || pedido.pago_id !== pago.id) {
    console.warn(`Webhook: pago ${pago.id} ${pago.estado} sin pedido con ese pago (referencia ${folio ?? 'vacía'}); sin cambios.`);
    return respuesta(200, `Pago ${pago.estado}: sin cambios`);
  }
  const cambio = await deps.repositorio.marcarReverso(folio, pago.id, estado, pago.estado);
  if (!cambio) return respuesta(200, `Pedido ${folio} ya en estado ${estado}`);

  const resumen = `Pedido ${folio}: pago ${DESCRIPCION_REVERSO[estado]} en Mercado Pago`;
  const detalle = `El pedido pasó de ${pedido.estado} a ${estado}. Pago: ${pago.id} (${pago.estado}, `
    + `${pago.detalleEstado ?? 'sin detalle'}). Monto: $${pago.monto.toFixed(2)} ${pago.moneda}. `
    + `Cliente: ${pedido.nombre} <${pedido.correo}>. Revisar si el pedido ya se envió.`;
  console.error(`Webhook: ${resumen}. ${detalle}`);
  if (deps.config.correoPedidos) {
    const enviar = deps.enviar ?? ((c: Correo) => enviarCorreo(c, deps.config, deps.fetchFn));
    try {
      await enviar({
        para: deps.config.correoPedidos, asunto: resumen, texto: `${resumen}\n\n${detalle}`,
        html: `<p><strong>${escaparHtml(resumen)}</strong></p><p>${escaparHtml(detalle)}</p>`,
      });
    } catch (error) {
      console.error(`No se pudo enviar la alerta de pago revertido del pedido ${folio}:`, error);
    }
  }
  return respuesta(200, `Pedido ${folio} ${estado}`);
}

// Un correo que falla no debe regresar error: el pedido ya quedo pagado y un
// reintento de Mercado Pago no volveria a mandar los correos.
// Si salen todos, se anota `aviso_enviado`; si no, un reintento los manda otra vez.
async function enviarAvisos(
  pedido: Pedido, pago: PagoMercadoPago, deps: DependenciasWebhook,
): Promise<void> {
  enviandoAvisos.add(pedido.folio);
  try {
    if (await enviarCorreosDeAviso(pedido, pago, deps)) {
      await deps.repositorio.marcarAvisoEnviado(pedido.folio, new Date());
    }
  } finally {
    enviandoAvisos.delete(pedido.folio);
  }
}

// Doble cobro: el pedido ya tenia otro pago (o estaba cancelado) y entro uno aprobado mas.
async function alertarPagoDuplicado(
  pedido: Pedido, pago: PagoMercadoPago, deps: DependenciasWebhook,
): Promise<void> {
  const resumen = `Pago duplicado en pedido ${pedido.folio}: revisar reembolso`;
  const detalle = `Pago ya registrado: ${pedido.pago_id ?? 'ninguno'}. Pago nuevo: ${pago.id}. `
    + `Monto: $${pago.monto.toFixed(2)} ${pago.moneda}.`;
  console.error(`Webhook: ${resumen}. ${detalle}`);
  if (!deps.config.correoPedidos) return;
  const enviar = deps.enviar ?? ((c: Correo) => enviarCorreo(c, deps.config, deps.fetchFn));
  try {
    await enviar({
      para: deps.config.correoPedidos, asunto: resumen, texto: `${resumen}\n\n${detalle}`,
      html: `<p><strong>${escaparHtml(resumen)}</strong></p><p>${escaparHtml(detalle)}</p>`,
    });
  } catch (error) {
    console.error(`No se pudo enviar la alerta de pago duplicado del pedido ${pedido.folio}:`, error);
  }
}

// Devuelve true si no fallo ningun correo.
async function enviarCorreosDeAviso(
  pedido: Pedido, pago: PagoMercadoPago, deps: DependenciasWebhook,
): Promise<boolean> {
  const enviar = deps.enviar ?? ((c: Correo) => enviarCorreo(c, deps.config, deps.fetchFn));
  let todosEnviados = true;
  const correos: Correo[] = [];
  if (deps.config.correoPedidos) {
    correos.push({ para: deps.config.correoPedidos, ...correoAvisoPedidoPagado(pedido, pago) });
  } else {
    console.warn(`CORREO_PEDIDOS vacío: no se envió el aviso interno del pedido ${pedido.folio}`);
  }
  correos.push({ para: pedido.correo, ...correoConfirmacionCliente(pedido) });
  for (const c of correos) {
    try {
      await enviar(c);
    } catch (error) {
      todosEnviados = false;
      console.error(`No se pudo enviar el correo "${c.asunto}" del pedido ${pedido.folio}:`, error);
    }
  }
  return todosEnviados;
}

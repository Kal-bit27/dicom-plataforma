// Notificaciones (webhook) de Mercado Pago. Usa Request/Response estandar para
// poder montarse despues tal cual en una ruta de Next.js:
//   export const POST = (req: Request) => manejarWebhook(req, deps);
//
// Reglas:
// - Firma invalida: 401.
// - Nunca se confia en el cuerpo: el pago se vuelve a consultar en Mercado Pago.
// - Si falla la consulta a Mercado Pago (o la base de datos): 500, para que
//   Mercado Pago reintente.
// - Todo lo demas responde 200 (aunque no cambie nada), porque reintentar no
//   lo arreglaria. Los casos raros quedan en la bitacora del servidor.
import type { ConfiguracionPagos } from './configuracion-pagos.ts';
import {
  correoAvisoPedidoPagado, correoConfirmacionCliente, enviarCorreo, type Correo,
} from './correo.ts';
import { consultarPago, validarFirma, type PagoMercadoPago } from './mercadopago.ts';
import type { Pedido, RepositorioPedidos } from './pedidos.ts';

export interface DependenciasWebhook {
  config: ConfiguracionPagos;
  repositorio: RepositorioPedidos;
  fetchFn?: typeof fetch;
  enviar?: (correo: Correo) => Promise<void>;
}

const TOLERANCIA_MONTO = 0.01;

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
  });
  if (!firmaValida) {
    console.warn('Webhook de Mercado Pago con firma inválida: se rechaza');
    return respuesta(401, 'Firma inválida');
  }

  const tipo = url.searchParams.get('type') ?? url.searchParams.get('topic') ?? cuerpo.type ?? cuerpo.topic;
  if (tipo !== 'payment') return respuesta(200, `Notificación ignorada (${tipo ?? 'sin tipo'})`);

  const idPago = idEnUrl ?? (cuerpo.data?.id !== undefined ? String(cuerpo.data.id) : null);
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
  const pago = await consultarPago(idPago, config, deps.fetchFn);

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
  if (pago.moneda !== 'MXN' || Math.abs(pago.monto - pedido.total) > TOLERANCIA_MONTO + 1e-9) {
    console.error(`Webhook: el pago ${pago.id} (${pago.monto} ${pago.moneda}) no coincide con el total `
      + `del pedido ${folio} (${pedido.total} MXN). No se marca como pagado. Revisar a mano.`);
    return respuesta(200, 'El monto no coincide con el pedido');
  }
  if (pedido.estado !== 'PENDIENTE_DE_PAGO') {
    if (pedido.estado === 'CANCELADO') {
      console.error(`Webhook: pago aprobado ${pago.id} para el pedido CANCELADO ${folio}. Revisar reembolso.`);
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
  if (!cambio) return respuesta(200, `Pedido ${folio} ya estaba pagado`);

  await enviarAvisos({ ...pedido, estado: 'PAGADO', pago_id: pago.id }, pago, deps);
  return respuesta(200, `Pedido ${folio} pagado`);
}

// Un correo que falla no debe regresar error: el pedido ya quedo pagado y un
// reintento de Mercado Pago no volveria a mandar los correos.
async function enviarAvisos(
  pedido: Pedido, pago: PagoMercadoPago, deps: DependenciasWebhook,
): Promise<void> {
  const enviar = deps.enviar ?? ((c: Correo) => enviarCorreo(c, deps.config, deps.fetchFn));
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
      console.error(`No se pudo enviar el correo "${c.asunto}" del pedido ${pedido.folio}:`, error);
    }
  }
}

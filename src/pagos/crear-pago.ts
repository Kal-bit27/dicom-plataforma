// POST /api/pagos/crear con {"folio": "..."}: crea la preferencia de Mercado
// Pago y devuelve {"urlPago": "..."}. Los montos salen siempre del pedido
// guardado, nunca de lo que mande el navegador.
import { conCors } from '../pedidos/cors.ts';
import { ipDelCliente, LIMITE_CREAR_PAGO, LimitadorPorIp, revisarLimite } from '../pedidos/limitador.ts';
import { leerCuerpo, rechazarSolicitudAjena } from '../pedidos/solicitud.ts';
import type { ConfiguracionPagos } from './configuracion-pagos.ts';
import { crearPreferencia } from './mercadopago.ts';
import type { RepositorioPedidos } from './pedidos.ts';

export interface DependenciasCrearPago {
  config: ConfiguracionPagos;
  repositorio: RepositorioPedidos;
  fetchFn?: typeof fetch;
  ahora?: () => Date;
  limitador?: LimitadorPorIp;
  ipSocket?: string | null;    // IP del socket, la pasa el adaptador
}

// {"folio": "D-XXXXXXXX"} cabe de sobra.
export const LIMITE_CUERPO_PAGO_BYTES = 1024;
// Pasado este tiempo el pedido ya no se cobra: precios y existencias pudieron cambiar.
export const VIGENCIA_PEDIDO_MS = 48 * 60 * 60 * 1000;

// Compartido por todas las solicitudes de este proceso (ver limitador.ts).
const limitadorPagos = new LimitadorPorIp(LIMITE_CREAR_PAGO);

const error = (status: number, mensaje: string) => Response.json({ error: mensaje }, { status });

// La pagina puede vivir en otro dominio: CORS solo para el origen de URL_SITIO.
export function manejarCrearPago(request: Request, deps: DependenciasCrearPago): Promise<Response> {
  return conCors(request, deps.config.urlSitio, () => crearPago(request, deps));
}

async function crearPago(request: Request, deps: DependenciasCrearPago): Promise<Response> {
  if (request.method !== 'POST') return error(405, 'Método no permitido');
  const ajena = rechazarSolicitudAjena(request, deps.config.urlSitio);
  if (ajena) return ajena;
  const limite = revisarLimite(deps.limitador ?? limitadorPagos, ipDelCliente(request, deps.ipSocket));
  if (limite) return limite;
  const texto = await leerCuerpo(request, LIMITE_CUERPO_PAGO_BYTES);
  if (texto === null) return error(413, 'La solicitud es demasiado grande');
  let folio: unknown;
  try {
    folio = (JSON.parse(texto) as { folio?: unknown })?.folio;
  } catch {
    return error(400, 'El cuerpo debe ser JSON: {"folio": "..."}');
  }
  if (typeof folio !== 'string' || !folio.trim()) return error(400, 'Falta el folio del pedido');

  const pedido = await deps.repositorio.buscarPorFolio(folio.trim());
  if (!pedido) return error(404, 'No existe el pedido');
  if (pedido.estado !== 'PENDIENTE_DE_PAGO') {
    return error(409, `El pedido ${pedido.folio} no está pendiente de pago (${pedido.estado})`);
  }
  const creado = pedido.creado ? new Date(pedido.creado).getTime() : NaN;
  const ahora = (deps.ahora ?? (() => new Date()))().getTime();
  if (!(ahora - creado <= VIGENCIA_PEDIDO_MS)) {
    return error(410, `El pedido ${pedido.folio} venció: se paga dentro de las 48 horas siguientes a hacerlo. `
      + 'Haz un pedido nuevo para confirmar precios y existencias.');
  }
  try {
    const { urlPago } = await crearPreferencia(pedido, deps.config, deps.fetchFn);
    return Response.json({ urlPago });
  } catch (e) {
    console.error(`No se pudo crear el pago del pedido ${pedido.folio}:`, e);
    return error(502, 'No se pudo iniciar el pago con Mercado Pago. Intenta de nuevo en unos minutos.');
  }
}

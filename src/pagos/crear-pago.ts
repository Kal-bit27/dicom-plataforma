// POST /api/pagos/crear con {"folio": "..."}: crea la preferencia de Mercado
// Pago y devuelve {"urlPago": "..."}. Los montos salen siempre del pedido
// guardado, nunca de lo que mande el navegador.
import { conCors } from '../pedidos/cors.ts';
import type { ConfiguracionPagos } from './configuracion-pagos.ts';
import { crearPreferencia } from './mercadopago.ts';
import type { RepositorioPedidos } from './pedidos.ts';

export interface DependenciasCrearPago {
  config: ConfiguracionPagos;
  repositorio: RepositorioPedidos;
  fetchFn?: typeof fetch;
}

const error = (status: number, mensaje: string) => Response.json({ error: mensaje }, { status });

// La pagina puede vivir en otro dominio: CORS solo para el origen de URL_SITIO.
export function manejarCrearPago(request: Request, deps: DependenciasCrearPago): Promise<Response> {
  return conCors(request, deps.config.urlSitio, () => crearPago(request, deps));
}

async function crearPago(request: Request, deps: DependenciasCrearPago): Promise<Response> {
  if (request.method !== 'POST') return error(405, 'Método no permitido');
  let folio: unknown;
  try {
    folio = ((await request.json()) as { folio?: unknown })?.folio;
  } catch {
    return error(400, 'El cuerpo debe ser JSON: {"folio": "..."}');
  }
  if (typeof folio !== 'string' || !folio.trim()) return error(400, 'Falta el folio del pedido');

  const pedido = await deps.repositorio.buscarPorFolio(folio.trim());
  if (!pedido) return error(404, 'No existe el pedido');
  if (pedido.estado !== 'PENDIENTE_DE_PAGO') {
    return error(409, `El pedido ${pedido.folio} no está pendiente de pago (${pedido.estado})`);
  }
  try {
    const { urlPago } = await crearPreferencia(pedido, deps.config, deps.fetchFn);
    return Response.json({ urlPago });
  } catch (e) {
    console.error(`No se pudo crear el pago del pedido ${pedido.folio}:`, e);
    return error(502, 'No se pudo iniciar el pago con Mercado Pago. Intenta de nuevo en unos minutos.');
  }
}

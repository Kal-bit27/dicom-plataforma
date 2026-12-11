// CORS para las rutas que llama la pagina (/api/pedidos, /api/pagos/crear y /api/cotizaciones).
// La pagina puede vivir en otro dominio que la API: solo se permite el origen
// de URL_SITIO, nunca "*". Responde la consulta previa (OPTIONS) del navegador.

export const METODOS_PERMITIDOS = 'POST, OPTIONS';

export function origenDe(urlSitio: string): string | null {
  try { return new URL(urlSitio).origin; } catch { return null; }
}

export async function conCors(
  request: Request, urlSitio: string, manejar: () => Promise<Response>,
): Promise<Response> {
  const origen = request.headers.get('origin');
  const permitido = origen !== null && origen === origenDe(urlSitio);
  const encabezados = new Headers({ Vary: 'Origin' });
  if (permitido) encabezados.set('Access-Control-Allow-Origin', origen);

  if (request.method === 'OPTIONS') {
    if (permitido) {
      encabezados.set('Access-Control-Allow-Methods', METODOS_PERMITIDOS);
      encabezados.set('Access-Control-Allow-Headers', 'Content-Type');
      encabezados.set('Access-Control-Max-Age', '600');
    }
    return new Response(null, { status: 204, headers: encabezados });
  }

  const r = await manejar();
  const respuesta = new Response(r.body, r);
  for (const [k, v] of encabezados) respuesta.headers.set(k, v);
  return respuesta;
}

// Revisiones comunes de las rutas que llama la pagina (/api/pedidos,
// /api/pagos/crear y /api/cotizaciones) antes de tocar el cuerpo.
import { origenDe } from './cors.ts';

const error = (status: number, mensaje: string) => Response.json({ error: mensaje }, { status });

// Un formulario de otro sitio puede mandar POST sin consulta previa de CORS si
// usa text/plain o form-urlencoded: por eso se exige application/json (que
// obliga al navegador a preguntar antes) y, si el navegador dice de que origen
// viene, debe ser el de URL_SITIO. Sin Origin (servidor a servidor, curl) se permite.
export function rechazarSolicitudAjena(request: Request, urlSitio: string): Response | null {
  const origen = request.headers.get('origin');
  if (origen !== null && origen !== origenDe(urlSitio)) return error(403, 'Origen no permitido');
  const tipo = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (tipo !== 'application/json') return error(415, 'El cuerpo debe ir como application/json');
  return null;
}

// Lee el cuerpo sin pasar del limite; null si lo excede.
export async function leerCuerpo(request: Request, limite: number): Promise<string | null> {
  const declarado = Number(request.headers.get('content-length'));
  if (Number.isFinite(declarado) && declarado > limite) return null;
  if (!request.body) return '';
  const partes: Uint8Array[] = [];
  let total = 0;
  const lector = request.body.getReader();
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > limite) {
      await lector.cancel();
      return null;
    }
    partes.push(value);
  }
  return Buffer.concat(partes).toString('utf8');
}

// Lectura del cuerpo para el servidor de prueba (node:http), con tope: no
// guarda en memoria mas de `limite` bytes aunque el cliente mande mas.
import type { IncomingHttpHeaders } from 'node:http';
import type { Readable } from 'node:stream';

// Cuerpos aceptados por el adaptador: el mayor de las rutas (pedido de 100 KB).
// Cada ruta aplica despues su propio tope, mas chico.
export const LIMITE_CUERPO_ADAPTADOR_BYTES = 100 * 1024;

// El cuerpo completo, o null si declara o trae mas de `limite` bytes. Al pasarse
// deja de leer (pausa el flujo): quien llama responde 413 y cierra la conexion.
export function leerCuerpoNode(
  req: Readable & { headers: IncomingHttpHeaders }, limite: number,
): Promise<Buffer | null> {
  const declarado = Number(req.headers['content-length']);
  if (Number.isFinite(declarado) && declarado > limite) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    let total = 0;
    const soltar = () => {
      req.off('data', alLeer);
      req.off('end', alTerminar);
      req.off('error', alFallar);
    };
    const alLeer = (parte: Buffer) => {
      total += parte.length;
      if (total > limite) {
        soltar();
        req.pause();
        resolve(null);
        return;
      }
      partes.push(parte);
    };
    const alTerminar = () => { soltar(); resolve(Buffer.concat(partes)); };
    const alFallar = (e: Error) => { soltar(); reject(e); };
    req.on('data', alLeer);
    req.on('end', alTerminar);
    req.on('error', alFallar);
  });
}

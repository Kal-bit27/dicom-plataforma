// Medidas y peso tomados de medias.schaeffler.es para piezas FAG/INA cuyo numero
// de parte no las da (pedido de la duena del 2026-12-11). La tabla
// datos/medidas-schaeffler.json la arma datos/unir-medidas.py; 0 = dato desconocido.
// La usan el exportador y el catalogo del servidor (mismo peso en ambos).
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { claveDeBusqueda } from '../nucleo/importar-dibsa.ts';

export interface MedidasTabla { d: number; D: number; B: number; kg: number }

const MARCAS = new Set(['FAG', 'INA', 'SCHAEFFLER']);
let tabla: Record<string, number[]> | undefined;

function cargar(): Record<string, number[]> {
  if (tabla) return tabla;
  const ruta = fileURLToPath(new URL('../../datos/medidas-schaeffler.json', import.meta.url));
  try {
    tabla = existsSync(ruta) ? JSON.parse(readFileSync(ruta, 'utf8')) as Record<string, number[]> : {};
  } catch { tabla = {}; }
  return tabla!;
}

const positivo = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0);

export function medidasDeTabla(marca: string, numeroDeParte: string): MedidasTabla | null {
  if (!MARCAS.has(marca)) return null;
  const clave = claveDeBusqueda(numeroDeParte);
  const t = cargar();
  if (!Object.hasOwn(t, clave)) return null;
  const r = t[clave];
  if (!Array.isArray(r)) return null;
  return { d: positivo(r[0]), D: positivo(r[1]), B: positivo(r[2]), kg: positivo(r[3]) };
}

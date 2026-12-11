// Codigos repetidos de FAG (regla de la duena del 2026-12-11): "6205-2RSR-L038
// es lo mismo que 6205-2RS-C07 en FAG, entonces no dupliques: suma la
// existencia de los dos en un solo codigo; igual con todos los demas; XL y
// esas cosas tampoco importan, es lo mismo".
//
// Codigo unificado: el numero de parte sin estas marcas (tambien en INA, que
// usa las mismas):
// - Grasa o empaque L038, L278, L285... (y el L0038 de un renglon con error):
//   solo en designaciones que empiezan con cifra, despues de una letra (el
//   sello, la jaula) y antes del juego interno C2-C5, de otras letras o del
//   final. No toca UCFL209, SL182217 ni KL44649.
// - Grasa C07 / CO7 (con O de error) / C7: solo en designaciones que empiezan
//   con cifra, despues de una letra (el sello) y antes del juego interno o del
//   final: 62052RSRCO7C3, 62052ZC07. No toca HC7018..., T7FC070.
// - X-life: XL o -XL despues de una cifra o letra, donde este (22214E1XL,
//   7207BXLMPUA, 3206BDXL2ZTVH, 32009X-XL, 32009XXL, NK19/20XL, GE25XLKRRB).
//   En FAG e INA no hay otro "XL" en los numeros de parte del archivo.
// El juego interno (C3, C4) y el sello (2RSR, 2RS, 2Z, C2HRS) no se quitan:
// 62052RSR y 62052RSRC3 son piezas distintas, igual que 62052RSR y 62052Z.
//
// Los renglones con el mismo codigo unificado (misma marca, publicables) son
// una sola pieza: existencia sumada por sucursal; precio del renglon con mas
// existencia (empate: el mas caro; si hay renglones con precio, solo entre
// ellos); se publica con el codigo unificado y los demas nombres quedan como
// otros nombres (se encuentran al buscar y el servidor los acepta en un
// pedido). Un codigo sin repetido no cambia de nombre.

import { SUCURSALES, SUCURSAL_LOCAL } from '../nucleo/configuracion.ts';
import { claveDeBusqueda, type ProductoDibsa } from '../nucleo/importar-dibsa.ts';

export const MARCAS_CON_EQUIVALENTES = new Set(['FAG', 'INA']);
const RE_XL = /(?<=[0-9A-Z])-?XL/g;
const RE_GRASA_L = /(?<=[A-Z])L0?\d{3}(?=C\d|[A-Z]|$)/g;
const RE_GRASA_C7 = /(?<=[A-Z])(?:C0?7|CO7)(?=C\d|$)/g;

export function codigoUnificado(numeroDeParte: string): string {
  let c = numeroDeParte.trim().toUpperCase().replace(RE_XL, '');
  if (/^\d/.test(c)) c = c.replace(RE_GRASA_L, '').replace(RE_GRASA_C7, '');
  return c;
}

export interface GrupoUnido { codigo: string; marca: string; renglones: ProductoDibsa[]; pieza: ProductoDibsa }

// Une los renglones equivalentes. No modifica la entrada; la pieza unida queda
// en el lugar del primer renglon del grupo. `grupos` sirve para revisar.
export function unirEquivalentes(productos: ProductoDibsa[]): { productos: ProductoDibsa[]; grupos: GrupoUnido[] } {
  const llaveDe = (p: ProductoDibsa) => (p.publicar === true && MARCAS_CON_EQUIVALENTES.has(p.marca)
    ? `${p.marca}|${codigoUnificado(p.numeroDeParte)}` : null);
  const porLlave = new Map<string, ProductoDibsa[]>();
  for (const p of productos) {
    const k = llaveDe(p);
    if (k) porLlave.set(k, [...(porLlave.get(k) ?? []), p]);
  }
  const grupos: GrupoUnido[] = [];
  const hechas = new Set<string>();
  const salida: ProductoDibsa[] = [];
  for (const p of productos) {
    const k = llaveDe(p);
    const renglones = k ? porLlave.get(k)! : [];
    if (renglones.length < 2) { salida.push(p); continue; }
    if (hechas.has(k!)) continue;
    hechas.add(k!);
    const pieza = unir(codigoUnificado(p.numeroDeParte), renglones);
    grupos.push({ codigo: pieza.numeroDeParte, marca: p.marca, renglones, pieza });
    salida.push(pieza);
  }
  return { productos: salida, grupos };
}

function unir(codigo: string, renglones: ProductoDibsa[]): ProductoDibsa {
  const conPrecio = renglones.filter((r) => r.precioDibsa > 0);
  const precio = [...(conPrecio.length ? conPrecio : renglones)]
    .sort((a, b) => b.existenciaTotal - a.existenciaTotal || b.precioDibsa - a.precioDibsa)[0];
  // Datos de la ficha: los del renglon con el codigo unificado, si lo hay.
  const base = renglones.find((r) => r.numeroDeParte.trim().toUpperCase() === codigo) ?? precio;
  const existencias: Record<string, number> = {};
  for (const s of SUCURSALES) existencias[s] = renglones.reduce((a, r) => a + (r.existencias[s] ?? 0), 0);
  const otrosNombres: string[] = [];
  for (const n of renglones.flatMap((r) => [r.numeroDeParte, ...r.otrosNombres])) {
    if (claveDeBusqueda(n) !== claveDeBusqueda(codigo) && !otrosNombres.includes(n)) otrosNombres.push(n);
  }
  return {
    ...base,
    numeroDeParte: codigo,
    clave: claveDeBusqueda(codigo),
    precioDibsa: precio.precioDibsa,
    existencias,
    existenciaLocal: existencias[SUCURSAL_LOCAL],
    existenciaTotal: SUCURSALES.reduce((a, s) => a + existencias[s], 0),
    renglonesUnidos: renglones.reduce((a, r) => a + r.renglonesUnidos, 0),
    otrosNombres,
  };
}

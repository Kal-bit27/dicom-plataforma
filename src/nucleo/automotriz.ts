// Refacciones automotrices: sin descuento de DIBSA (factor FACTOR_AUTOMOTRIZ),
// con su propia utilidad (UTILIDAD_AUTOMOTRIZ) y con un nombre de tipo propio.
//
// Es automotriz:
// - toda pieza de LUK o RUVILLE;
// - de FAG o INA, la pieza cuyo numero de parte es solo cifras, 6 o mas. En el
//   archivo real son kits de distribucion INA 530..., tensores 531/532...,
//   poleas 535..., FAG 713... (mazas y soportes de cardan), FAG 10xxxx y
//   56x/57x/80x (mazas de rueda). Los de 4 y 5 cifras (51105, 30205, 22214)
//   son rodamientos industriales; 618/500 lleva diagonal: tampoco.

import {
  FACTOR_AUTOMOTRIZ, MARCAS_AUTOMOTRICES, MARCAS_CON_LINEA_AUTOMOTRIZ, UTILIDAD_AUTOMOTRIZ, UTILIDAD_POR_DEFECTO,
} from './configuracion.ts';
import { factorDeMarca, normalizarMarca } from './precios.ts';

export interface PiezaConMarca { marca: string; numeroDeParte: string }

const RE_NUMERO_AUTOMOTRIZ = /^\d{6,}$/;

export function esAutomotriz(p: PiezaConMarca): boolean {
  const marca = normalizarMarca(p.marca);
  if (MARCAS_AUTOMOTRICES.has(marca)) return true;
  return MARCAS_CON_LINEA_AUTOMOTRIZ.has(marca) && RE_NUMERO_AUTOMOTRIZ.test(p.numeroDeParte.trim());
}

// Factor para el costo: el automotriz o el de la marca.
export function factorDeProducto(p: PiezaConMarca): number {
  return esAutomotriz(p) ? FACTOR_AUTOMOTRIZ : factorDeMarca(p.marca);
}

// Utilidad sobre el costo: la automotriz o la general.
export function utilidadDeProducto(p: PiezaConMarca): number {
  return esAutomotriz(p) ? UTILIDAD_AUTOMOTRIZ : UTILIDAD_POR_DEFECTO;
}

export const TIPO_KIT_DISTRIBUCION = 'Kit de distribución';
export const TIPO_KIT_EMBRAGUE = 'Kit de embrague';
export const TIPO_REFACCION_AUTOMOTRIZ = 'Refacción automotriz';
// LuK RepSet (DIBSA lo escribe REPSET, REPSETLUK y una vez RESPET).
const RE_REPSET = /REPSET|RESPET/;

// Nombre de tipo de una pieza automotriz (null si no es automotriz).
export function tipoAutomotriz(p: PiezaConMarca & { descripcion: string }): string | null {
  if (!esAutomotriz(p)) return null;
  const marca = normalizarMarca(p.marca);
  if (marca === 'INA' && p.numeroDeParte.trim().startsWith('530')) return TIPO_KIT_DISTRIBUCION;
  if (marca === 'LUK' && RE_REPSET.test(p.descripcion.toUpperCase())) return TIPO_KIT_EMBRAGUE;
  return TIPO_REFACCION_AUTOMOTRIZ;
}

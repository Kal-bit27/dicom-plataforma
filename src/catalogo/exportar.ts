// Convierte los productos importados de DIBSA en el catalogo compacto que
// consume la pagina (formato v2). Funcion pura: no lee ni escribe archivos.
//
// Solo sale el precio de venta (sin IVA). Nunca costos, factores, utilidad ni
// el precio de DIBSA.

import type { ProductoDibsa } from '../nucleo/importar-dibsa.ts';
import { calcularPrecio } from '../nucleo/precios.ts';
import {
  DATO_CAJA_TERMOPLASTICA, DATO_INSERTO_INOXIDABLE, DENSIDAD_ACERO_KG_MM3, GRUPOS, GRUPOS_SOLO_COTIZAR,
  GRUPO_POR_CATEGORIA, GRUPO_POR_MARCA, GRUPO_POR_TIPO, MARCAS_SOLO_COTIZAR, NOMBRE_POR_GRUPO,
  NOMBRE_RODAMIENTO_SIN_TIPO, RELLENO_POR_GRUPO, REGLAS_POR_TEXTO, RE_BUJE_QD_TAPER,
  RE_CHUMACERA_TERMOPLASTICA, RE_REDUCTOR, TOP_PEDIDOS, type Grupo,
} from './reglas-catalogo.ts';

export interface Medidas { d: number; D: number; B: number }

export interface OpcionesExportar {
  fecha: Date;
  // Medidas ISO por numero de parte; solo se consulta para grupos de rodamiento.
  medidas?: (numeroDeParte: string) => Medidas | null;
}

// [parte, m, t, precio, cdmx, total, d, D, B, kg, [datos], cot, [otrosNombres]]
// Los valores vacios del final (0, []) se recortan.
export type RenglonCatalogo = (string | number | number[] | string[])[];

export interface CatalogoV2 {
  v: 2;
  fecha: string;
  marcas: string[];
  tipos: [Grupo, string][];
  datos: string[];
  top: number[];
  cat: RenglonCatalogo[];
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

// "8 de diciembre de 2026, 11:42 a.m." en hora del centro de Mexico. Se arma a
// mano para no depender de como cada version de ICU escribe "a. m.".
export function fechaParaMostrar(fecha: Date): string {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Mexico_City', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  }).formatToParts(fecha);
  const v = (t: string) => Number(partes.find((p) => p.type === t)!.value);
  const hora = v('hour');
  const h12 = hora % 12 === 0 ? 12 : hora % 12;
  const minuto = String(v('minute')).padStart(2, '0');
  return `${v('day')} de ${MESES[v('month') - 1]} de ${v('year')}, ${h12}:${minuto} ${hora < 12 ? 'a.m.' : 'p.m.'}`;
}

export interface Clasificacion { grupo: Grupo; nombre: string }

export function clasificar(p: ProductoDibsa): Clasificacion {
  if (p.tipo) {
    const grupo = GRUPO_POR_TIPO[p.tipo];
    if (grupo) return { grupo, nombre: p.tipo };
  }
  const porMarca = GRUPO_POR_MARCA[p.marca];
  if (porMarca) return { grupo: porMarca, nombre: p.tipo ?? NOMBRE_POR_GRUPO[porMarca] };
  const parte = p.numeroDeParte.toUpperCase();
  const texto = `${p.descripcion.toUpperCase()} ${parte}`;
  for (const r of REGLAS_POR_TEXTO) {
    if (r.marcas && !r.marcas.includes(p.marca)) continue;
    if (r.re.test(r.soloNumeroDeParte ? parte : texto)) {
      return { grupo: r.grupo, nombre: p.tipo ?? r.nombre ?? NOMBRE_POR_GRUPO[r.grupo] };
    }
  }
  const grupo = GRUPO_POR_CATEGORIA[p.categoria] ?? 'otros';
  const nombre = p.tipo ?? (p.categoria === 'RODAMIENTO' ? NOMBRE_RODAMIENTO_SIN_TIPO : NOMBRE_POR_GRUPO[grupo]);
  return { grupo, nombre };
}

export function soloCotizar(p: ProductoDibsa, grupo: Grupo): boolean {
  if (p.soloConsulta || MARCAS_SOLO_COTIZAR.has(p.marca) || GRUPOS_SOLO_COTIZAR.has(grupo)) return true;
  const texto = `${p.descripcion} ${p.numeroDeParte}`.toUpperCase();
  if (RE_REDUCTOR.test(texto)) return true;
  return grupo === 'buje' && RE_BUJE_QD_TAPER.test(texto);
}

const redondear = (n: number, decimales: number) => Number(n.toFixed(decimales));
const medidaValida = (m: Medidas | null | undefined): m is Medidas =>
  !!m && [m.d, m.D, m.B].every((x) => Number.isFinite(x) && x > 0) && m.D > m.d;

export function medidasDe(p: ProductoDibsa, grupo: Grupo, opciones: Pick<OpcionesExportar, 'medidas'>): Medidas {
  const propias = { d: p.medidas?.agujeroMm ?? 0, D: p.medidas?.exteriorMm ?? 0, B: p.medidas?.anchoMm ?? 0 };
  if (propias.d && propias.D && propias.B) return propias;
  if (grupo in RELLENO_POR_GRUPO && opciones.medidas) {
    const iso = opciones.medidas(p.codigoParaMedidas ?? p.numeroDeParte);
    if (medidaValida(iso)) return iso;
  }
  return propias;
}

// Peso aproximado de un rodamiento de acero: anillo macizo x factor de relleno.
export function pesoAproximadoKg(m: Medidas, grupo: Grupo): number {
  const relleno = RELLENO_POR_GRUPO[grupo];
  if (!relleno || !medidaValida(m)) return 0;
  const kg = DENSIDAD_ACERO_KG_MM3 * Math.PI / 4 * (m.D ** 2 - m.d ** 2) * m.B * relleno;
  // Nunca 0 para una pieza con medidas: 0 significa "no se conoce".
  return kg < 0.1 ? Math.max(0.001, redondear(kg, 3)) : redondear(kg, 2);
}

function datosDeFicha(p: ProductoDibsa, grupo: Grupo): string[] {
  const datos = [...p.datos];
  const termoplastica = datos.includes(DATO_CAJA_TERMOPLASTICA)
    || (grupo === 'chumacera' && RE_CHUMACERA_TERMOPLASTICA.test(p.numeroDeParte.toUpperCase()));
  if (termoplastica) {
    if (!datos.includes(DATO_CAJA_TERMOPLASTICA)) datos.unshift(DATO_CAJA_TERMOPLASTICA);
    if (!datos.includes(DATO_INSERTO_INOXIDABLE)) datos.splice(datos.indexOf(DATO_CAJA_TERMOPLASTICA) + 1, 0, DATO_INSERTO_INOXIDABLE);
  }
  return datos;
}

// Comparacion por unidades de codigo: igual en cualquier maquina y configuracion regional.
const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const esVacio = (x: unknown) => x === 0 || (Array.isArray(x) && x.length === 0);

export function exportarCatalogo(productos: ProductoDibsa[], opciones: OpcionesExportar): CatalogoV2 {
  const publicables = productos
    .filter((p) => p.publicar === true)
    .map((p, i) => ({ p, i }))
    .sort((a, b) =>
      Number(b.p.existenciaTotal > 0) - Number(a.p.existenciaTotal > 0)
      || comparar(a.p.marca, b.p.marca)
      || comparar(a.p.numeroDeParte, b.p.numeroDeParte)
      || comparar(a.p.clave, b.p.clave)
      || a.i - b.i)
    .map(({ p }) => p);

  // Solo se publica lo que tiene existencia, salvo lo que se cotiza (sin precio),
  // que se muestra aunque no haya.
  const piezas = publicables.flatMap((p) => {
    const { grupo, nombre } = clasificar(p);
    const cot = soloCotizar(p, grupo);
    if (!cot && !(p.existenciaTotal > 0)) return [];
    const medidas = medidasDe(p, grupo, opciones);
    return [{
      p, grupo, nombre, cot, medidas,
      precio: cot ? 0 : calcularPrecio({ precioDibsa: p.precioDibsa, marca: p.marca }).precioVenta,
      datos: datosDeFicha(p, grupo),
      kg: pesoAproximadoKg(medidas, grupo),
    }];
  });

  // Diccionarios. Marcas por orden alfabetico; tipos por grupo y nombre; datos
  // del mas usado al menos usado (indices chicos = archivo mas chico).
  const marcas = [...new Set(piezas.map((x) => x.p.marca))].sort(comparar);
  const llaveTipo = (g: Grupo, n: string) => `${g}\u0000${n}`;
  const tiposUnicos = new Map<string, [Grupo, string]>();
  for (const x of piezas) tiposUnicos.set(llaveTipo(x.grupo, x.nombre), [x.grupo, x.nombre]);
  const tipos = [...tiposUnicos.values()].sort((a, b) =>
    GRUPOS.indexOf(a[0]) - GRUPOS.indexOf(b[0]) || comparar(a[1], b[1]));
  const usos = new Map<string, number>();
  for (const x of piezas) for (const d of x.datos) usos.set(d, (usos.get(d) ?? 0) + 1);
  const datos = [...usos.keys()].sort((a, b) => usos.get(b)! - usos.get(a)! || comparar(a, b));

  const indiceMarca = new Map(marcas.map((m, i) => [m, i]));
  const indiceTipo = new Map(tipos.map(([g, n], i) => [llaveTipo(g, n), i]));
  const indiceDato = new Map(datos.map((d, i) => [d, i]));

  const cat: RenglonCatalogo[] = piezas.map((x) => {
    const renglon: RenglonCatalogo = [
      x.p.numeroDeParte,
      indiceMarca.get(x.p.marca)!,
      indiceTipo.get(llaveTipo(x.grupo, x.nombre))!,
      x.precio,
      x.p.existenciaLocal,
      x.p.existenciaTotal,
      redondear(x.medidas.d, 3), redondear(x.medidas.D, 3), redondear(x.medidas.B, 3),
      x.kg,
      x.datos.map((d) => indiceDato.get(d)!),
      x.cot ? 1 : 0,
      [...x.p.otrosNombres],
    ];
    while (renglon.length > 1 && esVacio(renglon[renglon.length - 1])) renglon.pop();
    return renglon;
  });

  // Lo mas pedido: de cada regla, la pieza con mas existencia en CDMX (en
  // empate, la primera del catalogo); si falta alguna, se rellena con
  // rodamientos con existencia en CDMX: primero por grupo (bolas antes que
  // agujas sueltas) y dentro, los de mas existencia.
  const top: number[] = [];
  for (const [marca, prefijo] of TOP_PEDIDOS) {
    let i = -1;
    piezas.forEach((x, j) => {
      if (x.p.marca !== marca || !x.p.clave.startsWith(prefijo) || !(x.p.existenciaLocal > 0)) return;
      if (i < 0 || x.p.existenciaLocal > piezas[i].p.existenciaLocal) i = j;
    });
    if (i >= 0 && !top.includes(i)) top.push(i);
  }
  const relleno = piezas
    .map((x, i) => ({ x, i }))
    .filter(({ x, i }) => x.grupo in RELLENO_POR_GRUPO && !x.cot && x.p.existenciaLocal > 0 && !top.includes(i))
    .sort((a, b) => GRUPOS.indexOf(a.x.grupo) - GRUPOS.indexOf(b.x.grupo)
      || b.x.p.existenciaLocal - a.x.p.existenciaLocal || a.i - b.i);
  for (const { i } of relleno) {
    if (top.length >= TOP_PEDIDOS.length) break;
    top.push(i);
  }

  return { v: 2, fecha: fechaParaMostrar(opciones.fecha), marcas, tipos, datos, top, cat };
}

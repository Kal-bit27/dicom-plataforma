// Convierte los productos importados de DIBSA en el catalogo compacto que
// consume la pagina (formato v2). Funcion pura: no lee ni escribe archivos.
//
// Solo sale el precio de venta (sin IVA). Nunca costos, factores, utilidad ni
// el precio de DIBSA.

import { PESO_MAXIMO_ENVIO_GRATIS_KG } from '../nucleo/configuracion.ts';
import { PESO_POR_CONFIRMAR_KG } from '../nucleo/entrega.ts';
import { claveDeBusqueda, type ProductoDibsa } from '../nucleo/importar-dibsa.ts';
import { factorDeProducto, tipoAutomotriz, utilidadDeProducto } from '../nucleo/automotriz.ts';
import { calcularPrecio, type DesglosePrecio } from '../nucleo/precios.ts';
import { unirEquivalentes } from './equivalentes.ts';
import { aplicarLargos, sumarCromsteel } from './largos.ts';
import type { MedidasEstimadas } from './medidas-iso.ts';
import {
  AGUJERO_MINIMO_CHUMACERA_GRANDE_MM, AGUJERO_MINIMO_RODAMIENTO_GRANDE_MM, DATO_CAJA_TERMOPLASTICA,
  DATO_INSERTO_INOXIDABLE, DENSIDAD_ACERO_KG_MM3, GRUPOS, GRUPOS_CHUMACERA, GRUPOS_LIGEROS, GRUPOS_SIN_LONGITUD,
  GRUPOS_SOLO_COTIZAR, GRUPO_POR_CATEGORIA, GRUPO_POR_MARCA, GRUPO_POR_TIPO, LONGITUD_MINIMA_POR_CONFIRMAR_MM,
  MARCAS_BUJE_QD_TAPER, MARCAS_SOLO_COTIZAR, NOMBRE_POR_GRUPO, NOMBRE_RODAMIENTO_SIN_TIPO,
  PRECIO_MINIMO_CADENA_POR_CONFIRMAR, PRECIO_MINIMO_PESO_POR_CONFIRMAR, RELLENO_POR_GRUPO, REGLAS_ANTES_DE_MARCA,
  REGLAS_POR_TEXTO, RE_BUJE_QD_TAPER, RE_CHUMACERA_TERMOPLASTICA, RE_CONCEPTO_DESCRIPCION,
  RE_CONCEPTO_NUMERO_DE_PARTE, RE_LONGITUD_MM, RE_REDUCTOR, TOP_PEDIDOS, type Grupo, type ReglaTexto,
} from './reglas-catalogo.ts';

import { medidasDeTabla } from './medidas-tabla.ts';
export interface Medidas { d: number; D: number; B: number }

export interface OpcionesExportar {
  fecha: Date;
  // Medidas ISO por numero de parte; solo se consulta para grupos de rodamiento.
  medidas?: (numeroDeParte: string) => Medidas | null;
  // Familia de la designacion que da esas medidas (familiaIso de medidas-iso.ts).
  // Si no corresponde al grupo de la pieza, las medidas no se usan.
  familia?: (numeroDeParte: string) => string | null;
  // Tamano aproximado por numero de parte (medidasEstimadas de medidas-iso.ts):
  // decide si un rodamiento sin peso conocido es grande. Sin el, se decide por precio.
  estimadas?: (numeroDeParte: string) => MedidasEstimadas | null;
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

function porTexto(p: ProductoDibsa, reglas: ReglaTexto[]): Clasificacion | null {
  const parte = p.numeroDeParte.toUpperCase();
  const texto = `${p.descripcion.toUpperCase()} ${parte}`;
  for (const r of reglas) {
    if (r.marcas && !r.marcas.includes(p.marca)) continue;
    if (r.re.test(r.soloNumeroDeParte ? parte : texto)) {
      return { grupo: r.grupo, nombre: p.tipo ?? r.nombre ?? NOMBRE_POR_GRUPO[r.grupo] };
    }
  }
  return null;
}

export function clasificar(p: ProductoDibsa): Clasificacion {
  if (p.tipo) {
    const grupo = GRUPO_POR_TIPO[p.tipo];
    if (grupo) return { grupo, nombre: p.tipo };
  }
  const antesDeMarca = porTexto(p, REGLAS_ANTES_DE_MARCA);
  if (antesDeMarca) return antesDeMarca;
  const porMarca = GRUPO_POR_MARCA[p.marca];
  if (porMarca) return { grupo: porMarca, nombre: p.tipo ?? NOMBRE_POR_GRUPO[porMarca] };
  const conTexto = porTexto(p, REGLAS_POR_TEXTO);
  if (conTexto) return conTexto;
  const grupo = GRUPO_POR_CATEGORIA[p.categoria] ?? 'otros';
  const nombre = p.tipo ?? (p.categoria === 'RODAMIENTO' ? NOMBRE_RODAMIENTO_SIN_TIPO : NOMBRE_POR_GRUPO[grupo]);
  return { grupo, nombre };
}

export function soloCotizar(p: ProductoDibsa, grupo: Grupo): boolean {
  if (p.soloConsulta || MARCAS_SOLO_COTIZAR.has(p.marca) || GRUPOS_SOLO_COTIZAR.has(grupo)) return true;
  const texto = `${p.descripcion} ${p.numeroDeParte}`.toUpperCase();
  if (RE_REDUCTOR.test(texto)) return true;
  return grupo === 'buje' && (MARCAS_BUJE_QD_TAPER.has(p.marca) || RE_BUJE_QD_TAPER.test(texto));
}

// Renglones de cobro o servicio (flete, anticipo, cargo por orden minima...):
// no son piezas, no se publican ni se venden.
export function esConceptoDeCobro(p: ProductoDibsa): boolean {
  return RE_CONCEPTO_NUMERO_DE_PARTE.test(claveDeBusqueda(p.numeroDeParte))
    || RE_CONCEPTO_DESCRIPCION.test(p.descripcion.toUpperCase());
}

// Carros de guia lineal INA: se muestran con espacio y guiones (pedido de la
// duena: "KWVE 20-G3-V1"); el cliente los encuentra tambien escribiendolos
// juntos (la busqueda ignora espacios y guiones) y el nombre original queda
// como otro nombre, que el servidor tambien acepta. Los que no siguen el patron
// (KITKWVE15-B-4000, RWU25E-HG2V3) no cambian.
const RE_CARRO = /^(KWVE|KWSE|KWE|RWU)(\d+)([A-Z]*?)(G\d)(V\d)$/;
export function nombreDeCarro(numeroDeParte: string): string | null {
  const m = RE_CARRO.exec(numeroDeParte.trim().toUpperCase());
  if (!m) return null;
  const [, serie, tamano, letras, g, v] = m;
  return `${serie} ${[tamano, letras, g, v].filter(Boolean).join('-')}`;
}

// Ajustes a la lista de productos antes de poner precios; los mismos para la
// pagina (exportarCatalogo) y para el servidor (catalogoDesdeProductos):
// codigos FAG/INA equivalentes en una sola pieza (equivalentes.ts), barras de
// CROMSTEEL sumadas a su flecha INA y largos publicables (largos.ts), nombre de
// tipo de las refacciones automotrices y carros de guia con guiones.
export function prepararProductos(productos: ProductoDibsa[]): ProductoDibsa[] {
  const unidos = unirEquivalentes(productos).productos;
  return aplicarLargos(sumarCromsteel(unidos).productos).map((p) => {
    // Automotriz: el tipo de la nomenclatura (Maza de rueda) se respeta.
    const tipo = p.tipo ? null : tipoAutomotriz(p);
    const nombre = nombreDeCarro(p.numeroDeParte);
    if (!nombre && !tipo) return p;
    return {
      ...p,
      ...(tipo ? { tipo } : {}),
      ...(nombre ? { numeroDeParte: nombre, otrosNombres: [p.numeroDeParte, ...p.otrosNombres] } : {}),
    };
  });
}

// Precio de una pieza preparada: factor de la marca y la utilidad general, o
// factor 1 y la utilidad automotriz si es automotriz (src/nucleo/automotriz.ts).
// Lo usan la pagina y el servidor.
export function precioDeProducto(p: ProductoDibsa): DesglosePrecio {
  return calcularPrecio({
    precioDibsa: p.precioDibsa, marca: p.marca, factor: factorDeProducto(p), utilidad: utilidadDeProducto(p),
  });
}

// cot del catalogo: 1 = se cotiza con un asesor; 2 = sin precio de DIBSA pero
// con existencia ("precio no disponible en linea; escribenos para cotizar").
export const COT_ASESOR = 1;
export const COT_SIN_PRECIO = 2;
export function tipoCotizacion(p: ProductoDibsa, grupo: Grupo): 0 | 1 | 2 {
  if (soloCotizar(p, grupo)) return COT_ASESOR;
  return p.precioDibsa > 0 ? 0 : COT_SIN_PRECIO;
}

const redondear = (n: number, decimales: number) => Number(n.toFixed(decimales));
const medidaValida = (m: Medidas | null | undefined): m is Medidas =>
  !!m && [m.d, m.D, m.B].every((x) => Number.isFinite(x) && x > 0) && m.D > m.d;

// Grupo de la pieza en que cabe cada familia de medidasIso.
const GRUPO_POR_FAMILIA_ISO: Record<string, Grupo> = {
  rigido: 'bolas', angular: 'angular', angular2: 'angular', oscilante: 'oscilantes',
  oscilanteSellable: 'oscilantes', esferico: 'esfericos', conico: 'conicos', axial: 'axiales',
  cilindrico: 'cilindricos', agujas: 'agujas',
};
// TIMKEN numera conos y tazas sueltos en pulgadas con cifras que coinciden con
// designaciones ISO (taza 6220, cono 623, taza 23256): no son esas piezas.
const RE_CONO_O_TAZA = /\b(CONO|TAZA)\b/;
const RE_JUEGO_CONO_TAZA = /\b(CONO Y TAZA|TAZA Y CONO)\b/;   // juego completo: no es suelto
function esConoOTazaTimken(p: ProductoDibsa): boolean {
  if (p.marca !== 'TIMKEN') return false;
  const descripcion = p.descripcion.toUpperCase();
  return /^(Cono|Taza) de rodamiento/.test(p.tipo ?? '')
    || (RE_CONO_O_TAZA.test(descripcion) && !RE_JUEGO_CONO_TAZA.test(descripcion));
}

export function medidasDe(
  p: ProductoDibsa, grupo: Grupo, opciones: Pick<OpcionesExportar, 'medidas' | 'familia'>,
): Medidas {
  const propias = { d: p.medidas?.agujeroMm ?? 0, D: p.medidas?.exteriorMm ?? 0, B: p.medidas?.anchoMm ?? 0 };
  if (propias.d && propias.D && propias.B) return propias;
  const deTabla = medidasDeTabla(p.marca, p.numeroDeParte);
  if (deTabla && (deTabla.d || deTabla.D || deTabla.B)) {
    return { d: deTabla.d || propias.d, D: deTabla.D || propias.D, B: deTabla.B || propias.B };
  }
  if (grupo in RELLENO_POR_GRUPO && opciones.medidas && !esConoOTazaTimken(p)) {
    const codigo = p.codigoParaMedidas ?? p.numeroDeParte;
    const iso = opciones.medidas(codigo);
    const familia = opciones.familia?.(codigo);
    // Un rodamiento de bolas dentro de "conicos" (o al reves) es otra pieza con el mismo numero.
    const coincide = !opciones.familia || (!!familia && GRUPO_POR_FAMILIA_ISO[familia] === grupo);
    if (medidaValida(iso) && coincide) return iso;
  }
  return propias;
}

// Peso para el envio: el aproximado; si no se conoce, PESO_POR_CONFIRMAR_KG
// (envio por cotizar) solo si la pieza parece grande, y 0 (se vende como
// ligera) si no. Regla de la duena del 2026-12-11: ver reglas-catalogo.ts.
// La usan el exportador y el catalogo del servidor.
export function pesoParaEnvio(
  p: ProductoDibsa, grupo: Grupo, kgAproximado: number, precioVenta: number,
  opciones: Pick<OpcionesExportar, 'estimadas'> = {},
): number {
  // Sin precio (solo se cotiza) no se vende en linea: el envio no aplica.
  if (p.pesoKg !== undefined && p.pesoKg !== 0) return precioVenta > 0 ? p.pesoKg : 0;
  const kgTabla = medidasDeTabla(p.marca, p.numeroDeParte)?.kg ?? 0;
  if (kgTabla > 0) return precioVenta > 0 ? kgTabla : 0;
  if (kgAproximado > 0) return kgAproximado;
  if (!(precioVenta > 0)) return 0;
  return esPiezaGrande(p, grupo, precioVenta, opciones) ? PESO_POR_CONFIRMAR_KG : 0;
}

export function esPiezaGrande(
  p: ProductoDibsa, grupo: Grupo, precioVenta: number, opciones: Pick<OpcionesExportar, 'estimadas'> = {},
): boolean {
  // e. Pieza larga (guia, flecha o husillo de 3 o 6 m).
  if (!GRUPOS_SIN_LONGITUD.has(grupo)) {
    const largo = RE_LONGITUD_MM.exec(p.numeroDeParte.toUpperCase().replace(/\s/g, ''));
    if (largo && Number(largo[1] ?? largo[2]) >= LONGITUD_MINIMA_POR_CONFIRMAR_MM) return true;
  }
  // d. Grupos ligeros por naturaleza.
  if (GRUPOS_LIGEROS.has(grupo)) return grupo === 'cadena' && precioVenta >= PRECIO_MINIMO_CADENA_POR_CONFIRMAR;
  // b. Chumaceras y soportes: por el agujero.
  if (GRUPOS_CHUMACERA.has(grupo)) {
    const agujero = agujeroChumacera(p);
    if (agujero) return agujero >= AGUJERO_MINIMO_CHUMACERA_GRANDE_MM;
  } else if (grupo in RELLENO_POR_GRUPO && opciones.estimadas && !(grupo === 'conicos' && p.marca === 'TIMKEN')) {
    // a. Rodamientos metricos: peso con el tamano aproximado. Los conicos de
    // TIMKEN van en pulgadas (conos, tazas, juegos) y su numero no da el tamano.
    const est = opciones.estimadas(p.codigoParaMedidas ?? p.numeroDeParte);
    if (est && GRUPO_POR_FAMILIA_ISO[est.familia] === grupo) {
      return pesoAproximadoKg(est, grupo) > PESO_MAXIMO_ENVIO_GRATIS_KG
        || (!est.exactas && est.d >= AGUJERO_MINIMO_RODAMIENTO_GRANDE_MM);
    }
  }
  // c. Ultimo recurso: no se pudo leer el tamano.
  return precioVenta >= PRECIO_MINIMO_PESO_POR_CONFIRMAR;
}

const PULGADA_MM = 25.4;
const pulgadas = (n: number) => Math.round(n * PULGADA_MM * 10) / 10;

// Agujero (mm) de una chumacera o soporte: el de la nomenclatura, o el que se
// lee del numero de parte. null si no se puede leer.
export function agujeroChumacera(p: ProductoDibsa): number | null {
  if (p.medidas?.agujeroMm) return p.medidas.agujeroMm;
  const c = p.numeroDeParte.toUpperCase().replace(/\s/g, '').replace(/^CHUMACERA/, '');
  let m = /^(?:SS)?U[CK][A-Z]{1,4}?X?([23])(\d\d)(?!\d)/.exec(c);                 // UCP324: 24 x 5
  if (m) return Number(m[2]) * 5;
  m = /^(?:SNL|SNV|SNG|SNC|SN|SES|SD|SAF|SDAF|FSNL|LOE)[235](\d\d)(?!\d)/.exec(c);  // SNL524, LOE226: 26 x 5
  if (m) return Number(m[1]) * 5;
  m = /(\d)(\d{1,2})\/(\d{1,2})$/.exec(c);                                          // RAK111/16 = 1 11/16"
  if (m) return pulgadas(Number(m[1]) + Number(m[2]) / Number(m[3]));
  m = /^R[A-Z]{2,4}(\d{2,3})(?!\d)/.exec(c);                                        // INA RASE120: 120 mm
  if (m) return Number(m[1]);
  m = /(?:-(\d)(\d\d)TE?|J(\d)(\d\d)[A-Z]{0,3})$/.exec(c);                        // 407T, J315: 4 7/16", 3 15/16"
  if (m) {
    const [entero, dieciseisavos] = [Number(m[1] ?? m[3]), Number(m[2] ?? m[4])];
    if (dieciseisavos < 16) return pulgadas(entero + dieciseisavos / 16);
  }
  m = /-(\d)$/.exec(c);                                                               // E-P4B-TRB-4: 4"
  if (m) return pulgadas(Number(m[1]));
  return null;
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
  const publicables = prepararProductos(productos)
    .filter((p) => p.publicar === true && !esConceptoDeCobro(p))
    .map((p, i) => ({ p, i }))
    .sort((a, b) =>
      Number(b.p.existenciaTotal > 0) - Number(a.p.existenciaTotal > 0)
      || comparar(a.p.marca, b.p.marca)
      || comparar(a.p.numeroDeParte, b.p.numeroDeParte)
      || comparar(a.p.clave, b.p.clave)
      || a.i - b.i)
    .map(({ p }) => p);

  // Solo se publica lo que tiene existencia (regla de la duena: "ignora los
  // codigos que no hay existencia"), tambien lo que se cotiza.
  const piezas = publicables.flatMap((p) => {
    if (!(p.existenciaTotal > 0)) return [];
    const { grupo, nombre } = clasificar(p);
    const cot = tipoCotizacion(p, grupo);
    const medidas = medidasDe(p, grupo, opciones);
    const precio = cot ? 0 : precioDeProducto(p).precioVenta;
    return [{
      p, grupo, nombre, cot, medidas, precio,
      datos: datosDeFicha(p, grupo),
      kg: pesoParaEnvio(p, grupo, pesoAproximadoKg(medidas, grupo), precio, opciones),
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
      x.cot,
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

// Piezas (marca + numero de parte) con precio en los dos catalogos cuyo precio
// nuevo es menor que `proporcion` del anterior. Sirve para no publicar un
// archivo de DIBSA con precios desplomados por error.
export function bajadasDePrecio(
  anterior: Pick<CatalogoV2, 'marcas' | 'cat'>, nuevo: Pick<CatalogoV2, 'marcas' | 'cat'>, proporcion = 0.5,
): { comparadas: number; bajadas: { pieza: string; antes: number; ahora: number }[] } {
  const precios = (c: Pick<CatalogoV2, 'marcas' | 'cat'>) => {
    const m = new Map<string, number>();
    for (const r of c.cat) {
      const precio = r[3];
      if (typeof precio === 'number' && precio > 0) m.set(`${c.marcas[r[1] as number]} ${r[0]}`, precio);
    }
    return m;
  };
  const antes = precios(anterior);
  let comparadas = 0;
  const bajadas: { pieza: string; antes: number; ahora: number }[] = [];
  for (const [pieza, ahora] of precios(nuevo)) {
    const previo = antes.get(pieza);
    if (previo === undefined) continue;
    comparadas++;
    if (ahora < previo * proporcion) bajadas.push({ pieza, antes: previo, ahora });
  }
  return { comparadas, bajadas };
}

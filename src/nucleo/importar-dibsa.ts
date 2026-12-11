import {
  CATEGORIAS_MARTIN_PERMITIDAS, HORAS_SINCRONIZACION, HORAS_SINCRONIZACION_SABADO, MARCAS_INVENTARIO_PROPIO,
  MARCAS_NO_PUBLICAR, MARCAS_SOLO_CONSULTA, SUCURSALES, SUCURSAL_LOCAL,
} from './configuracion.ts';
import { esDiaHabil, horaLocal } from './entrega.ts';
import { leerNomenclatura, type Nomenclatura } from './nomenclatura.ts';
import { normalizarMarca } from './precios.ts';

// Lector de CSV con comillas (el archivo de DIBSA trae comas dentro de comillas).
export function leerCsv(texto: string): Record<string, string>[] {
  const [encabezado, ...resto] = leerFilasCsv(texto);
  if (!encabezado) return [];
  return resto.map((f) => Object.fromEntries(encabezado.map((h, i) => [h.trim(), f[i] ?? ''])));
}

function leerFilasCsv(texto: string): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [], campo = '', enComillas = false;
  const t = texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (enComillas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') enComillas = false;
      else campo += c;
    } else if (c === '"') enComillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fila.push(campo); campo = '';
      if (fila.length > 1 || fila[0] !== '') filas.push(fila);
      fila = [];
    } else campo += c;
  }
  if (campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
  return filas;
}

// Columnas sin las que el archivo de DIBSA no sirve: sin ellas el catalogo
// saldria vacio o sin existencias.
export const COLUMNAS_DIBSA = ['ID_PRODUCTO', 'MARCA', 'PRECIO_UNITARIO', ...SUCURSALES];

// Columnas obligatorias que no trae el encabezado del archivo.
export function columnasFaltantesDibsa(textoCsv: string): string[] {
  const finDeLinea = textoCsv.search(/\r?\n/);
  const [encabezado = []] = leerFilasCsv(finDeLinea < 0 ? textoCsv : textoCsv.slice(0, finDeLinea));
  const presentes = new Set(encabezado.map((h) => h.trim()));
  return COLUMNAS_DIBSA.filter((c) => !presentes.has(c));
}

// Clave de busqueda: "6205-2RS", "6205 2rs" y "62052RS" dan lo mismo.
export function claveDeBusqueda(numeroDeParte: string): string {
  return numeroDeParte.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const REGLAS_CATEGORIA: [RegExp, string][] = [
  [/\bCHUMACERA|\bSOPORTE|\bBLOCK\b/, 'CHUMACERA'],
  [/\bRETEN|\bSELLO\b/, 'RETEN'],
  [/\bBANDA|\bOPTIBELT|\bJASON\b|\bGOODYEAR\b/, 'BANDA'],
  [/\bCADENA|\bCANDADO|\bMEDIO\b/, 'CADENA'],
  [/\bCATARINA|\bSPROCKET/, 'CATARINA'],
  [/\bPOLEA/, 'POLEA'],
  [/\bBUJE/, 'BUJE'],
  [/\bCOPLE/, 'COPLE'],
  [/\bROTULA/, 'ROTULA'],
  [/\bGRASA|\bLUBRICANTE/, 'LUBRICANTE'],
  [/\bROD(AMIENTOS?|AMEINTO|MAIENTO|\.)?\b|\bCONO\b|\bTAZA\b|\bSEGUIDOR|\bAGUJAS|\bRODILLO|\bMAZA\b/, 'RODAMIENTO'],
  [/\bCASQUILLO|\bMANGUITO|\bTUERCA|\bARANDELA|\bANILLO|\bSEGURO\b/, 'ACCESORIO'],
];

export function categoriaDe(descripcion: string): string {
  const d = descripcion.toUpperCase();
  for (const [patron, categoria] of REGLAS_CATEGORIA) if (patron.test(d)) return categoria;
  return 'OTROS';
}

export interface ProductoDibsa {
  numeroDeParte: string;
  clave: string;
  marca: string;
  descripcion: string;
  categoria: string;
  precioDibsa: number;
  existencias: Record<string, number>;   // por sucursal
  existenciaLocal: number;               // DIBSA CDMX
  existenciaTotal: number;               // suma de sucursales
  existenciaDesdeInventarioPropio: boolean;
  soloConsulta: boolean;
  publicar: boolean;
  motivoNoPublicar?: string;
  renglonesUnidos: number;               // >1 cuando DIBSA repite el producto
  otrosNombres: string[];                // p. ej. UCP205-16-J7 unido a UCP205-16; tambien se encuentra al buscar
  tipo?: string;                         // "Chumacera de pedestal", "Rodamiento rígido de bolas"...
  datos: string[];                       // datos de la pieza para la ficha (solo los que aplican)
  medidas?: Nomenclatura['medidas'];
  codigoParaMedidas?: string;            // 52xx/53xx usan las medidas de 32xx/33xx
  codigoSchaeffler?: string;             // H 3124.403 -> H3124X403
  pesoKg?: number;                       // peso propio (flechas cortadas); < 0 = envio por cotizar
}

export interface ResultadoImportacion {
  productos: ProductoDibsa[];
  renglonesLeidos: number;
  descartados: { renglon: number; motivo: string; numeroDeParte?: string }[];
  repetidosUnidos: number;
}

const entero = (v: string) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };
// Cantidad con separador de miles y relleno: "   1,723.00" -> 1723.
const cantidad = (v: string) => entero(v.replace(/[\s,]/g, ''));

// Limites de cordura para los archivos de terceros: un archivo con errores (o
// alterado) llego a traer 6208-2RS a $0.01 con 100,000,049 piezas. Un renglon
// fuera de estos limites se descarta entero: no se recorta al limite, porque
// la cifra no es confiable.
// - En el archivo real hay piezas legitimas de menos de $5 (balas de $1.92,
//   arandelas de $3.46, candados de cadena), pero solo 4 renglones de menos de
//   $1 y ninguno es una pieza con ese precio real (base de chumacera a $0.54).
// - La mayor existencia real en una sucursal es de 42,189 piezas.
export const PRECIO_MINIMO_DIBSA = 1;
export const EXISTENCIA_MAXIMA_POR_SUCURSAL = 100_000;

export interface LimitesImportacion {
  precioMinimo?: number;             // precio de DIBSA en pesos
  existenciaMaxima?: number;         // por sucursal (y en el archivo de ISB)
}

export function importarDibsa(textoCsv: string, limites: LimitesImportacion = {}): ResultadoImportacion {
  const { precioMinimo = PRECIO_MINIMO_DIBSA, existenciaMaxima = EXISTENCIA_MAXIMA_POR_SUCURSAL } = limites;
  const filas = leerCsv(textoCsv);
  const porLlave = new Map<string, ProductoDibsa>();
  const descartados: ResultadoImportacion['descartados'] = [];
  let repetidosUnidos = 0;

  filas.forEach((f, i) => {
    const numeroDeParte = (f.ID_PRODUCTO ?? '').trim();
    const marca = normalizarMarca(f.MARCA ?? '');
    // Sin precio (vacio o 0) no es un error: la pieza se conserva con precio 0
    // y, si tiene existencia, se publica como "precio no disponible en linea".
    const textoPrecio = (f.PRECIO_UNITARIO ?? '').trim();
    const precioDibsa = textoPrecio === '' ? 0 : Number(textoPrecio);
    if (!numeroDeParte || !marca) return void descartados.push({ renglon: i + 2, motivo: 'Sin numero de parte o marca' });
    if (!(precioDibsa >= 0)) return void descartados.push({ renglon: i + 2, motivo: 'Precio no valido', numeroDeParte });
    if (precioDibsa > 0 && precioDibsa < precioMinimo) return void descartados.push({ renglon: i + 2, motivo: `Precio menor a $${precioMinimo}`, numeroDeParte });

    const existencias: Record<string, number> = {};
    for (const s of SUCURSALES) existencias[s] = entero(f[s] ?? '0');
    if (SUCURSALES.some((s) => existencias[s] > existenciaMaxima)) {
      return void descartados.push({ renglon: i + 2, motivo: `Existencia mayor a ${existenciaMaxima} en una sucursal`, numeroDeParte });
    }
    const descripcion = (f.DESCRIPCION ?? '').trim();
    const nom = leerNomenclatura(numeroDeParte, marca, categoriaDe(descripcion), descripcion);
    // Se une por numero de parte exacto ("62/28" y "6228" son piezas distintas),
    // salvo las chumaceras J7, que son la misma pieza que la version con guion.
    const llave = `${marca}|${nom.llaveDeUnion.toUpperCase()}`;
    const previo = porLlave.get(llave);

    if (previo) {
      // DIBSA repite algunos productos con existencias distintas. Se toma, por
      // sucursal, la cifra mayor (nunca la suma, para no prometer de mas).
      repetidosUnidos++;
      previo.renglonesUnidos++;
      for (const s of SUCURSALES) previo.existencias[s] = Math.max(previo.existencias[s], existencias[s]);
      if (descripcion.length > previo.descripcion.length) previo.descripcion = descripcion;
      previo.precioDibsa = Math.max(previo.precioDibsa, precioDibsa);
      if (numeroDeParte.toUpperCase() !== previo.numeroDeParte.toUpperCase()) {
        // Se publica con el nombre sin J7; el otro queda como nombre alterno.
        const sinJ7 = numeroDeParte.toUpperCase() === nom.llaveDeUnion.toUpperCase();
        const alterno = sinJ7 ? previo.numeroDeParte : numeroDeParte;
        if (sinJ7) { previo.numeroDeParte = numeroDeParte; previo.clave = claveDeBusqueda(numeroDeParte); }
        if (!previo.otrosNombres.includes(alterno)) previo.otrosNombres.push(alterno);
      }
      return;
    }
    porLlave.set(llave, productoNuevo(numeroDeParte, marca, descripcion, precioDibsa, existencias, nom));
  });

  const productos = [...porLlave.values()];
  for (const p of productos) completarProducto(p);
  return { productos, renglonesLeidos: filas.length, descartados, repetidosUnidos };
}

function productoNuevo(
  numeroDeParte: string, marca: string, descripcion: string, precioDibsa: number,
  existencias: Record<string, number>, nom: Nomenclatura,
): ProductoDibsa {
  return {
    numeroDeParte, clave: claveDeBusqueda(numeroDeParte), marca, descripcion,
    precioDibsa, existencias,
    existenciaLocal: 0, existenciaTotal: 0,
    existenciaDesdeInventarioPropio: MARCAS_INVENTARIO_PROPIO.has(marca),
    soloConsulta: MARCAS_SOLO_CONSULTA.has(marca),
    publicar: nom.publicar, motivoNoPublicar: nom.motivoNoPublicar, renglonesUnidos: 1,
    otrosNombres: [], tipo: nom.tipo, datos: nom.datos, medidas: nom.medidas,
    codigoParaMedidas: nom.codigoParaMedidas, codigoSchaeffler: nom.codigoSchaeffler,
    categoria: nom.categoria ?? '',
  };
}

// Categoria, existencias sumadas y marcas que no se publican.
function completarProducto(p: ProductoDibsa): void {
  p.categoria ||= categoriaDe(p.descripcion);
  p.existenciaLocal = p.existencias[SUCURSAL_LOCAL];
  p.existenciaTotal = SUCURSALES.reduce((a, s) => a + p.existencias[s], 0);
  if (p.soloConsulta && p.publicar && !CATEGORIAS_MARTIN_PERMITIDAS.has(p.categoria)) {
    p.publicar = false; p.motivoNoPublicar = 'Martin: solo bujes, poleas y catarinas';
  }
  if (p.publicar && MARCAS_NO_PUBLICAR.has(p.marca)) {
    p.publicar = false; p.motivoNoPublicar = 'Marca que no se publica';
  }
}

// Existencia de ISB desde su propio archivo (inventario de DICOM en CDMX). El
// precio sigue siendo el de DIBSA; el del archivo de ISB (USD) se ignora. No
// modifica los productos recibidos: devuelve copias.
//
// Cruce, de lo mas estricto a lo mas flexible (gana el primer nivel que
// encuentra algo): numero de parte exacto (en mayusculas), clave de busqueda,
// y clave sin ceros a la izquierda (DIBSA escribe 026X38X8TCFPM y ISB
// 26X38X8TCFPM). Las claves conservan la "/" entre cifras: 618/4SS (agujero de
// 4 mm) y 6184SS son piezas distintas y no se cruzan. Si un nivel junta varios
// renglones del archivo (NA4922 y NA49 22), se toma la menor existencia para no
// prometer de mas. Se consideran tambien los otros nombres de la pieza; entre
// varios cruces gana el mayor. Una pieza ISB que no aparece en el archivo queda
// con existencia 0.
//
// Clave de busqueda que conserva la "/" entre cifras: "618/4-SS" -> "618/4SS".
const claveIsb = (n: string) => n.toUpperCase().replace(/(?<=\d)\s*\/\s*(?=\d)/g, '\u0000')
  .replace(/[^A-Z0-9\u0000]/g, '').replace(/\u0000/g, '/');
const NIVELES_CRUCE_ISB: ((numeroDeParte: string) => string)[] = [
  (n) => n.trim().toUpperCase(),
  claveIsb,
  (n) => claveIsb(n).replace(/^0+(?=\d)/, ''),
];

export interface ResultadoExistenciaIsb {
  productos: ProductoDibsa[];
  numerosIsb: number;            // numeros de parte de la marca ISB en el archivo
  conExistenciaDelArchivo: number; // piezas ISB de DIBSA encontradas en el archivo
  sinRenglonIsb: number;         // piezas ISB de DIBSA que no estan en el archivo (quedan en 0)
  soloEnIsb: number;             // numeros de parte del archivo sin precio en DIBSA (con existencia: precio 0)
  soloEnIsbConExistencia: number;
}

export function aplicarExistenciaIsb(
  productos: ProductoDibsa[], textoCsvIsb: string, existenciaMaxima = EXISTENCIA_MAXIMA_POR_SUCURSAL,
): ResultadoExistenciaIsb {
  const filas = leerCsv(textoCsvIsb);
  if (!filas.length || !('ID_PRODUCTO' in filas[0]) || !('EXISTENCIA' in filas[0])) {
    throw new Error('El archivo de ISB no trae las columnas ID_PRODUCTO y EXISTENCIA');
  }
  const exactos = new Map<string, number>();
  const renglones = new Map<string, { marca: string; descripcion: string }>();
  for (const f of filas) {
    const marca = normalizarMarca(f.MARCA ?? '');
    if (!MARCAS_INVENTARIO_PROPIO.has(marca)) continue;
    const id = (f.ID_PRODUCTO ?? '').trim().toUpperCase();
    if (!id) continue;
    // Una existencia fuera del limite no es confiable: cuenta como 0.
    const n = cantidad(f.EXISTENCIA ?? '');
    exactos.set(id, Math.max(exactos.get(id) ?? 0, n > existenciaMaxima ? 0 : n));
    if (!renglones.has(id)) renglones.set(id, { marca, descripcion: (f.DESCRIPCION ?? '').trim() });
  }
  if (!exactos.size) throw new Error('El archivo de ISB no trae renglones de la marca ISB');
  const niveles = NIVELES_CRUCE_ISB.map((llave) => {
    const ids = new Map<string, string[]>();
    for (const id of exactos.keys()) ids.set(llave(id), [...(ids.get(llave(id)) ?? []), id]);
    return { llave, ids };
  });

  const usados = new Set<string>();
  let conExistenciaDelArchivo = 0, sinRenglonIsb = 0;
  const resultado = productos.map((p) => {
    if (!MARCAS_INVENTARIO_PROPIO.has(p.marca)) return p;
    const nombres = [p.numeroDeParte, ...p.otrosNombres];
    let cruces: string[][] = [];
    for (const { llave, ids } of niveles) {
      cruces = nombres.map((n) => ids.get(llave(n)) ?? []).filter((x) => x.length);
      if (cruces.length) break;
    }
    const ids = cruces.flat();
    ids.forEach((id) => usados.add(id));
    if (ids.length) conExistenciaDelArchivo++; else sinRenglonIsb++;
    const cantidad = Math.max(0, ...cruces.map((grupo) => Math.min(...grupo.map((id) => exactos.get(id)!))));
    const existencias: Record<string, number> = {};
    for (const s of SUCURSALES) existencias[s] = s === SUCURSAL_LOCAL ? cantidad : 0;
    return {
      ...p, existencias, existenciaLocal: cantidad, existenciaTotal: cantidad,
      existenciaDesdeInventarioPropio: true,
    };
  });

  const sobrantes = [...exactos.keys()].filter((id) => !usados.has(id));
  // Piezas que solo estan en el archivo de ISB y tienen existencia: no tienen
  // precio de DIBSA, asi que entran con precio 0 ("precio no disponible en
  // linea"). Los renglones con la misma clave son la misma pieza: la menor
  // existencia, para no prometer de mas.
  const soloIsb = new Map<string, string[]>();
  for (const id of sobrantes) soloIsb.set(claveIsb(id), [...(soloIsb.get(claveIsb(id)) ?? []), id]);
  for (const ids of soloIsb.values()) {
    const n = Math.min(...ids.map((id) => exactos.get(id)!));
    if (!(n > 0)) continue;
    const { marca, descripcion } = renglones.get(ids[0])!;
    const existencias: Record<string, number> = {};
    for (const s of SUCURSALES) existencias[s] = s === SUCURSAL_LOCAL ? n : 0;
    const nom = leerNomenclatura(ids[0], marca, categoriaDe(descripcion), descripcion);
    const p = productoNuevo(ids[0], marca, descripcion, 0, existencias, nom);
    p.otrosNombres = ids.slice(1);
    completarProducto(p);
    resultado.push(p);
  }
  return {
    productos: resultado, numerosIsb: exactos.size, conExistenciaDelArchivo, sinRenglonIsb,
    soloEnIsb: sobrantes.length,
    soloEnIsbConExistencia: sobrantes.filter((id) => exactos.get(id)! > 0).length,
  };
}

// La actualizacion solo corre a las horas configuradas (hora del centro de
// Mexico): lunes a viernes 9:00, 15:00 y 19:00; sabado 9:00 y 13:00. Un
// programador la invoca cada hora y esta funcion decide si toca.
export function tocaSincronizar(
  ahora: Date, horas = HORAS_SINCRONIZACION, horasSabado = HORAS_SINCRONIZACION_SABADO,
): boolean {
  const { dia, hora } = horaLocal(ahora);
  if (dia === 6) return horasSabado.includes(hora);
  return esDiaHabil(dia) && horas.includes(hora);
}

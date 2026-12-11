// Uso: node src/catalogo/exportar-cli.ts <stock.csv> [salida=sitio/datos.json] [fechaISO=ahora] [--isb <stock-isb.csv>] [--forzar]
//
// Antes de escribir revisa que el archivo de DIBSA este completo y sea creible;
// si no, termina con error y la salida anterior queda intacta:
// - trae las columnas ID_PRODUCTO, MARCA, PRECIO_UNITARIO y todas las sucursales;
// - salen al menos MINIMO_PIEZAS piezas;
// - se descartan por datos no validos (precio menor al minimo, existencia fuera
//   de rango...) a lo mas PROPORCION_MAXIMA_DESCARTADOS de los renglones;
// - si la salida ya existe, salen al menos PROPORCION_MINIMA de las piezas que
//   tenia, y a lo mas PROPORCION_MAXIMA_BAJADAS de las piezas que estan en los
//   dos catalogos bajan de precio a menos de PROPORCION_BAJADA del anterior.
// --forzar se salta estas tres ultimas revisiones (no las dos primeras).
// Escribe a un archivo temporal y lo renombra al final.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { aplicarExistenciaIsb, columnasFaltantesDibsa, importarDibsa } from '../nucleo/importar-dibsa.ts';
import { bajadasDePrecio, exportarCatalogo, type CatalogoV2, type Medidas } from './exportar.ts';
import type { MedidasEstimadas } from './medidas-iso.ts';

// Un catalogo real trae mas de 30,000 piezas; menos de esto es un archivo cortado.
const MINIMO_PIEZAS = 10_000;
const PROPORCION_MINIMA = 0.7;
const PROPORCION_MAXIMA_DESCARTADOS = 0.005;
const PROPORCION_BAJADA = 0.5;
const PROPORCION_MAXIMA_BAJADAS = 0.02;

const argumentos = process.argv.slice(2);
const posForzar = argumentos.indexOf('--forzar');
const forzar = posForzar >= 0;
if (forzar) argumentos.splice(posForzar, 1);
const posIsb = argumentos.indexOf('--isb');
const rutaIsb = posIsb >= 0 ? argumentos[posIsb + 1] : undefined;
if (posIsb >= 0) {
  if (!rutaIsb || rutaIsb.startsWith('--')) { console.error('Falta el archivo despues de --isb'); process.exit(1); }
  argumentos.splice(posIsb, 2);
}
const [ruta, salida = 'sitio/datos.json', fechaIso] = argumentos;
if (!ruta) { console.error('Uso: node src/catalogo/exportar-cli.ts <stock.csv> [salida] [fechaISO] [--isb <stock-isb.csv>] [--forzar]'); process.exit(1); }
const fecha = fechaIso ? new Date(fechaIso) : new Date();
if (Number.isNaN(fecha.getTime())) { console.error(`Fecha no valida: ${fechaIso}`); process.exit(1); }

// Las medidas ISO son opcionales: si el modulo no existe o falla, se exporta sin ellas.
let medidas: ((numeroDeParte: string) => Medidas | null) | undefined;
let familia: ((numeroDeParte: string) => string | null) | undefined;
let estimadas: ((numeroDeParte: string) => MedidasEstimadas | null) | undefined;
let fallosMedidas = 0;
try {
  const modulo = await import('./medidas-iso.ts');
  if (typeof modulo.medidasIso !== 'function') throw new Error('no exporta medidasIso');
  if (typeof modulo.familiaIso !== 'function') throw new Error('no exporta familiaIso');
  medidas = (np) => {
    try { return modulo.medidasIso(np); } catch { fallosMedidas++; return null; }
  };
  familia = (np) => {
    try { return modulo.familiaIso(np); } catch { return null; }
  };
  if (typeof modulo.medidasEstimadas === 'function') {
    estimadas = (np) => {
      try { return modulo.medidasEstimadas(np); } catch { return null; }
    };
  }
} catch (e) {
  console.error(`Aviso: se exporta sin medidas ISO (${(e as Error).message})`);
}

function fallar(mensaje: string): never {
  console.error(`Error: ${mensaje}. No se escribio ${salida}.`);
  process.exit(1);
}

const textoDibsa = readFileSync(ruta, 'utf8');
const faltantes = columnasFaltantesDibsa(textoDibsa);
if (faltantes.length) fallar(`al archivo de DIBSA le faltan las columnas ${faltantes.join(', ')}`);

const importacion = importarDibsa(textoDibsa);
let { productos } = importacion;
let isb: Omit<ReturnType<typeof aplicarExistenciaIsb>, 'productos'> | null = null;
if (rutaIsb) {
  const { productos: conIsb, ...resumenIsb } = aplicarExistenciaIsb(productos, readFileSync(rutaIsb, 'utf8'));
  productos = conIsb;
  isb = resumenIsb;
  if (isb.soloEnIsb) {
    console.error(`Aviso: ${isb.soloEnIsb} numeros de parte del archivo de ISB no estan en DIBSA (sin precio); `
      + `${isb.soloEnIsbConExistencia} con existencia salen como "precio no disponible en linea"`);
  }
} else {
  console.error('Aviso: sin --isb, la existencia de ISB se toma del archivo de DIBSA');
}
const catalogo = exportarCatalogo(productos, { fecha, medidas, familia, estimadas });
const piezas = catalogo.cat.length;
if (piezas < MINIMO_PIEZAS) fallar(`salen solo ${piezas} piezas (minimo ${MINIMO_PIEZAS})`);
// Revisiones que --forzar se salta: cada una nombra la regla y da ejemplos.
const ejemplos = (lista: string[]) => `${lista.slice(0, 5).join('; ')}${lista.length > 5 ? '; ...' : ''}`;
const revisar = (malo: boolean, mensaje: string) => {
  if (!malo) return;
  if (!forzar) fallar(`${mensaje}. Si es correcto, vuelve a correr con --forzar`);
  console.error(`Aviso (--forzar): ${mensaje}`);
};
const { descartados, renglonesLeidos } = importacion;
if (descartados.length) {
  const lista = descartados.map((d) => `renglon ${d.renglon} ${d.numeroDeParte ?? ''} (${d.motivo})`);
  revisar(descartados.length > renglonesLeidos * PROPORCION_MAXIMA_DESCARTADOS,
    `regla de renglones no validos: se descartan ${descartados.length} de ${renglonesLeidos} renglones del archivo de DIBSA `
    + `(maximo ${PROPORCION_MAXIMA_DESCARTADOS * 100} %), por ejemplo: ${ejemplos(lista)}`);
  console.error(`Aviso: ${descartados.length} renglones descartados del archivo de DIBSA: ${ejemplos(lista)}`);
}
if (existsSync(salida)) {
  let anterior: Partial<CatalogoV2> | null = null;
  try {
    anterior = JSON.parse(readFileSync(salida, 'utf8')) as Partial<CatalogoV2>;
  } catch {
    console.error(`Aviso: ${salida} no se pudo leer; no se compara con la salida anterior`);
  }
  const anteriores = anterior?.cat?.length ?? 0;
  revisar(piezas < anteriores * PROPORCION_MINIMA,
    `regla de piezas minimas: salen ${piezas} piezas y antes habia ${anteriores} (menos del ${PROPORCION_MINIMA * 100} %)`);
  if (anterior?.cat && anterior.marcas) {
    const { comparadas, bajadas } = bajadasDePrecio({ marcas: anterior.marcas, cat: anterior.cat }, catalogo, PROPORCION_BAJADA);
    revisar(bajadas.length > comparadas * PROPORCION_MAXIMA_BAJADAS,
      `regla de bajadas de precio: ${bajadas.length} de ${comparadas} piezas bajan a menos del ${PROPORCION_BAJADA * 100} % `
      + `de su precio anterior (maximo ${PROPORCION_MAXIMA_BAJADAS * 100} % de las piezas), por ejemplo: `
      + ejemplos(bajadas.map((b) => `${b.pieza} de $${b.antes} a $${b.ahora}`)));
  }
}
const json = JSON.stringify(catalogo);
mkdirSync(dirname(salida), { recursive: true });
const temporal = `${salida}.${process.pid}.tmp`;
try {
  writeFileSync(temporal, json);
  renameSync(temporal, salida);
} catch (e) {
  rmSync(temporal, { force: true });
  throw e;
}
if (fallosMedidas) console.error(`Aviso: medidasIso fallo en ${fallosMedidas} numeros de parte`);

// Resumen para revisar
const porGrupo: Record<string, { piezas: number; cotizar: number }> = {};
let cotizar = 0, sinPrecio = 0, conMedidas = 0, conPeso = 0, pesoPorConfirmar = 0;
for (const r of catalogo.cat) {
  const g = catalogo.tipos[(r[2] as number | undefined) ?? 0][0];
  porGrupo[g] ??= { piezas: 0, cotizar: 0 };
  porGrupo[g].piezas++;
  if (r[11] === 1) { porGrupo[g].cotizar++; cotizar++; }
  if (r[11] === 2) sinPrecio++;
  if (((r[8] as number | undefined) ?? 0) > 0) conMedidas++;
  if (((r[9] as number | undefined) ?? 0) > 0) conPeso++;
  if (((r[9] as number | undefined) ?? 0) < 0) pesoPorConfirmar++;
}
console.log(JSON.stringify({
  salida, bytes: Buffer.byteLength(json), fecha: catalogo.fecha, piezas: catalogo.cat.length,
  marcas: catalogo.marcas.length, tipos: catalogo.tipos.length, datos: catalogo.datos.length,
  cotizar, sinPrecio, conMedidas, conPeso, pesoPorConfirmar, isb, renglonesLeidos, descartados: descartados.length,
  top: catalogo.top.map((i) => `${catalogo.marcas[catalogo.cat[i][1] as number]} ${catalogo.cat[i][0]}`),
  porGrupo,
}, null, 2));

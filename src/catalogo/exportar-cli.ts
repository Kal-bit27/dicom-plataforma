// Uso: node src/catalogo/exportar-cli.ts <stock.csv> [salida=sitio/datos.json] [fechaISO=ahora] [--isb <stock-isb.csv>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { aplicarExistenciaIsb, importarDibsa } from '../nucleo/importar-dibsa.ts';
import { exportarCatalogo, type Medidas } from './exportar.ts';

const argumentos = process.argv.slice(2);
const posIsb = argumentos.indexOf('--isb');
const rutaIsb = posIsb >= 0 ? argumentos[posIsb + 1] : undefined;
if (posIsb >= 0) {
  if (!rutaIsb || rutaIsb.startsWith('--')) { console.error('Falta el archivo despues de --isb'); process.exit(1); }
  argumentos.splice(posIsb, 2);
}
const [ruta, salida = 'sitio/datos.json', fechaIso] = argumentos;
if (!ruta) { console.error('Uso: node src/catalogo/exportar-cli.ts <stock.csv> [salida] [fechaISO] [--isb <stock-isb.csv>]'); process.exit(1); }
const fecha = fechaIso ? new Date(fechaIso) : new Date();
if (Number.isNaN(fecha.getTime())) { console.error(`Fecha no valida: ${fechaIso}`); process.exit(1); }

// Las medidas ISO son opcionales: si el modulo no existe o falla, se exporta sin ellas.
let medidas: ((numeroDeParte: string) => Medidas | null) | undefined;
let fallosMedidas = 0;
try {
  const modulo = await import('./medidas-iso.ts');
  if (typeof modulo.medidasIso !== 'function') throw new Error('no exporta medidasIso');
  medidas = (np) => {
    try { return modulo.medidasIso(np); } catch { fallosMedidas++; return null; }
  };
} catch (e) {
  console.error(`Aviso: se exporta sin medidas ISO (${(e as Error).message})`);
}

let { productos } = importarDibsa(readFileSync(ruta, 'utf8'));
let isb: Omit<ReturnType<typeof aplicarExistenciaIsb>, 'productos'> | null = null;
if (rutaIsb) {
  const { productos: conIsb, ...resumenIsb } = aplicarExistenciaIsb(productos, readFileSync(rutaIsb, 'utf8'));
  productos = conIsb;
  isb = resumenIsb;
  if (isb.soloEnIsb) console.error(`Aviso: ${isb.soloEnIsb} numeros de parte del archivo de ISB no estan en DIBSA (sin precio): no se exportan`);
} else {
  console.error('Aviso: sin --isb, la existencia de ISB se toma del archivo de DIBSA');
}
const catalogo = exportarCatalogo(productos, { fecha, medidas });
const json = JSON.stringify(catalogo);
mkdirSync(dirname(salida), { recursive: true });
writeFileSync(salida, json);
if (fallosMedidas) console.error(`Aviso: medidasIso fallo en ${fallosMedidas} numeros de parte`);

// Resumen para revisar
const porGrupo: Record<string, { piezas: number; cotizar: number }> = {};
let cotizar = 0, conMedidas = 0, conPeso = 0;
for (const r of catalogo.cat) {
  const g = catalogo.tipos[(r[2] as number | undefined) ?? 0][0];
  porGrupo[g] ??= { piezas: 0, cotizar: 0 };
  porGrupo[g].piezas++;
  if (r[11] === 1) { porGrupo[g].cotizar++; cotizar++; }
  if (((r[8] as number | undefined) ?? 0) > 0) conMedidas++;
  if (((r[9] as number | undefined) ?? 0) > 0) conPeso++;
}
console.log(JSON.stringify({
  salida, bytes: Buffer.byteLength(json), fecha: catalogo.fecha, piezas: catalogo.cat.length,
  marcas: catalogo.marcas.length, tipos: catalogo.tipos.length, datos: catalogo.datos.length,
  cotizar, conMedidas, conPeso, isb,
  top: catalogo.top.map((i) => `${catalogo.marcas[catalogo.cat[i][1] as number]} ${catalogo.cat[i][0]}`),
  porGrupo,
}, null, 2));

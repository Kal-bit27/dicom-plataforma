// Flechas y rieles por largo (regla de la duena del 2026-12-11): de cada
// familia (marca + numero de parte sin el largo) se publican solo los largos de
// 1, 2, 3 y 6 m, con el numero de parte original (W20H6LX1000, W20H6LX6000...).
// Los demas largos (390, 1385, 2103...) no se publican.
//
// - Precio de DIBSA del largo L: el de la barra de 6 m / 6000 x L ("saca el
//   costo del milimetro y multiplicalo por el largo"). Si la familia no tiene
//   barra de 6 m, se usa la mas larga con precio. Despues se aplican el factor
//   de la marca y la utilidad de siempre (calcularPrecio).
// - Existencia del largo L, por sucursal: la del renglon de ese largo mas las
//   piezas que se cortan de las barras mas largas (piso(largo / L) x existencia).
//   Un largo que queda sin existencia no se publica.
// - Peso: flechas de menos de LONGITUD_MINIMA_POR_CONFIRMAR_MM, el de una barra
//   de acero (d^2 x 0.006165 kg por metro); las mas largas siguen la regla de
//   pieza larga (envio por cotizar). Rieles: peso desconocido, envio por cotizar.
//
// Se aplica a la lista de productos antes de poner precios, igual en la pagina
// (exportar.ts) y en el servidor (catalogo-servidor.ts). No modifica la entrada.

import { SUCURSALES, SUCURSAL_LOCAL } from '../nucleo/configuracion.ts';
import { PESO_POR_CONFIRMAR_KG } from '../nucleo/entrega.ts';
import { claveDeBusqueda, type ProductoDibsa } from '../nucleo/importar-dibsa.ts';
import { LONGITUD_MINIMA_POR_CONFIRMAR_MM } from './reglas-catalogo.ts';

export const LARGOS_PUBLICADOS_MM = [1000, 2000, 3000, 6000] as const;
export const LARGO_BASE_MM = 6000;
// kg por metro de barra de acero de 1 mm de diametro (7.85 g/cm3 x pi / 4).
export const KG_POR_METRO_POR_MM2 = 0.006165;
export const TIPO_FLECHA = 'Flecha lineal';
export const TIPO_RIEL = 'Guía lineal';
export const DATO_FLECHA_CROMADA = 'Acero cromado';
export const DATO_FLECHA_INOXIDABLE = 'Acero inoxidable';

// INA: flechas en mm (W20H6LX6000, W16SSH6LX3000) y en pulgadas (WZ012LX6000,
// WZ010H6LX6000; WZ104 = 1 4/16"), y rieles TKVD (TKVD30G3HJLX6000,
// TKVD20WG3HJX3000). El largo son las cifras del final.
const RE_FLECHA = /^(W(?:(\d+)|Z(\d)(\d\d))(SS)?(?:H6)?LX)(\d+)$/;
const RE_RIEL = /^(TKVD\d+[A-Z\d]*[A-Z])(\d{4})$/;
const MARCAS_CON_LARGOS = new Set(['INA']);

interface Familia {
  prefijo: string;                 // numero de parte sin el largo
  riel: boolean;
  diametroMm: number;              // flechas
  diametroTexto: string;           // 'Diámetro de 20 mm', 'Diámetro de 3/4" (19.05 mm)'
  inoxidable: boolean;
  renglones: { p: ProductoDibsa; largo: number }[];
}

const mcd = (a: number, b: number): number => (b ? mcd(b, a % b) : a);
const fmt = (n: number) => String(Number(n.toFixed(3)));
function fraccion(entero: number, dieciseisavos: number): string {
  if (!dieciseisavos) return String(entero);
  const g = mcd(dieciseisavos, 16);
  const f = `${dieciseisavos / g}/${16 / g}`;
  return entero ? `${entero} ${f}` : f;
}

function familiaDe(p: ProductoDibsa): { llave: string; familia: Omit<Familia, 'renglones'>; largo: number } | null {
  if (!MARCAS_CON_LARGOS.has(p.marca)) return null;
  const np = p.numeroDeParte.trim().toUpperCase();
  let m = RE_FLECHA.exec(np);
  if (m) {
    const [, prefijo, mm, pulgadas, dieciseisavos, ss, largo] = m;
    let diametroMm: number, diametroTexto: string;
    if (mm) {
      diametroMm = Number(mm);
      diametroTexto = `Diámetro de ${diametroMm} mm`;
    } else {
      const pulg = Number(pulgadas) + Number(dieciseisavos) / 16;
      diametroMm = Number((pulg * 25.4).toFixed(3));
      diametroTexto = `Diámetro de ${fraccion(Number(pulgadas), Number(dieciseisavos))}" (${fmt(diametroMm)} mm)`;
    }
    if (!(diametroMm > 0) || !(Number(largo) > 0)) return null;
    return {
      llave: `${p.marca}|${prefijo}`, largo: Number(largo),
      familia: { prefijo, riel: false, diametroMm, diametroTexto, inoxidable: !!ss },
    };
  }
  m = RE_RIEL.exec(np);
  if (m && Number(m[2]) > 0) {
    return {
      llave: `${p.marca}|${m[1]}`, largo: Number(m[2]),
      familia: { prefijo: m[1], riel: true, diametroMm: 0, diametroTexto: '', inoxidable: false },
    };
  }
  return null;
}

const textoLargo = (mm: number) => `Largo de ${fmt(mm / 1000)} m`;

function piezasDeFamilia(f: Familia): ProductoDibsa[] {
  const conPrecio = f.renglones.filter((r) => r.p.precioDibsa > 0);
  const base = conPrecio.find((r) => r.largo === LARGO_BASE_MM)
    ?? [...conPrecio].sort((a, b) => b.largo - a.largo)[0];
  // Datos generales de la familia: los de la barra base, o del renglon mas largo.
  const modelo = (base ?? [...f.renglones].sort((a, b) => b.largo - a.largo)[0]).p;
  const piezas: ProductoDibsa[] = [];
  for (const largo of LARGOS_PUBLICADOS_MM) {
    const existencias: Record<string, number> = {};
    for (const s of SUCURSALES) {
      existencias[s] = f.renglones.reduce((a, r) =>
        a + (r.largo >= largo ? Math.floor(r.largo / largo) * (r.p.existencias[s] ?? 0) : 0), 0);
    }
    const existenciaTotal = SUCURSALES.reduce((a, s) => a + existencias[s], 0);
    if (!(existenciaTotal > 0)) continue;
    const exacto = f.renglones.find((r) => r.largo === largo)?.p;
    const numeroDeParte = `${f.prefijo}${largo}`;
    const pesoKg = f.riel ? PESO_POR_CONFIRMAR_KG
      : largo < LONGITUD_MINIMA_POR_CONFIRMAR_MM
        ? Math.max(0.01, Number((f.diametroMm ** 2 * KG_POR_METRO_POR_MM2 * largo / 1000).toFixed(2)))
        : undefined;   // pieza larga: la regla de siempre (envio por cotizar)
    const datos = f.riel ? [textoLargo(largo)]
      : [f.diametroTexto, textoLargo(largo), f.inoxidable ? DATO_FLECHA_INOXIDABLE : DATO_FLECHA_CROMADA];
    piezas.push({
      ...modelo,
      numeroDeParte,
      clave: claveDeBusqueda(numeroDeParte),
      descripcion: `${f.riel ? 'GUIA LINEAL' : 'FLECHA'} ${modelo.marca} ${numeroDeParte}`,
      precioDibsa: base ? base.p.precioDibsa / base.largo * largo : 0,
      existencias,
      existenciaLocal: existencias[SUCURSAL_LOCAL],
      existenciaTotal,
      renglonesUnidos: 1,
      otrosNombres: exacto ? exacto.otrosNombres.filter((n) => n.toUpperCase() !== numeroDeParte) : [],
      tipo: f.riel ? TIPO_RIEL : TIPO_FLECHA,
      datos,
      medidas: undefined,
      codigoParaMedidas: undefined,
      pesoKg,
    });
  }
  return piezas;
}

// ---------- Chrome Steel -> INA (regla de la duena del 2026-12-11) ----------
// "Todo lo que este como Chrome Steel, por ejemplo BAW25 x 6000, pasalo a
// W25H6L 6000; suma esas existencias; publica solo el codigo de INA."
// BAW<d>X<largo> es la misma barra que W<d>H6LX<largo>; en pulgadas,
// BAWZ<pulgadas y fraccion>X<largo> es WZ<pulgadas><dieciseisavos>LX<largo>
// (BAWZ3/4 = WZ012, BAWZ1 = WZ100, BAWZ11/4 = 1 1/4" = WZ104, BAWZ7/8 = WZ014;
// comprobado con el archivo real: cada BAWZ cuesta 0.95 de su WZ, igual que BAW
// frente a W). Cada renglon de CROMSTEEL entra a la familia INA como una barra
// mas de ese largo, sin precio: el precio sale siempre de los renglones de INA
// y la existencia se corta igual que la de INA. Si la familia INA no tiene
// ningun renglon en el archivo, la barra no se publica (no se inventa precio).
// Las demas formas (BAWRAZ, BAWRBZ) y las pulgadas que no se leen sin duda
// (BAWZ15, BAWZ38, BAWZ9, BAWZ6) se quedan fuera. CROMSTEEL no se publica.
export const MARCA_CROMSTEEL = 'CROMSTEEL';
const RE_CROMSTEEL_MM = /^BAW(\d+)X(\d+)$/;
// Pulgadas: entero de 1 a 4 y/o fraccion propia con denominador 2, 4, 8 o 16.
const RE_CROMSTEEL_PULGADAS = /^BAWZ([1-4])?(?:(\d{1,2})\/(2|4|8|16))?X(\d+)$/;

// Prefijos de familia INA posibles para un numero de CROMSTEEL (en orden de
// preferencia) y el largo, o null si no es una flecha que se sepa leer.
export function familiasInaDeCromsteel(numeroDeParte: string): { prefijos: string[]; largo: number } | null {
  const np = numeroDeParte.trim().toUpperCase();
  let m = RE_CROMSTEEL_MM.exec(np);
  if (m) return Number(m[1]) > 0 && Number(m[2]) > 0 ? { prefijos: [`W${Number(m[1])}H6LX`, `W${Number(m[1])}LX`], largo: Number(m[2]) } : null;
  m = RE_CROMSTEEL_PULGADAS.exec(np);
  if (!m) return null;
  const [, entero = '0', num, den, largo] = m;
  if (num !== undefined && !(Number(num) > 0 && Number(num) < Number(den))) return null;
  // BAWZ11/16 seria 11/16" o 1 1/16": no se adivina.
  if (m[1] && num !== undefined && Number(`${entero}${num}`) < Number(den)) return null;
  const dieciseisavos = num === undefined ? 0 : Number(num) * (16 / Number(den));
  if (!(Number(entero) > 0 || dieciseisavos > 0) || !(Number(largo) > 0)) return null;
  const codigo = `WZ${Number(entero)}${String(dieciseisavos).padStart(2, '0')}`;
  return { prefijos: [`${codigo}LX`, `${codigo}H6LX`], largo: Number(largo) };
}

export interface ResultadoCromsteel {
  productos: ProductoDibsa[];
  sumados: { cromsteel: string; ina: string }[];   // BAW25X6000 -> W25H6LX6000
  sinFamilia: string[];                             // equivalente leido, pero INA no tiene esa familia
  sinEquivalente: string[];                         // forma que no se lee (BAWRAZ25X6000, BAWZ15X6000)
}

// Agrega cada renglon de CROMSTEEL (con existencia) a su familia INA como una
// barra de ese largo sin precio. Se aplica antes de aplicarLargos. No modifica
// la entrada.
export function sumarCromsteel(productos: ProductoDibsa[]): ResultadoCromsteel {
  const ina = new Map<string, ProductoDibsa>();   // prefijo -> primer renglon INA publicable
  for (const p of productos) {
    if (p.publicar !== true || p.marca !== 'INA') continue;
    const x = familiaDe(p);
    if (x && !ina.has(x.familia.prefijo)) ina.set(x.familia.prefijo, p);
  }
  const resultado: ResultadoCromsteel = { productos: [], sumados: [], sinFamilia: [], sinEquivalente: [] };
  const barras: ProductoDibsa[] = [];
  for (const p of productos) {
    if (p.marca !== MARCA_CROMSTEEL) { resultado.productos.push(p); continue; }
    resultado.productos.push(p);   // sigue sin publicarse (MARCAS_NO_PUBLICAR)
    if (!(p.existenciaTotal > 0)) continue;
    const eq = familiasInaDeCromsteel(p.numeroDeParte);
    if (!eq) { resultado.sinEquivalente.push(p.numeroDeParte); continue; }
    const prefijo = eq.prefijos.find((x) => ina.has(x));
    if (!prefijo) { resultado.sinFamilia.push(p.numeroDeParte); continue; }
    const numeroDeParte = `${prefijo}${eq.largo}`;
    resultado.sumados.push({ cromsteel: p.numeroDeParte, ina: numeroDeParte });
    barras.push({
      ...ina.get(prefijo)!,
      numeroDeParte,
      clave: claveDeBusqueda(numeroDeParte),
      precioDibsa: 0,
      existencias: { ...p.existencias },
      existenciaLocal: p.existenciaLocal,
      existenciaTotal: p.existenciaTotal,
      renglonesUnidos: 1,
      otrosNombres: [],
    });
  }
  // Al final: el renglon INA del mismo largo (si lo hay) sigue siendo el primero.
  resultado.productos.push(...barras);
  return resultado;
}

// Reemplaza cada familia de flechas y rieles por sus largos publicables (en el
// lugar del primer renglon de la familia). Los demas productos quedan igual.
export function aplicarLargos(productos: ProductoDibsa[]): ProductoDibsa[] {
  const familias = new Map<string, Familia>();
  const deFamilia: (string | null)[] = productos.map((p) => {
    // Solo cuentan los renglones publicables (no los excluidos por nomenclatura o marca).
    const x = p.publicar === true ? familiaDe(p) : null;
    if (!x) return null;
    let f = familias.get(x.llave);
    if (!f) familias.set(x.llave, f = { ...x.familia, renglones: [] });
    f.renglones.push({ p, largo: x.largo });
    return x.llave;
  });
  const salida: ProductoDibsa[] = [];
  const hechas = new Set<string>();
  productos.forEach((p, i) => {
    const llave = deFamilia[i];
    if (llave === null) { salida.push(p); return; }
    if (hechas.has(llave)) return;
    hechas.add(llave);
    salida.push(...piezasDeFamilia(familias.get(llave)!));
  });
  return salida;
}

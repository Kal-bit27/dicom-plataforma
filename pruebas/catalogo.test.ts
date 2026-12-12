import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  clasificar, exportarCatalogo, fechaParaMostrar, pesoAproximadoKg, type CatalogoV2, type RenglonCatalogo,
} from '../src/catalogo/exportar.ts';
import { familiaIso, medidasEstimadas, medidasIso } from '../src/catalogo/medidas-iso.ts';
import { GRUPOS, GRUPO_POR_TIPO, PRECIO_MINIMO_PESO_POR_CONFIRMAR } from '../src/catalogo/reglas-catalogo.ts';
import { importarDibsa, type ProductoDibsa } from '../src/nucleo/importar-dibsa.ts';
import { calcularPrecio } from '../src/nucleo/precios.ts';

const FECHA = new Date('2026-12-08T17:42:17Z');

function producto(p: Partial<ProductoDibsa> & { numeroDeParte: string; marca: string }): ProductoDibsa {
  return {
    clave: p.numeroDeParte.toUpperCase().replace(/[^A-Z0-9]/g, ''),
    descripcion: `RODAMIENTO ${p.marca}`, categoria: 'RODAMIENTO', precioDibsa: 100,
    existencias: {}, existenciaLocal: 0, existenciaTotal: 0, existenciaDesdeInventarioPropio: false,
    soloConsulta: false, publicar: true, renglonesUnidos: 1, otrosNombres: [], datos: [],
    ...p,
  };
}

// Campos de un renglon por nombre (los recortados valen 0 o []).
function leer(c: CatalogoV2, r: RenglonCatalogo) {
  const n = (i: number) => (r[i] as number | undefined) ?? 0;
  return {
    parte: r[0] as string, marca: c.marcas[n(1)], grupo: c.tipos[n(2)][0], tipo: c.tipos[n(2)][1],
    precio: n(3), cdmx: n(4), total: n(5), d: n(6), D: n(7), B: n(8), kg: n(9),
    datos: ((r[10] as number[] | undefined) ?? []).map((i) => c.datos[i]),
    cot: n(11), otrosNombres: (r[12] as string[] | undefined) ?? [],
  };
}
const buscar = (c: CatalogoV2, parte: string, marca?: string) => {
  const r = c.cat.find((x) => x[0] === parte && (!marca || c.marcas[x[1] as number] === marca));
  assert.ok(r, `No esta ${parte} en el catalogo`);
  return leer(c, r);
};

test('fecha en hora del centro de Mexico, lista para mostrar', () => {
  assert.equal(fechaParaMostrar(FECHA), '8 de diciembre de 2026, 11:42 a.m.');
  assert.equal(fechaParaMostrar(new Date('2026-12-08T18:05:00Z')), '8 de diciembre de 2026, 12:05 p.m.');
  assert.equal(fechaParaMostrar(new Date('2026-12-09T06:00:00Z')), '9 de diciembre de 2026, 12:00 a.m.');
  assert.equal(fechaParaMostrar(new Date('2026-07-01T23:09:00Z')), '1 de julio de 2026, 5:09 p.m.');
});

test('formato v2: diccionarios e indices', () => {
  const c = exportarCatalogo([
    producto({ numeroDeParte: '6205', marca: 'SKF', tipo: 'Rodamiento rígido de bolas', datos: ['Juego interno C3'], existenciaLocal: 2, existenciaTotal: 5 }),
    producto({ numeroDeParte: 'A-100', marca: 'OPTIBELT', categoria: 'BANDA', descripcion: 'BANDA OPTIBELT', existenciaTotal: 1 }),
  ], { fecha: FECHA });
  assert.equal(c.v, 2);
  assert.equal(c.fecha, '8 de diciembre de 2026, 11:42 a.m.');
  assert.deepEqual(c.marcas, ['OPTIBELT', 'SKF']);
  assert.deepEqual(c.datos, ['Juego interno C3']);
  const r = buscar(c, '6205');
  assert.equal(r.marca, 'SKF');
  assert.deepEqual([r.grupo, r.tipo], ['bolas', 'Rodamiento rígido de bolas']);
  assert.deepEqual(r.datos, ['Juego interno C3']);
  assert.deepEqual([r.cdmx, r.total], [2, 5]);
  assert.deepEqual([buscar(c, 'A-100').grupo, buscar(c, 'A-100').tipo], ['banda', 'Banda']);
  for (const [g] of c.tipos) assert.ok((GRUPOS as readonly string[]).includes(g));
});

test('solo se exporta lo publicable con existencia, ordenado por marca y numero de parte', () => {
  const c = exportarCatalogo([
    producto({ numeroDeParte: '6206', marca: 'SKF', existenciaTotal: 2 }),
    producto({ numeroDeParte: '6205', marca: 'SKF', existenciaTotal: 1 }),
    producto({ numeroDeParte: '6204', marca: 'SKF', publicar: false, existenciaTotal: 5 }),
    producto({ numeroDeParte: '6300', marca: 'FAG', existenciaTotal: 4 }),
    producto({ numeroDeParte: '6201', marca: 'SKF', existenciaTotal: 3, existenciaLocal: 3 }),
    producto({ numeroDeParte: '6309', marca: 'FAG', existenciaTotal: 1 }),
  ], { fecha: FECHA });
  assert.deepEqual(c.cat.map((r) => `${c.marcas[r[1] as number]} ${r[0]}`),
    ['FAG 6300', 'FAG 6309', 'SKF 6201', 'SKF 6205', 'SKF 6206']);
});

test('sin existencia no se exporta, tampoco lo que solo se cotiza', () => {
  // La duena: "ignora los codigos que no hay existencia", sin excepciones.
  const c = exportarCatalogo([
    producto({ numeroDeParte: '6205', marca: 'SKF', tipo: 'Rodamiento rígido de bolas' }),
    producto({ numeroDeParte: '6206', marca: 'SKF', tipo: 'Rodamiento rígido de bolas', existenciaLocal: 5 }), // sin total: no
    producto({ numeroDeParte: '6207', marca: 'SKF', tipo: 'Rodamiento rígido de bolas', existenciaTotal: 2 }),
    producto({ numeroDeParte: '60B20', marca: 'MARTIN', categoria: 'CATARINA', descripcion: 'CATARINA MARTIN', soloConsulta: true }),
    producto({ numeroDeParte: 'POLEAGM-320', marca: 'SPEED', categoria: 'POLEA', descripcion: 'POLEA SPEED' }),
    producto({ numeroDeParte: 'POLEAGM-330', marca: 'SPEED', categoria: 'POLEA', descripcion: 'POLEA SPEED', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'A-100', marca: 'OPTIBELT', categoria: 'BANDA', descripcion: 'BANDA OPTIBELT' }),
  ], { fecha: FECHA });
  assert.deepEqual(c.cat.map((r) => r[0]), ['6207', 'POLEAGM-330']);
  assert.equal(buscar(c, 'POLEAGM-330').cot, 1);
  assert.deepEqual(c.marcas, ['SKF', 'SPEED'], 'los diccionarios solo llevan lo exportado');
  for (const r of c.cat) assert.ok(((r[5] as number | undefined) ?? 0) > 0);
});

test('el precio exportado es el de venta y las piezas para cotizar van en 0 (nada interno se filtra)', () => {
  const productos = [
    producto({ numeroDeParte: '62052RSR', marca: 'FAG', precioDibsa: 108.39, tipo: 'Rodamiento rígido de bolas', existenciaTotal: 3 }),
    producto({ numeroDeParte: 'UCP205', marca: 'TRANSLINK', precioDibsa: 77.77, categoria: 'CHUMACERA', tipo: 'Chumacera de pedestal', existenciaTotal: 3 }),
    producto({ numeroDeParte: '60B20', marca: 'MARTIN', precioDibsa: 333.33, categoria: 'CATARINA', descripcion: 'CATARINA MARTIN', soloConsulta: true, existenciaTotal: 1 }),
    producto({ numeroDeParte: 'POLEAGM-320', marca: 'SPEED', precioDibsa: 444.44, categoria: 'POLEA', descripcion: 'POLEA SPEED', existenciaTotal: 1 }),
  ];
  const c = exportarCatalogo(productos, { fecha: FECHA });
  for (const p of productos) {
    const r = buscar(c, p.numeroDeParte);
    const d = calcularPrecio({ precioDibsa: p.precioDibsa, marca: p.marca });
    if (r.cot) assert.equal(r.precio, 0, `${p.numeroDeParte} se cotiza: no publica precio`);
    else assert.equal(r.precio, d.precioVenta);
  }
  assert.equal(buscar(c, '60B20').cot, 1);
  assert.equal(buscar(c, 'POLEAGM-320').cot, 1);
  assert.equal(buscar(c, '62052RSR').cot, 0);
  // Ni el precio de DIBSA, ni el costo, ni el factor, ni la utilidad aparecen en el archivo.
  const json = JSON.stringify(c);
  for (const p of productos) {
    const d = calcularPrecio({ precioDibsa: p.precioDibsa, marca: p.marca });
    for (const interno of [p.precioDibsa, d.costo, d.utilidadPesos]) assert.ok(!json.includes(String(interno)), `se filtro ${interno}`);
  }
  assert.ok(!json.includes(String(d0().factor)));
  for (const r of c.cat) assert.ok(r.length <= 13);
  function d0() { return calcularPrecio({ precioDibsa: 108.39, marca: 'FAG' }); }
});

test('solo cotizar: catarinas, poleas, bujes QD/taper, Martin y reductores', () => {
  const c = exportarCatalogo([
    producto({ numeroDeParte: 'QD-SH-1', marca: 'TRANSLINK', categoria: 'BUJE', descripcion: 'BUJE QD SH TRANSLINK', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'TL1210-1', marca: 'TRANSLINK', categoria: 'BUJE', descripcion: 'BUJE TAPER LOCK', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'EGB1515E40', marca: 'INA', categoria: 'BUJE', descripcion: 'BUJE INA', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'KSR16', marca: 'INA', categoria: 'CATARINA', descripcion: 'CATARINA INA', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'SF37DRS80S8', marca: 'SEW EURODRIVE', categoria: 'OTROS', descripcion: 'SF37DRS80S8 SEW EURODRIVE', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'COPLE1020G51', marca: 'FALK', categoria: 'OTROS', descripcion: 'FALK', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'XR-40', marca: 'TRANSLINK', categoria: 'OTROS', descripcion: 'MOTORREDUCTOR SIN FIN', existenciaTotal: 1 }),
    producto({ numeroDeParte: '4/5V750SF', marca: 'MARTIN', categoria: 'POLEA', descripcion: 'POLEA MARTIN', existenciaTotal: 1 }),
  ], { fecha: FECHA });
  const cot = (np: string) => buscar(c, np).cot;
  assert.equal(cot('QD-SH-1'), 1);
  assert.equal(cot('TL1210-1'), 1);
  assert.equal(cot('EGB1515E40'), 0);
  assert.equal(cot('KSR16'), 1);
  assert.equal(cot('SF37DRS80S8'), 1);
  assert.equal(cot('COPLE1020G51'), 1);
  assert.equal(cot('XR-40'), 1);
  assert.equal(cot('4/5V750SF'), 1);
  assert.equal(buscar(c, 'COPLE1020G51').grupo, 'cople');
  assert.equal(buscar(c, 'EGB1515E40').precio, calcularPrecio({ precioDibsa: 100, marca: 'INA' }).precioVenta);
});

test('grupo: tipo de nomenclatura primero, luego marca, texto y categoria', () => {
  const g = (p: Partial<ProductoDibsa> & { numeroDeParte: string; marca: string }) => clasificar(producto(p));
  assert.deepEqual(g({ numeroDeParte: '6205', marca: 'FAG', tipo: 'Rodamiento rígido de bolas' }), { grupo: 'bolas', nombre: 'Rodamiento rígido de bolas' });
  assert.deepEqual(g({ numeroDeParte: 'SPZ1000', marca: 'OPTIBELT', categoria: 'OTROS', descripcion: 'OPTIBRLT' }), { grupo: 'banda', nombre: 'Banda' });
  assert.deepEqual(g({ numeroDeParte: 'X1', marca: 'JASON', categoria: 'OTROS' }).grupo, 'banda');
  assert.deepEqual(g({ numeroDeParte: 'X1', marca: 'GOODYEAR', categoria: 'BANDA' }).grupo, 'banda');
  assert.deepEqual(g({ numeroDeParte: '12345', marca: 'C/R', categoria: 'OTROS' }), { grupo: 'reten', nombre: 'Retén' });
  assert.deepEqual(g({ numeroDeParte: '12345', marca: 'FREUDENBERG-NOK', categoria: 'RETEN' }).grupo, 'reten');
  assert.deepEqual(g({ numeroDeParte: 'CF1/2', marca: 'MC GILL' }), { grupo: 'seguidor', nombre: 'Seguidor de leva' });
  assert.deepEqual(g({ numeroDeParte: 'MR16', marca: 'MC GILL', tipo: 'Rodamiento de agujas' }).grupo, 'agujas');
  assert.equal(g({ numeroDeParte: 'H3148X', marca: 'TRANSLINK', categoria: 'BUJE', descripcion: 'BUJE TRANSLINK' }).grupo, 'manguito');
  assert.equal(g({ numeroDeParte: 'KS20PP', marca: 'INA', categoria: 'BUJE', descripcion: 'BUJE LINEAL INA' }).grupo, 'lineal');
  assert.equal(g({ numeroDeParte: 'LM501310-20024', marca: 'TIMKEN' }).grupo, 'conicos');
  assert.equal(g({ numeroDeParte: '22220KEJW33C3', marca: 'TIMKEN' }).grupo, 'esfericos');
  assert.equal(g({ numeroDeParte: 'M5307TV', marca: 'LINK BELT' }).grupo, 'otros');
  assert.deepEqual(g({ numeroDeParte: 'KXO10PP', marca: 'INA' }), { grupo: 'otros', nombre: 'Rodamiento' });
  assert.deepEqual(g({ numeroDeParte: 'D72775940', marca: 'RUVILLE', categoria: 'OTROS', descripcion: 'PASTILLA FRENO RUVILLE' }), { grupo: 'otros', nombre: 'Otro producto' });
  assert.equal(g({ numeroDeParte: 'LGMT2', marca: 'SKF', categoria: 'LUBRICANTE', descripcion: 'GRASA SKF' }).grupo, 'lubricante');
  for (const [tipo, grupo] of Object.entries(GRUPO_POR_TIPO)) {
    assert.deepEqual(g({ numeroDeParte: 'X', marca: 'FAG', tipo }), { grupo, nombre: tipo });
  }
});

const CSV = `"ID_PRODUCTO","MARCA","DESCRIPCION","PRECIO_UNITARIO","PU","CDMX","QUERETARO","SLP","PUEBLA","LEON","MONTERREY","TOLUCA","GUADALAJARA","TORREON","SALTILLO","VERACRUZ"
"UCFLP205","TRANSLINK","CHUMACERA TRANSLINK",200,"",4,0,0,0,0,0,0,0,0,0,0
"UCP205","TRANSLINK","CHUMACERA TRANSLINK",150,"",4,0,0,0,0,0,0,0,0,0,0
"HK2016","INA","RODAMIENTO INA",80,"",1,1,0,0,0,0,0,0,0,0,0
"6205","SKF","RODAMIENTO SKF",120,"",10,2,0,0,0,0,0,0,0,0,0
"SPZ1000","OPTIBELT","BANDA OPTIBELT",90,"",1,0,0,0,0,0,0,0,0,0,0
`;

test('chumacera termoplastica lleva caja termoplastica e inserto de acero inoxidable', () => {
  const c = exportarCatalogo(importarDibsa(CSV).productos, { fecha: FECHA });
  const t = buscar(c, 'UCFLP205');
  assert.equal(t.grupo, 'chumacera');
  assert.ok(t.datos.includes('Caja termoplástica'));
  assert.ok(t.datos.includes('Inserto de acero inoxidable'));
  assert.equal(t.datos.filter((d) => d === 'Caja termoplástica').length, 1);
  assert.ok(!buscar(c, 'UCP205').datos.includes('Inserto de acero inoxidable'));
  // Aunque la nomenclatura no lo marque, el codigo basta.
  const sinDatos = exportarCatalogo([producto({ numeroDeParte: 'UCPP206-20', marca: 'TRANSLINK', categoria: 'CHUMACERA', tipo: 'Chumacera de pedestal', existenciaTotal: 1 })], { fecha: FECHA });
  assert.deepEqual(leer(sinDatos, sinDatos.cat[0]).datos, ['Caja termoplástica', 'Inserto de acero inoxidable']);
});

test('medidas: propias primero; las ISO solo para rodamientos; peso aproximado', () => {
  const consultados: string[] = [];
  const medidas = (np: string) => {
    consultados.push(np);
    return np === '6205' ? { d: 25, D: 52, B: 15 } : np === 'NU205' ? { d: 25, D: 52, B: 15 } : np === '625' ? { d: 5, D: 16, B: 5 } : np === 'MALA' ? { d: 30, D: 20, B: 5 } : null;
  };
  const c = exportarCatalogo([
    ...importarDibsa(CSV).productos,
    producto({ numeroDeParte: 'NU205', marca: 'FAG', tipo: 'Rodamiento de rodillos cilíndricos', existenciaTotal: 1 }),
    producto({ numeroDeParte: '625', marca: 'FAG', tipo: 'Rodamiento rígido de bolas', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'MALA', marca: 'FAG', tipo: 'Rodamiento rígido de bolas', existenciaTotal: 1 }),
    producto({ numeroDeParte: '5205', marca: 'FAG', tipo: 'Rodamiento de bolas de contacto angular de dos hileras', codigoParaMedidas: '3205', existenciaTotal: 1 }),
  ], { fecha: FECHA, medidas });
  assert.deepEqual(['d', 'D', 'B', 'kg'].map((k) => buscar(c, '6205')[k as 'd']), [25, 52, 15, 0.12]);
  assert.equal(buscar(c, 'NU205').kg, 0.14);   // rodillos: relleno 0.75
  assert.equal(buscar(c, '625').kg, 0.005);    // menos de 0.1 kg: 3 decimales
  const hk = buscar(c, 'HK2016');               // trae sus medidas de la nomenclatura
  assert.deepEqual([hk.d, hk.D, hk.B], [20, 26, 16]);
  assert.ok(hk.kg > 0);
  const mala = buscar(c, 'MALA');
  assert.deepEqual([mala.d, mala.D, mala.B, mala.kg], [0, 0, 0, 0]);
  assert.ok(consultados.includes('3205'));
  assert.ok(!consultados.includes('5205'));
  assert.ok(!consultados.includes('SPZ1000'), 'una banda no busca medidas ISO');
  assert.ok(!consultados.includes('UCP205'), 'una chumacera no busca medidas ISO');
  assert.ok(!consultados.includes('HK2016'), 'si trae medidas no se consulta');
  // La chumacera conserva su agujero, sin peso.
  const ch = buscar(c, 'UCP205');
  assert.deepEqual([ch.d, ch.D, ch.B, ch.kg], [25, 0, 0, 0]);
  assert.equal(pesoAproximadoKg({ d: 25, D: 52, B: 15 }, 'banda'), 0);
});

test('se recortan del final los valores vacios sin mover posiciones', () => {
  const c = exportarCatalogo([
    producto({ numeroDeParte: '6205', marca: 'SKF', tipo: 'Rodamiento rígido de bolas', existenciaTotal: 4 }),
    producto({ numeroDeParte: '6206', marca: 'SKF', tipo: 'Rodamiento rígido de bolas', existenciaTotal: 2, otrosNombres: ['6206-J7'] }),
  ], { fecha: FECHA });
  const precio = calcularPrecio({ precioDibsa: 100, marca: 'SKF' }).precioVenta;
  assert.deepEqual(c.cat[0], ['6205', 0, 0, precio, 0, 4]);
  assert.deepEqual(c.cat[1], ['6206', 0, 0, precio, 0, 2, 0, 0, 0, 0, [], 0, ['6206-J7']]);
});

test('lo mas pedido: la pieza con mas existencia en CDMX por regla; si falta, se rellena', () => {
  const b = 'Rodamiento rígido de bolas';
  const c = exportarCatalogo([
    producto({ numeroDeParte: '62052RSRC3', marca: 'FAG', tipo: b, existenciaLocal: 0, existenciaTotal: 5 }),
    producto({ numeroDeParte: '62052RSR', marca: 'FAG', tipo: b, existencias: { CDMX: 7 }, existenciaLocal: 7, existenciaTotal: 7 }),
    producto({ numeroDeParte: '62052RSRL038', marca: 'FAG', tipo: b, existencias: { CDMX: 9 }, existenciaLocal: 9, existenciaTotal: 9 }),
    producto({ numeroDeParte: '6203', marca: 'SKF', tipo: b, existenciaLocal: 1, existenciaTotal: 1 }),
    producto({ numeroDeParte: '6203-2Z', marca: 'SKF', tipo: b, existenciaLocal: 4, existenciaTotal: 4 }),
    producto({ numeroDeParte: '6203-2RS', marca: 'SKF', tipo: b, existenciaLocal: 4, existenciaTotal: 6 }),  // empate: la primera
    producto({ numeroDeParte: 'NK25/16', marca: 'INA', tipo: 'Rodamiento de agujas', existenciaLocal: 2, existenciaTotal: 2 }),
    producto({ numeroDeParte: '6310', marca: 'NSK', tipo: b, existenciaLocal: 50, existenciaTotal: 50 }),
    producto({ numeroDeParte: '6311', marca: 'NSK', tipo: b, existenciaLocal: 60, existenciaTotal: 60 }),
    producto({ numeroDeParte: 'NRA3', marca: 'INA', tipo: 'Agujas sueltas', existenciaLocal: 9000, existenciaTotal: 9000 }),
    producto({ numeroDeParte: '6312', marca: 'NSK', tipo: b, existenciaLocal: 0, existenciaTotal: 70 }),
    producto({ numeroDeParte: 'SPZ1000', marca: 'OPTIBELT', categoria: 'BANDA', existenciaLocal: 999, existenciaTotal: 999 }),
    ...['6000', '6001', '6002', '6003'].map((np, i) => producto({ numeroDeParte: np, marca: 'NTN', tipo: b, existenciaLocal: 10 + i, existenciaTotal: 10 + i })),
  ], { fecha: FECHA });
  const top = c.top.map((i) => c.cat[i][0]);
  assert.equal(top.length, 8);
  // 62052RSR y 62052RSRL038 son la misma pieza (equivalentes.ts): 7 + 9 en CDMX.
  assert.deepEqual(top.slice(0, 3), ['62052RSR', '6203-2RS', 'NK25/16']);
  assert.deepEqual(top.slice(3), ['6311', '6310', '6003', '6002', '6001']);
  assert.equal(new Set(c.top).size, 8);
});

test('determinista: mismo resultado sin importar el orden de entrada', () => {
  const productos = importarDibsa(CSV).productos;
  const a = JSON.stringify(exportarCatalogo(productos, { fecha: FECHA }));
  const b = JSON.stringify(exportarCatalogo([...productos].reverse(), { fecha: FECHA }));
  assert.equal(a, b);
});

test('medidas ISO: conos y tazas sueltos de TIMKEN no se leen como designacion ISO', () => {
  const taza = 'Taza de rodamiento de rodillos cónicos', cono = 'Cono de rodamiento de rodillos cónicos';
  const c = exportarCatalogo([
    producto({ numeroDeParte: '6220', marca: 'TIMKEN', tipo: taza, descripcion: 'TAZA TIMKEN', existenciaTotal: 1 }),
    producto({ numeroDeParte: '1220', marca: 'TIMKEN', tipo: taza, descripcion: 'TAZA TIMKEN', existenciaTotal: 1 }),
    producto({ numeroDeParte: '623', marca: 'TIMKEN', tipo: cono, descripcion: 'CONO TIMKEN', existenciaTotal: 1 }),
    producto({ numeroDeParte: '639', marca: 'TIMKEN', tipo: cono, descripcion: 'CONO TIMKEN', existenciaTotal: 1 }),
    producto({ numeroDeParte: '636', marca: 'TIMKEN', tipo: taza, descripcion: 'TAZA TIMKEN', existenciaTotal: 1 }),
    producto({ numeroDeParte: '23256', marca: 'TIMKEN', tipo: taza, descripcion: 'TAZA TIMKEN', existenciaTotal: 1 }),
    // Sin tipo de la nomenclatura: decide la descripcion.
    producto({ numeroDeParte: '30205', marca: 'TIMKEN', descripcion: 'CONO TIMKEN', existenciaTotal: 1 }),
    // Juego completo con designacion ISO: si lleva medidas.
    producto({ numeroDeParte: '30208M-90KM1', marca: 'TIMKEN', tipo: 'Juego de cono y taza', descripcion: 'TAZA Y CONO TIMKEN', existenciaTotal: 1 }),
    producto({ numeroDeParte: '30205', marca: 'FAG', tipo: 'Rodamiento de rodillos cónicos', existenciaTotal: 1 }),
  ], { fecha: FECHA, medidas: medidasIso, familia: familiaIso });
  for (const np of ['6220', '1220', '623', '639', '636', '23256']) {
    const r = buscar(c, np, 'TIMKEN');
    assert.deepEqual([r.d, r.D, r.B, r.kg], [0, 0, 0, 0], np);
  }
  assert.equal(buscar(c, '30205', 'TIMKEN').d, 0);
  assert.deepEqual(['d', 'D', 'B'].map((k) => buscar(c, '30208M-90KM1')[k as 'd']), [40, 80, 19.75]);
  assert.deepEqual(['d', 'D', 'B'].map((k) => buscar(c, '30205', 'FAG')[k as 'd']), [25, 52, 16.25]);
});

test('medidas ISO: si la familia de la designacion no es la del grupo, no se usan', () => {
  const c = exportarCatalogo([
    // Rodamiento de bolas (608-2RS) dentro de conicos: no recibe medidas.
    producto({ numeroDeParte: '6082RS', marca: 'NTN', tipo: 'Juego de cono y taza', existenciaTotal: 1 }),
    // Oscilante (2302-2RS) dentro de esfericos: tampoco.
    // (NKE: en FAG/INA la tabla de Schaeffler da las medidas reales de ese codigo exacto.)
    producto({ numeroDeParte: '23022RSTVH', marca: 'NKE', tipo: 'Rodamiento de rodillos esféricos', existenciaTotal: 1 }),
    producto({ numeroDeParte: '6082RS', marca: 'FAG', tipo: 'Rodamiento rígido de bolas', existenciaTotal: 1 }),
    producto({ numeroDeParte: '2205-2RS', marca: 'FAG', tipo: 'Rodamiento de bolas autoalineable', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'NK25/16', marca: 'INA', tipo: 'Rodamiento de agujas', existenciaTotal: 1 }),
  ], { fecha: FECHA, medidas: medidasIso, familia: familiaIso });
  assert.equal(buscar(c, '6082RS', 'NTN').d, 0);
  assert.equal(buscar(c, '23022RSTVH').d, 0);
  assert.equal(buscar(c, '6082RS', 'FAG').d, 8);
  assert.equal(buscar(c, '2205-2RS').d, 25);
  assert.equal(buscar(c, 'NK25/16').d, 25);
});

test('conceptos de cobro o servicio (flete, anticipo, cargo...) no se exportan', () => {
  const conceptos = [
    producto({ numeroDeParte: 'ENVIOFLETE', marca: 'INA', categoria: 'OTROS', descripcion: 'FLETE', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'FLETE', marca: 'SEW EURODRIVE', categoria: 'OTROS', descripcion: 'SF37DRS80S8 SEW EURODRIVE', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'FLETEFLETE', marca: 'FAG', categoria: 'OTROS', descripcion: 'FLETE Y OTROS', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'ANTICIPODELBIENOSERVICIO', marca: 'S/M', categoria: 'OTROS', descripcion: '.', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'CARGOPORORDENMINIMA', marca: 'TIMKEN', categoria: 'OTROS', descripcion: 'TIMKEN', existenciaTotal: 8 }),
    producto({ numeroDeParte: 'CARGODEENVIO', marca: 'SMITH', categoria: 'OTROS', descripcion: 'SMITH', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'GASTOSMISCELANEOS', marca: 'S/M', categoria: 'OTROS', descripcion: 'GASTOS S/M', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'OPTIME-DIGISERV-MONTH', marca: 'SCHAEFFLER', categoria: 'OTROS', descripcion: 'SERVICIO DIGITAL', existenciaTotal: 9 }),
    producto({ numeroDeParte: 'MANIOBRA-1', marca: 'S/M', categoria: 'OTROS', descripcion: 'MANIOBRA DE CARGA', existenciaTotal: 1 }),
  ];
  const piezas = [
    producto({ numeroDeParte: 'KITSERVICE', marca: 'OPTIBELT', categoria: 'OTROS', descripcion: 'OPTIBELT', existenciaTotal: 2 }),
    producto({ numeroDeParte: '6205', marca: 'SKF', tipo: 'Rodamiento rígido de bolas', existenciaTotal: 1 }),
  ];
  const c = exportarCatalogo([...conceptos, ...piezas], { fecha: FECHA });
  assert.deepEqual(c.cat.map((r) => r[0]).sort(), ['6205', 'KITSERVICE']);
});

test('bujes OPTIBELT (taper y QD): grupo buje y solo cotizar', () => {
  const c = exportarCatalogo([
    producto({ numeroDeParte: 'BUJE1210-30', marca: 'OPTIBELT', categoria: 'OTROS', descripcion: 'OPTIBELT', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'BUJESK-1', marca: 'OPTIBELT', categoria: 'OTROS', descripcion: 'OPTIBELT', existenciaTotal: 1 }),
    producto({ numeroDeParte: 'SPZ1000', marca: 'OPTIBELT', categoria: 'BANDA', descripcion: 'BANDA OPTIBELT', existenciaTotal: 1 }),
  ], { fecha: FECHA });
  for (const np of ['BUJE1210-30', 'BUJESK-1']) {
    const r = buscar(c, np);
    assert.deepEqual([r.grupo, r.tipo, r.cot, r.precio], ['buje', 'Buje', 1, 0], np);
  }
  assert.deepEqual([buscar(c, 'SPZ1000').grupo, buscar(c, 'SPZ1000').cot], ['banda', 0]);
});

// Precio de DIBSA que da ese precio de venta (sin IVA) con el factor de la marca.
const dibsaPara = (venta: number, marca: string) => venta * 1.001 / calcularPrecio({ precioDibsa: 1, marca }).precioVenta;
const ISO = { medidas: medidasIso, familia: familiaIso, estimadas: medidasEstimadas };

test('peso desconocido: se cotiza la pieza grande, no la cara (regla de la duena, 2026-12-11)', () => {
  const pieza = (numeroDeParte: string, marca: string, venta: number, extra: Partial<ProductoDibsa> = {}) =>
    producto({ numeroDeParte, marca, precioDibsa: dibsaPara(venta, marca), existenciaTotal: 1, ...extra });
  const c = exportarCatalogo([
    // a. Rodamientos: husillos de precision caros pero chicos se venden; un esferico de 480 mm se cotiza.
    pieza('HCB71908-E-T-P4S', 'FAG', 25_000, { tipo: 'Rodamiento de bolas de contacto angular' }),
    pieza('2MM9118WICRDUL', 'FAFNIR', 25_000, { tipo: 'Rodamiento de bolas de contacto angular' }),
    pieza('ZKLF30802Z2AP', 'INA', 45_000, { tipo: 'Rodamiento axial de bolas de contacto angular para husillo' }),
    pieza('23196CAMKE4', 'NSK', 10_000, { tipo: 'Rodamiento de rodillos esféricos' }),
    pieza('29256E1MB', 'FAG', 15_000, { tipo: 'Rodamiento axial de rodillos esféricos' }),
    pieza('QJ336N2MPA', 'FAG', 15_000, { tipo: 'Rodamiento de bolas de contacto de cuatro puntos' }),  // ~34 kg con tablas
    pieza('NN3026KSPW33', 'ISB', 80_000, { tipo: 'Rodamiento de rodillos cilíndricos de dos hileras' }), // ~6 kg
    // b. Chumaceras: por el agujero (110 mm o mas se cotiza).
    pieza('UCP324', 'SNR', 5_000, { tipo: 'Chumacera de pedestal', medidas: { agujeroMm: 120 } }),
    pieza('UCP320', 'ISB', 90_000, { tipo: 'Chumacera de pedestal', medidas: { agujeroMm: 100 } }),
    pieza('LOE226-N-BF-L', 'FAG', 20_000, { categoria: 'CHUMACERA', descripcion: 'CHUMACERA FAG' }),
    pieza('RAK111/16', 'FAFNIR', 70_000, { categoria: 'CHUMACERA', descripcion: 'CHUMACERA FAFNIR' }),
    // c. Conos y tazas TIMKEN en pulgadas: solo por precio, desde $60,000.
    pieza('HM237545', 'TIMKEN', 30_000, { tipo: 'Cono de rodamiento de rodillos cónicos' }),
    pieza('HH932132', 'TIMKEN', 70_000, { tipo: 'Cono de rodamiento de rodillos cónicos' }),
    pieza('OTRO-BARATO', 'SKF', 59_000, { categoria: 'OTROS', descripcion: 'OTRO SKF' }),
    pieza('OTRO-CARO', 'SKF', 61_000, { categoria: 'OTROS', descripcion: 'OTRO SKF' }),
    // d. Grupos ligeros: nunca, salvo cadena desde $60,000.
    pieza('RETEN-CARO', 'SKF', 200_000, { categoria: 'RETEN', descripcion: 'RETEN SKF' }),
    pieza('CADENA200-2C', 'TRANSLINK', 30_000, { categoria: 'CADENA', descripcion: 'CADENA', tipo: 'Cadena' }),
    pieza('CADENA240-3C', 'TRANSLINK', 61_000, { categoria: 'CADENA', descripcion: 'CADENA', tipo: 'Cadena' }),
    // e. Piezas largas (6 m), aunque sean de un grupo ligero o baratas.
    pieza('BAW40X6000', 'CROMSTEEL', 5_000, { categoria: 'OTROS', descripcion: 'GUIA LINEAL', tipo: 'Guía lineal' }),
    pieza('RBS-5010', 'KORTA', 23_000, { categoria: 'OTROS', descripcion: 'KORTA' }),                // no es un largo
    pieza('3872/3820', 'TIMKEN', 30_000, { categoria: 'OTROS', descripcion: 'TIMKEN' }),            // juego cono/taza
    // Con peso conocido no cambia; lo que solo se cotiza no lleva envio.
    pieza('6205', 'SKF', 70_000, { tipo: 'Rodamiento rígido de bolas' }),
    producto({ numeroDeParte: 'POLEA1', marca: 'SPEED', categoria: 'POLEA', descripcion: 'POLEA SPEED', precioDibsa: 1e6, existenciaTotal: 1 }),
  ], { fecha: FECHA, ...ISO });
  const kg = (np: string) => buscar(c, np).kg;
  assert.ok(buscar(c, 'HCB71908-E-T-P4S').precio >= 25_000);
  for (const np of ['HCB71908-E-T-P4S', '2MM9118WICRDUL', 'NN3026KSPW33', 'UCP320', 'RAK111/16',
    'HM237545', 'OTRO-BARATO', 'RETEN-CARO', 'CADENA200-2C', 'RBS-5010', '3872/3820', 'POLEA1']) {
    assert.equal(kg(np), 0, `${np} se vende normal`);
  }
  // El husillo INA ya trae su peso real de la tabla de Schaeffler (1.466 kg): se vende normal, con ese peso.
  assert.equal(kg('ZKLF30802Z2AP'), 1.466, 'ZKLF30802Z2AP se vende normal, con su peso real');
  // El axial FAG de 280 mm tambien trae peso real (19.03 kg, menos de 30): ya no queda por confirmar.
  assert.equal(kg('29256E1MB'), 19.03, '29256E1MB se vende con su peso real');
  // El soporte FAG LOE226 trae peso real (95 kg): se publica con ese peso, que ya lo deja fuera del envio gratis.
  assert.equal(kg('LOE226-N-BF-L'), 95, 'LOE226-N-BF-L lleva su peso real');
  assert.equal(kg('QJ336N2MPA'), 43.8, 'QJ336N2MPA lleva su peso real');
  for (const np of ['23196CAMKE4', 'UCP324', 'HH932132', 'OTRO-CARO',
    'CADENA240-3C', 'BAW40X6000']) {
    assert.equal(kg(np), -1, `${np} va con peso por confirmar`);
  }
  assert.equal(kg('6205'), 0.12);
  assert.equal(PRECIO_MINIMO_PESO_POR_CONFIRMAR, 60_000);
});

test('peso desconocido sin medidas ISO: solo decide el precio (desde $60,000)', () => {
  const c = exportarCatalogo([
    producto({ numeroDeParte: '23196CAMKE4', marca: 'NSK', tipo: 'Rodamiento de rodillos esféricos', precioDibsa: dibsaPara(10_000, 'NSK'), existenciaTotal: 1 }),
    producto({ numeroDeParte: 'HCB71908', marca: 'FAG', tipo: 'Rodamiento de bolas de contacto angular', precioDibsa: dibsaPara(61_000, 'FAG'), existenciaTotal: 1 }),
  ], { fecha: FECHA });
  assert.equal(buscar(c, '23196CAMKE4').kg, 0);
  assert.equal(buscar(c, 'HCB71908').kg, -1);
});

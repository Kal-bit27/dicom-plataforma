// Reglas de la duena del 2026-12-11:
// 1. Chrome Steel (CROMSTEEL) BAW25X6000 es la flecha INA W25H6LX6000: su
//    existencia se suma a la familia INA; solo se publica el codigo de INA.
// 2. Codigos FAG repetidos (6205-2RSR-L038 = 6205-2RSR-C07 = 6205-2RSR; XL
//    tampoco cuenta): una sola pieza con la existencia sumada.
// 3. Automotriz (LuK, Ruville, FAG/INA de solo cifras): sin descuento de DIBSA,
//    con la utilidad automotriz (20 %, no la general de 25 %); con nombre de tipo propio.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codigoUnificado, unirEquivalentes } from '../src/catalogo/equivalentes.ts';
import { exportarCatalogo, type CatalogoV2 } from '../src/catalogo/exportar.ts';
import { familiasInaDeCromsteel, sumarCromsteel } from '../src/catalogo/largos.ts';
import { esAutomotriz, factorDeProducto, utilidadDeProducto } from '../src/nucleo/automotriz.ts';
import { importarDibsa } from '../src/nucleo/importar-dibsa.ts';
import { calcularPrecio } from '../src/nucleo/precios.ts';
import { leerConfiguracionPagos } from '../src/pagos/configuracion-pagos.ts';
import { RepositorioEnMemoria } from '../src/pagos/pedidos.ts';
import { catalogoDesdeCsv } from '../src/pedidos/catalogo-servidor.ts';
import { manejarCrearPedido } from '../src/pedidos/crear-pedido.ts';

const CSV = `ID_PRODUCTO,MARCA,DESCRIPCION,PRECIO_UNITARIO,CDMX,MONTERREY,TOLUCA
W25H6LX6000,INA,FLECHA INA,11417.5,60,6,0
W25H6LX2103,INA,INA,2772.81,0,0,1
BAW25X6000,CROMSTEEL,GUIA LINEAL CROMSTEEL,10860.12,10,0,8
BAW25X1000,CROMSTEEL,GUIA LINEAL CROMSTEEL,686.33,0,2,0
WZ012LX6000,INA,FLECHA INA,7954.99,3,0,0
BAWZ3/4X6000,CROMSTEEL,GUIA LINEAL CROMSTEEL,7552.5,0,3,0
WZ104LX6000,INA,FLECHA INA,15100.91,0,0,0
BAWZ11/4X6000,CROMSTEEL,GUIA LINEAL CROMSTEEL,14336.87,5,0,0
WZ100LX6000,INA,FLECHA INA,11010.89,0,0,0
BAWZ1X6000,CROMSTEEL,GUIA LINEAL CROMSTEEL,10453.78,2,0,0
WZ014LX6000,INA,INA,9673.7,0,0,0
BAWZ7/8X6000,CROMSTEEL,GUIA LINEAL CROMSTEEL,9184.25,1,0,0
BAW99X6000,CROMSTEEL,GUIA LINEAL CROMSTEEL,50000,4,0,0
BAWRAZ25X6000,CROMSTEEL,GUIA LINEAL CROMSTEEL,20566.2,2,0,0
BAWZ15X6000,CROMSTEEL,GUIA LINEAL CROMSTEEL,3883.15,1,0,0
62052RSR,FAG,RODAMIENTO FAG,108.4,50,10,17
62052RSRL038,FAG,RODAMIENTO FAG,108.4,2000,700,80
62052RSRCO7,FAG,RODAMIENTO FAG,110,20,4,0
62052RSRC3,FAG,RODAMIENTO FAG,108.4,0,0,0
62052RSRL038C3,FAG,RODAMIENTO FAG,108.4,2000,199,0
62052RSRCO7C3,FAG,RODAMIENTO FAG,108.4,745,0,0
62052Z,FAG,RODAMIENTO FAG,93.09,5,0,0
62052RS,FAG,RODAMIENTO FAG,100,3,0,0
62062RSRL038,FAG,RODAMIENTO FAG,150,4,0,0
62062RSRCO7,FAG,RODAMIENTO FAG,160,0,4,0
63052ZL038,FAG,RODAMIENTO FAG,,9,0,0
63052Z,FAG,RODAMIENTO FAG,129.69,1,0,0
22214E1XL,FAG,RODAMIENTO FAG,1918.34,3,0,0
7207BMPUA,FAG,RODAMIENTO FAG,975.39,17,0,0
7207BXLMPUA,FAG,RODAMIENTO FAG,975.39,10,0,0
62052RSL038,NKE,RODAMIENTO NKE,90,1,0,0
62052RS,NKE,RODAMIENTO NKE,80,2,0,0
530033230,INA,INA,1603.75,57,0,0
531072910,INA,INA TENSOR,395.12,8,0,0
713644660,FAG,RODAMIENTO FAG,317.3,8,0,0
713015710,FAG,SOPORTE CARDAN FAG,562.57,40,0,0
102750,FAG,MAZA FAG,1880.6,15,0,0
643343200,LUK,REPSETLUK,14490.55,9,0,0
511032810,LUK,RODAMIENTO LUK,706.64,1,0,0
D17769006,RUVILLE,PASTILLA FRENO RUVILLE,359.8,2,0,0
51105,INA,RODAMIENTO INA,100,5,0,0
`;

const fecha = new Date('2026-12-08T17:42:17Z');
const exportar = () => exportarCatalogo(importarDibsa(CSV).productos, { fecha });
function renglon(c: CatalogoV2, parte: string, marca = 'INA') {
  const r = c.cat.find((x) => x[0] === parte && c.marcas[x[1] as number] === marca);
  if (!r) return null;
  return {
    precio: (r[3] as number | undefined) ?? 0, cdmx: (r[4] as number | undefined) ?? 0,
    total: (r[5] as number | undefined) ?? 0, tipo: c.tipos[r[2] as number],
    cot: (r[11] as number | undefined) ?? 0, otros: (r[12] as string[] | undefined) ?? [],
  };
}
const venta = (precioDibsa: number, marca: string) => calcularPrecio({ precioDibsa, marca }).precioVenta;
// Automotriz: DIBSA x 1.00 x 1.20.
const ventaSinDescuento = (precioDibsa: number) => calcularPrecio({ precioDibsa, marca: 'X', factor: 1, utilidad: 0.2 }).precioVenta;
const partes = (c: CatalogoV2, re: RegExp, marca = 'INA') => c.cat
  .filter((r) => c.marcas[r[1] as number] === marca).map((r) => r[0] as string).filter((p) => re.test(p)).sort();

// ---------- 1. Chrome Steel -> INA ----------

test('cromsteel: BAW<d>X<largo> es W<d>H6LX; BAWZ en pulgadas es WZ<pulgadas><dieciseisavos>', () => {
  assert.deepEqual(familiasInaDeCromsteel('BAW25X6000'), { prefijos: ['W25H6LX', 'W25LX'], largo: 6000 });
  assert.deepEqual(familiasInaDeCromsteel('BAWZ3/4X6000')?.prefijos[0], 'WZ012LX');
  assert.deepEqual(familiasInaDeCromsteel('BAWZ1X6000')?.prefijos[0], 'WZ100LX');
  assert.deepEqual(familiasInaDeCromsteel('BAWZ11/4X6000')?.prefijos[0], 'WZ104LX');
  assert.deepEqual(familiasInaDeCromsteel('BAWZ11/2X6000')?.prefijos[0], 'WZ108LX');
  assert.deepEqual(familiasInaDeCromsteel('BAWZ7/8X6000')?.prefijos[0], 'WZ014LX');
  assert.deepEqual(familiasInaDeCromsteel('BAWZ1/2X6000')?.prefijos[0], 'WZ008LX');
  // Formas que no se leen sin duda: fuera.
  for (const n of ['BAWZ15X6000', 'BAWZ38X6000', 'BAWZ9X6000', 'BAWZ6X6000', 'BAWZ11/16X6000', 'BAWRAZ25X6000', 'BAWRBZ31X6000']) {
    assert.equal(familiasInaDeCromsteel(n), null, n);
  }
});

test('cromsteel: su existencia se suma a la flecha INA (y a sus cortes); precio de INA; solo el codigo INA', () => {
  const c = exportar();
  // W25H6LX6000: INA 66 (CDMX 60, MTY 6) + CROMSTEEL 18 (CDMX 10, TOLUCA 8) = 84 barras.
  assert.deepEqual([renglon(c, 'W25H6LX6000')!.cdmx, renglon(c, 'W25H6LX6000')!.total], [70, 84]);
  // 1 m: 84 x 6 + BAW25X1000 (MTY 2) + W25H6LX2103 (TOLUCA 1) x 2 = 508.
  assert.deepEqual([renglon(c, 'W25H6LX1000')!.cdmx, renglon(c, 'W25H6LX1000')!.total], [420, 508]);
  assert.equal(renglon(c, 'W25H6LX2000')!.total, 84 * 3 + 1);
  assert.equal(renglon(c, 'W25H6LX3000')!.total, 84 * 2);
  for (const L of [1000, 2000, 3000, 6000]) {
    assert.equal(renglon(c, `W25H6LX${L}`)!.precio, venta(11417.5 / 6000 * L, 'INA'), `W25H6LX${L}`);
    assert.deepEqual(renglon(c, `W25H6LX${L}`)!.otros, []);
  }
  // Pulgadas: la familia INA sin existencia propia sale con la de CROMSTEEL.
  assert.equal(renglon(c, 'WZ012LX6000')!.total, 3 + 3);
  assert.equal(renglon(c, 'WZ104LX6000')!.total, 5);
  assert.equal(renglon(c, 'WZ104LX6000')!.precio, venta(15100.91, 'INA'));
  assert.equal(renglon(c, 'WZ100LX6000')!.total, 2);
  assert.equal(renglon(c, 'WZ014LX1000')!.total, 6);
  assert.ok(!c.marcas.includes('CROMSTEEL'));
  assert.ok(!c.cat.some((r) => /^BAW/.test(r[0] as string) || ((r[12] as string[] | undefined) ?? []).some((n) => /^BAW/.test(n))));
  // Sin familia INA en el archivo (W99) o forma que no se lee: no se publica.
  assert.deepEqual(partes(c, /^W99/), []);
  const r = sumarCromsteel(importarDibsa(CSV).productos);
  assert.deepEqual(r.sinFamilia, ['BAW99X6000']);
  assert.deepEqual(r.sinEquivalente, ['BAWRAZ25X6000', 'BAWZ15X6000']);
  assert.ok(r.sumados.some((x) => x.cromsteel === 'BAWZ3/4X6000' && x.ina === 'WZ012LX6000'));
});

// ---------- 2. Codigos FAG equivalentes ----------

test('codigo unificado: sin grasa (L038, CO7/C07/C7) ni X-life (XL); el juego interno y el sello se quedan', () => {
  const casos: [string, string][] = [
    ['62052RSRL038', '62052RSR'], ['62052RSRL038C3', '62052RSRC3'], ['62052RSRCO7', '62052RSR'],
    ['62052RSRCO7C3', '62052RSRC3'], ['62052RSRC07', '62052RSR'], ['62052RSRC7', '62052RSR'],
    ['6000C2HRSL038C3', '6000C2HRSC3'], ['62042RSL0038', '62042RS'], ['3212BDXLTVHL285', '3212BDTVH'],
    ['22214E1XL', '22214E1'], ['22214E1XLC3', '22214E1C3'], ['7207BXLMPUA', '7207BMPUA'],
    ['3206BDXL2ZTVH', '3206BD2ZTVH'], ['32009X-XL', '32009X'], ['32009XXL', '32009X'], ['NK19/20XL', 'NK19/20'],
    ['GE25XLKRRB', 'GE25KRRB'], ['FLCTE35-XL', 'FLCTE35'],
    // No son grasa ni X-life: no cambian.
    ['62052RSRC3', '62052RSRC3'], ['62052RSR', '62052RSR'], ['UCFL209-26', 'UCFL209-26'], ['SL182217', 'SL182217'],
    ['HC7018EDLRTP4SUL', 'HC7018EDLRTP4SUL'], ['T7FC070', 'T7FC070'], ['KL44649/44610', 'KL44649/44610'],
    ['6300B2ZL278C3SNZ1', '6300B2ZC3SNZ1'],
  ];
  for (const [antes, despues] of casos) assert.equal(codigoUnificado(antes), despues, antes);
});

test('fag: los equivalentes son una pieza con la existencia sumada por sucursal; C3 y otros sellos aparte', () => {
  const c = exportar();
  const r = renglon(c, '62052RSR', 'FAG')!;
  assert.equal(r.total, 77 + 2780 + 24);
  assert.equal(r.cdmx, 50 + 2000 + 20);
  // Precio del renglon con mas existencia (62052RSRL038, $108.40), no el del CO7 ($110).
  assert.equal(r.precio, venta(108.4, 'FAG'));
  assert.deepEqual(r.otros, ['62052RSRL038', '62052RSRCO7']);
  const c3 = renglon(c, '62052RSRC3', 'FAG')!;
  assert.equal(c3.total, 2199 + 745);
  assert.deepEqual(c3.otros, ['62052RSRL038C3', '62052RSRCO7C3']);
  assert.deepEqual(partes(c, /^62052/, 'FAG'), ['62052RS', '62052RSR', '62052RSRC3', '62052Z']);
  for (const n of ['62052RSRL038', '62052RSRCO7', '62052RSRL038C3', '62052RSRCO7C3']) assert.equal(renglon(c, n, 'FAG'), null, n);
  // Sin renglon con el codigo unificado: se publica con el; empate de existencia -> el mas caro.
  assert.deepEqual([renglon(c, '62062RSR', 'FAG')!.total, renglon(c, '62062RSR', 'FAG')!.precio], [8, venta(160, 'FAG')]);
  // El renglon con mas existencia no tiene precio: el precio sale de los que si tienen.
  assert.deepEqual([renglon(c, '63052Z', 'FAG')!.total, renglon(c, '63052Z', 'FAG')!.cot, renglon(c, '63052Z', 'FAG')!.precio],
    [10, 0, venta(129.69, 'FAG')]);
  // X-life.
  assert.deepEqual([renglon(c, '7207BMPUA', 'FAG')!.total, renglon(c, '7207BMPUA', 'FAG')!.otros], [27, ['7207BXLMPUA']]);
  // Un codigo sin repetido no cambia de nombre.
  assert.ok(renglon(c, '22214E1XL', 'FAG'));
  // Otra marca: no se une.
  assert.deepEqual(partes(c, /^62052/, 'NKE'), ['62052RS', '62052RSL038']);
  const { grupos } = unirEquivalentes(importarDibsa(CSV).productos);
  assert.deepEqual(grupos.map((g) => g.codigo).sort(), ['62052RSR', '62052RSRC3', '62062RSR', '63052Z', '7207BMPUA']);
});

// ---------- 3. Automotriz ----------

test('automotriz: LuK, Ruville y FAG/INA de solo cifras (6 o mas); los demas no', () => {
  for (const [marca, numeroDeParte] of [['INA', '530033230'], ['INA', '531072910'], ['FAG', '713644660'], ['FAG', '7131277100'],
    ['FAG', '102750'], ['LUK', '643343200'], ['LUK', 'ABC'], ['RUVILLE', 'D17769006'], ['Luk', '1']]) {
    assert.equal(esAutomotriz({ marca, numeroDeParte }), true, `${marca} ${numeroDeParte}`);
  }
  for (const [marca, numeroDeParte] of [['INA', '51105'], ['FAG', '22214'], ['FAG', '30205'], ['INA', '29041/2'],
    ['SKF', '530033230'], ['TIMKEN', '713644660'], ['INA', 'F-530033230'], ['FAG', '62052RSR']]) {
    assert.equal(esAutomotriz({ marca, numeroDeParte }), false, `${marca} ${numeroDeParte}`);
  }
  assert.equal(factorDeProducto({ marca: 'INA', numeroDeParte: '530033230' }), 1);
  assert.equal(factorDeProducto({ marca: 'INA', numeroDeParte: '51105' }), 0.7695);
  assert.equal(utilidadDeProducto({ marca: 'LUK', numeroDeParte: '643343200' }), 0.2);
  assert.equal(utilidadDeProducto({ marca: 'INA', numeroDeParte: '51105' }), 0.25);
});

test('automotriz: precio sin descuento con utilidad de 20 % y nombre de tipo; el grupo no cambia', () => {
  const c = exportar();
  const kit = renglon(c, '530033230')!;
  assert.equal(kit.precio, 1924.5);   // 1603.75 x 1.00 x 1.20
  assert.deepEqual(kit.tipo, ['otros', 'Kit de distribución']);
  assert.equal(renglon(c, '531072910')!.precio, ventaSinDescuento(395.12));
  assert.deepEqual(renglon(c, '531072910')!.tipo, ['otros', 'Refacción automotriz']);
  assert.equal(renglon(c, '713644660', 'FAG')!.precio, ventaSinDescuento(317.3));
  assert.deepEqual(renglon(c, '713015710', 'FAG')!.tipo, ['soporte', 'Refacción automotriz']);
  assert.equal(renglon(c, '713015710', 'FAG')!.precio, ventaSinDescuento(562.57));
  // Las mazas conservan el tipo que ya tenian.
  assert.deepEqual(renglon(c, '713644660', 'FAG')!.tipo, ['otros', 'Maza de rueda']);
  assert.deepEqual(renglon(c, '102750', 'FAG')!.tipo, ['otros', 'Maza de rueda']);
  assert.equal(renglon(c, '102750', 'FAG')!.precio, ventaSinDescuento(1880.6));
  assert.deepEqual(renglon(c, '643343200', 'LUK')!.tipo, ['otros', 'Kit de embrague']);
  assert.equal(renglon(c, '643343200', 'LUK')!.precio, ventaSinDescuento(14490.55));
  assert.deepEqual(renglon(c, '511032810', 'LUK')!.tipo[1], 'Refacción automotriz');
  assert.deepEqual(renglon(c, 'D17769006', 'RUVILLE')!.tipo[1], 'Refacción automotriz');
  // Industrial de la misma marca: con el factor de INA.
  assert.equal(renglon(c, '51105')!.precio, venta(100, 'INA'));
  assert.notEqual(renglon(c, '51105')!.tipo[1], 'Refacción automotriz');
});

// ---------- Pagina y servidor ----------

test('servidor: mismas piezas, precios y existencias que la pagina; acepta los otros nombres', async () => {
  const c = exportar();
  const s = catalogoDesdeCsv(CSV);
  for (const r of c.cat) {
    const marca = c.marcas[r[1] as number];
    const p = s.buscar(r[0] as string, marca);
    assert.equal(p?.numeroDeParte, r[0], String(r[0]));
    assert.equal(p?.precioVenta, (r[3] as number | undefined) ?? 0, String(r[0]));
    assert.equal(p?.existenciaTotal, (r[5] as number | undefined) ?? 0, String(r[0]));
  }
  // FAG unido: por el codigo unificado y por cada otro nombre, la misma pieza.
  const fag = s.buscar('62052RSR', 'FAG')!;
  assert.equal(fag.existenciaTotal, 2881);
  for (const n of ['62052RSRL038', '62052rsrco7']) assert.equal(s.buscar(n, 'FAG'), fag, n);
  assert.equal(s.buscar('62052RSRL038C3', 'FAG')?.numeroDeParte, '62052RSRC3');
  // Flecha con barras de CROMSTEEL: solo por el codigo INA.
  assert.deepEqual([s.buscar('W25H6LX6000', 'INA')?.existenciaTotal, s.buscar('W25H6LX6000', 'INA')?.precioVenta],
    [84, renglon(c, 'W25H6LX6000')!.precio]);
  assert.equal(s.buscar('BAW25X6000', 'INA'), null);
  assert.equal(s.buscar('BAW25X6000', 'CROMSTEEL'), null);
  // Kit automotriz INA: sin descuento, utilidad de 20 %.
  assert.deepEqual([s.buscar('530033230', 'INA')?.precioVenta, s.buscar('530033230', 'INA')?.costo], [1924.5, 1603.75]);

  // Pedido por otro nombre: se cobra al precio de la pieza unida y se guarda con su codigo.
  const config = leerConfiguracionPagos({ MP_ACCESS_TOKEN: 'TEST-token', MP_WEBHOOK_SECRET: 's', URL_SITIO: 'https://dicom.mx' });
  const repositorio = new RepositorioEnMemoria([]);
  const cuerpo = {
    cliente: { nombre: 'Juan Pérez', correo: 'juan@example.com', telefono: '55 1234 5678' },
    direccion: { calle: 'Av. Uno 1', colonia: 'Centro', ciudad: 'Ciudad de México', estado: 'CDMX', codigo_postal: '06000', referencias: '' },
    factura: null,
    renglones: [
      { numero_de_parte: '62052RSRL038', marca: 'FAG', cantidad: 2 },
      { numero_de_parte: '530033230', marca: 'INA', cantidad: 1 },
    ],
  };
  const res = await manejarCrearPedido(new Request('https://api.dicom.mx/api/pedidos', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo),
  }), { config, repositorio, catalogo: s });
  const datos = await res.json() as { folio: string; subtotal: number };
  assert.equal(res.status, 201, JSON.stringify(datos));
  assert.equal(datos.subtotal, Math.round((2 * fag.precioVenta + 1924.5) * 100) / 100);
  const pedido = await repositorio.buscarPorFolio(datos.folio);
  assert.deepEqual(pedido?.renglones.map((r) => r.numero_de_parte), ['62052RSR', '530033230']);
});

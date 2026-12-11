// Reglas de la duena del 2026-12-11: flechas y rieles INA solo en 1, 2, 3 y 6 m
// con precio por milimetro de la barra de 6 m; CROMSTEEL no se publica; carros
// de guia con guiones; piezas sin precio pero con existencia como "precio no
// disponible en linea" (cot = 2). La pagina y el servidor deben coincidir.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COT_SIN_PRECIO, exportarCatalogo, nombreDeCarro, type CatalogoV2 } from '../src/catalogo/exportar.ts';
import { aplicarLargos } from '../src/catalogo/largos.ts';
import { aplicarExistenciaIsb, importarDibsa } from '../src/nucleo/importar-dibsa.ts';
import { calcularPrecio } from '../src/nucleo/precios.ts';
import { leerConfiguracionPagos } from '../src/pagos/configuracion-pagos.ts';
import { RepositorioEnMemoria } from '../src/pagos/pedidos.ts';
import { catalogoDesdeCsv } from '../src/pedidos/catalogo-servidor.ts';
import { manejarCrearPedido } from '../src/pedidos/crear-pedido.ts';
import { LIMITE_PEDIDOS, LimitadorPorIp } from '../src/pedidos/limitador.ts';

const CSV = `ID_PRODUCTO,MARCA,DESCRIPCION,PRECIO_UNITARIO,CDMX,MONTERREY,TOLUCA
W20H6LX6000,INA,FLECHA INA,6000,2,1,0
W20H6LX1385,INA,INA,1533.87,0,0,0
W20H6LX2103,INA,INA,2772.81,0,0,1
W20H6LX3000,INA,INA,3500,1,0,0
W30H6LX6000,INA,FLECHA INA,12000,0,0,0
W30H6LX390,INA,FLECHA INA,500,0,0,0
W12H6LX2000,INA,FLECHA INA,1000,3,0,0
WZ104LX6000,INA,FLECHA INA,15100.91,0,4,0
W16SSH6LX3000,INA,INA,3248.29,2,0,0
TKVD30G3HJLX6000,INA,GUIA LINEAL INA,60000,1,0,0
TKVD30G3HJLX1000,INA,GUIA LINEAL INA,9875.13,0,0,4
TKVD25UG3HJ6000,INA,INA,64591.2,0,1,0
W20H6LX6000,SKF,OTRA PIEZA SKF,500,1,0,0
KWVE20G3V1,INA,CARRO INA,3000,5,0,0
KWVE35BSLG1V2,INA,INA,4000,1,0,0
KITKWVE15-B-4000,INA,INA,5000,1,0,0
BAW20X6000,CROMSTEEL,GUIA LINEAL CROMSTEEL,9000,3,0,0
SINPRECIO,SKF,RODAMIENTO SKF,0,2,0,0
SINPRECIOSINEXISTENCIA,SKF,RODAMIENTO SKF,,0,0,0
6205,SKF,RODAMIENTO SKF,100,5,0,0
`;

const fecha = new Date('2026-12-08T17:42:17Z');
const exportar = (csv = CSV) => exportarCatalogo(importarDibsa(csv).productos, { fecha });
function renglon(c: CatalogoV2, parte: string, marca = 'INA') {
  const r = c.cat.find((x) => x[0] === parte && c.marcas[x[1] as number] === marca);
  if (!r) return null;
  return {
    precio: (r[3] as number | undefined) ?? 0, cdmx: (r[4] as number | undefined) ?? 0,
    total: (r[5] as number | undefined) ?? 0, kg: (r[9] as number | undefined) ?? 0,
    tipo: c.tipos[r[2] as number], datos: ((r[10] as number[] | undefined) ?? []).map((i) => c.datos[i]),
    cot: (r[11] as number | undefined) ?? 0, otros: (r[12] as string[] | undefined) ?? [],
  };
}
const venta = (precioDibsa: number, marca = 'INA') => calcularPrecio({ precioDibsa, marca }).precioVenta;
const partes = (c: CatalogoV2, re: RegExp, marca = 'INA') => c.cat
  .filter((r) => c.marcas[r[1] as number] === marca).map((r) => r[0] as string).filter((p) => re.test(p)).sort();

test('flechas: solo 1, 2, 3 y 6 m; precio por milimetro de la barra de 6 m', () => {
  const c = exportar();
  assert.deepEqual(partes(c, /^W20H6LX/), ['W20H6LX1000', 'W20H6LX2000', 'W20H6LX3000', 'W20H6LX6000']);
  for (const L of [1000, 2000, 3000, 6000]) {
    const r = renglon(c, `W20H6LX${L}`)!;
    assert.equal(r.precio, venta(6000 / 6000 * L), `W20H6LX${L}`);
    assert.ok(Math.abs(r.precio - renglon(c, 'W20H6LX6000')!.precio * L / 6000) <= 0.01);
    assert.equal(r.tipo[0], 'lineal');
    assert.equal(r.tipo[1], 'Flecha lineal');
    assert.deepEqual(r.datos, ['Diámetro de 20 mm', `Largo de ${L / 1000} m`, 'Acero cromado']);
  }
  // La barra de 3 m de DIBSA ($3,500) no cuenta: el precio sale de la de 6 m.
  assert.equal(renglon(c, 'W20H6LX3000')!.precio, venta(3000));
});

test('flechas: existencia del largo = la propia + lo que se corta de barras mas largas, por sucursal', () => {
  const [p] = aplicarLargos(importarDibsa(CSV).productos).filter((x) => x.numeroDeParte === 'W20H6LX1000');
  // 6000 (CDMX 2, MTY 1) x 6 + 3000 (CDMX 1) x 3 + 2103 (TOLUCA 1) x 2 + 1385 (sin existencia) x 1
  assert.deepEqual([p.existencias.CDMX, p.existencias.MONTERREY, p.existencias.TOLUCA], [15, 6, 2]);
  // En la pagina se suman ademas las 3 barras de 6 m de BAW20X6000 (CROMSTEEL) en CDMX.
  const c = exportar();
  assert.deepEqual([renglon(c, 'W20H6LX1000')!.cdmx, renglon(c, 'W20H6LX1000')!.total], [15 + 18, 23 + 18]);
  assert.deepEqual([renglon(c, 'W20H6LX2000')!.cdmx, renglon(c, 'W20H6LX2000')!.total], [7 + 9, 11 + 9]);
  assert.deepEqual([renglon(c, 'W20H6LX3000')!.cdmx, renglon(c, 'W20H6LX3000')!.total], [5 + 6, 7 + 6]);
  assert.deepEqual([renglon(c, 'W20H6LX6000')!.cdmx, renglon(c, 'W20H6LX6000')!.total], [2 + 3, 3 + 3]);
});

test('flechas: familia sin existencia no sale; sin barra de 6 m la base es la mas larga; pulgadas e inoxidable', () => {
  const c = exportar();
  assert.deepEqual(partes(c, /^W30H6LX/), []);
  // Solo hay W12 de 2 m: base 2000; 3 y 6 m no se pueden cortar de ella.
  assert.deepEqual(partes(c, /^W12H6LX/), ['W12H6LX1000', 'W12H6LX2000']);
  assert.equal(renglon(c, 'W12H6LX1000')!.precio, venta(500));
  assert.equal(renglon(c, 'W12H6LX1000')!.total, 6);
  assert.deepEqual(renglon(c, 'WZ104LX1000')!.datos, ['Diámetro de 1 1/4" (31.75 mm)', 'Largo de 1 m', 'Acero cromado']);
  assert.equal(renglon(c, 'WZ104LX1000')!.precio, venta(15100.91 / 6));
  assert.deepEqual(partes(c, /^W16SSH6LX/), ['W16SSH6LX1000', 'W16SSH6LX2000', 'W16SSH6LX3000']);
  assert.ok(renglon(c, 'W16SSH6LX1000')!.datos.includes('Acero inoxidable'));
  // Otra marca con el mismo numero no es una flecha INA.
  assert.equal(renglon(c, 'W20H6LX6000', 'SKF')!.precio, venta(500, 'SKF'));
  assert.equal(renglon(c, 'W20H6LX1000', 'SKF'), null);
});

test('flechas: peso de barra de acero hasta 2 m; desde 3 m envio por cotizar', () => {
  const c = exportar();
  assert.equal(renglon(c, 'W20H6LX1000')!.kg, 2.47);   // 20^2 x 0.006165 x 1
  assert.equal(renglon(c, 'W20H6LX2000')!.kg, 4.93);
  assert.equal(renglon(c, 'W20H6LX3000')!.kg, -1);
  assert.equal(renglon(c, 'W20H6LX6000')!.kg, -1);
});

test('rieles TKVD: mismos largos y precio por milimetro; peso desconocido (envio por cotizar)', () => {
  const c = exportar();
  assert.deepEqual(partes(c, /^TKVD30/), ['TKVD30G3HJLX1000', 'TKVD30G3HJLX2000', 'TKVD30G3HJLX3000', 'TKVD30G3HJLX6000']);
  const r = renglon(c, 'TKVD30G3HJLX1000')!;
  assert.equal(r.precio, venta(10000));
  assert.equal(r.total, 4 + 6);
  assert.equal(r.kg, -1);
  assert.deepEqual(r.tipo, ['lineal', 'Guía lineal']);
  assert.deepEqual(r.datos, ['Largo de 1 m']);
  // Numero sin "LX": el largo tambien son las cifras del final.
  assert.deepEqual(partes(c, /^TKVD25/), ['TKVD25UG3HJ1000', 'TKVD25UG3HJ2000', 'TKVD25UG3HJ3000', 'TKVD25UG3HJ6000']);
});

test('CROMSTEEL no se publica ni se vende', () => {
  const c = exportar();
  assert.ok(!c.marcas.includes('CROMSTEEL'));
  assert.equal(catalogoDesdeCsv(CSV).buscar('BAW20X6000', 'CROMSTEEL'), null);
});

test('carros de guia: nombre con guiones; se encuentran y se piden tambien escritos juntos', () => {
  assert.equal(nombreDeCarro('KWVE20G3V1'), 'KWVE 20-G3-V1');
  assert.equal(nombreDeCarro('KWVE35BSLG1V2'), 'KWVE 35-BSL-G1-V2');
  assert.equal(nombreDeCarro('KWSE25HLG3V1'), 'KWSE 25-HL-G3-V1');
  assert.equal(nombreDeCarro('RWU25EG2V3'), 'RWU 25-E-G2-V3');
  assert.equal(nombreDeCarro('KITKWVE15-B-4000'), null);
  assert.equal(nombreDeCarro('RWU25E-HG2V3'), null);
  const c = exportar();
  assert.deepEqual(renglon(c, 'KWVE 20-G3-V1')!.otros, ['KWVE20G3V1']);
  assert.ok(renglon(c, 'KWVE 35-BSL-G1-V2'));
  assert.ok(renglon(c, 'KITKWVE15-B-4000'));
  assert.equal(renglon(c, 'KWVE20G3V1'), null);
  const s = catalogoDesdeCsv(CSV);
  for (const n of ['KWVE 20-G3-V1', 'KWVE20G3V1', 'kwve20g3v1']) {
    const p = s.buscar(n, 'INA');
    assert.equal(p?.numeroDeParte, 'KWVE 20-G3-V1', n);
    assert.equal(p?.precioVenta, renglon(c, 'KWVE 20-G3-V1')!.precio);
  }
});

test('sin precio: con existencia sale como cot 2 (precio 0); sin existencia no sale; el servidor no lo vende', async () => {
  const c = exportar();
  const r = renglon(c, 'SINPRECIO', 'SKF')!;
  assert.equal(r.cot, COT_SIN_PRECIO);
  assert.equal(r.precio, 0);
  assert.equal(r.kg, 0);
  assert.equal(renglon(c, 'SINPRECIOSINEXISTENCIA', 'SKF'), null);
  assert.ok(!c.top.some((i) => c.cat[i][0] === 'SINPRECIO'));
  const catalogo = catalogoDesdeCsv(CSV);
  assert.deepEqual([catalogo.buscar('SINPRECIO', 'SKF')?.soloCotizar, catalogo.buscar('SINPRECIO', 'SKF')?.precioVenta], [true, 0]);
  const config = leerConfiguracionPagos({ MP_ACCESS_TOKEN: 'TEST-token', MP_WEBHOOK_SECRET: 's', URL_SITIO: 'https://dicom.mx' });
  const deps = { config, repositorio: new RepositorioEnMemoria([]), catalogo, limitador: new LimitadorPorIp(LIMITE_PEDIDOS) };
  const cuerpo = {
    cliente: { nombre: 'Juan Pérez', correo: 'juan@example.com', telefono: '55 1234 5678' },
    direccion: { calle: 'Av. Uno 1', colonia: 'Centro', ciudad: 'Ciudad de México', estado: 'CDMX', codigo_postal: '06000', referencias: '' },
    factura: null,
    renglones: [{ numero_de_parte: 'SINPRECIO', marca: 'SKF', cantidad: 1 }],
  };
  const res = await manejarCrearPedido(new Request('https://api.dicom.mx/api/pedidos', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo),
  }), deps);
  assert.equal(res.status, 409);
  const datos = await res.json() as { renglones: { motivo: string }[] };
  assert.equal(datos.renglones[0].motivo, 'SOLO_COTIZAR');
});

test('solo en el archivo de ISB (sin precio de DIBSA): con existencia sale como cot 2; sin existencia no', () => {
  const dibsa = 'ID_PRODUCTO,MARCA,DESCRIPCION,PRECIO_UNITARIO,CDMX\n6305,ISB,RODAMIENTO ISB,80,0\n';
  const isb = 'ID_PRODUCTO,MARCA,DESCRIPCION,EXISTENCIA\n6305,ISB,RODAMIENTO,7\n29436J,ISB,RODAMIENTO AXIAL,5\n6310,ISB,RODAMIENTO,0\n';
  const { productos } = aplicarExistenciaIsb(importarDibsa(dibsa).productos, isb);
  const c = exportarCatalogo(productos, { fecha });
  assert.equal(renglon(c, '6305', 'ISB')!.precio, venta(80, 'ISB'));
  assert.deepEqual([renglon(c, '29436J', 'ISB')!.cot, renglon(c, '29436J', 'ISB')!.precio, renglon(c, '29436J', 'ISB')!.total], [2, 0, 5]);
  assert.equal(renglon(c, '6310', 'ISB'), null);
  const s = catalogoDesdeCsv(dibsa, isb);
  assert.equal(s.buscar('29436J', 'ISB')?.soloCotizar, true);
});

test('pagina y servidor: mismas piezas y mismos precios en flechas, rieles y carros', () => {
  const c = exportar();
  const s = catalogoDesdeCsv(CSV);
  const familias = /^(W20H6LX|W12H6LX|WZ104LX|TKVD30|KWVE)/;
  const publicadas = c.cat.filter((r) => c.marcas[r[1] as number] === 'INA' && familias.test(r[0] as string));
  assert.equal(publicadas.length, 4 + 2 + 4 + 4 + 2);
  for (const r of c.cat) {
    const marca = c.marcas[r[1] as number];
    const p = s.buscar(r[0] as string, marca);
    assert.equal(p?.numeroDeParte, r[0], String(r[0]));
    assert.equal(p?.precioVenta, (r[3] as number | undefined) ?? 0, String(r[0]));
    assert.equal(p?.soloCotizar, !!r[11], String(r[0]));
    assert.equal(p?.existenciaTotal, (r[5] as number | undefined) ?? 0, String(r[0]));
  }
  // Lo que la pagina no publica, el servidor no lo vende.
  for (const n of ['W20H6LX1385', 'W20H6LX2103', 'W30H6LX6000', 'W30H6LX1000', 'W12H6LX6000']) assert.equal(s.buscar(n, 'INA'), null, n);
});

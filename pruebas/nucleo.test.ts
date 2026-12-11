import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  avisoDeEntrega, avisoDeEnvio, COSTO_ENVIO_SIN_IVA, envioConIva, envioDelPedido, montosDelPedido, tiempoParaCorte,
} from '../src/nucleo/entrega.ts';
import { UTILIDAD_ES_PROVISIONAL, UTILIDAD_POR_DEFECTO } from '../src/nucleo/configuracion.ts';
import {
  aplicarExistenciaIsb, categoriaDe, claveDeBusqueda, importarDibsa, leerCsv, tocaSincronizar,
} from '../src/nucleo/importar-dibsa.ts';
import { calcularPrecio, factorDeMarca, utilidadDePedido } from '../src/nucleo/precios.ts';

// Mexico centro es UTC-6 todo el año.
const mx = (iso: string) => new Date(`${iso}-06:00`);
const VIERNES_10AM = mx('2026-11-13T10:00:00');
const VIERNES_3PM = mx('2026-11-13T15:00:00');
const SABADO_10AM = mx('2026-11-14T10:00:00');

test('factores por marca', () => {
  assert.equal(factorDeMarca('FAG'), 0.7695);
  assert.equal(factorDeMarca('ina'), 0.7695);
  assert.equal(factorDeMarca('Translink'), 0.9);
  assert.equal(factorDeMarca('MC  GILL'), 0.95);
  assert.equal(factorDeMarca('MARTIN'), 1.1);
  assert.equal(factorDeMarca('SKF'), 1);
  assert.equal(factorDeMarca('ISB'), 1);
  assert.equal(factorDeMarca('MARCA NUEVA'), 1);
});

test('costo con precios reales de DIBSA', () => {
  assert.equal(calcularPrecio({ precioDibsa: 102.99, marca: 'FAG', utilidad: 0 }).costo, 79.25);
  assert.equal(calcularPrecio({ precioDibsa: 45.77, marca: 'TRANSLINK', utilidad: 0 }).costo, 41.19);
  assert.equal(calcularPrecio({ precioDibsa: 200.35, marca: 'SKF', utilidad: 0 }).costo, 200.35);
});

test('precio de venta: costo + utilidad + envio, mas IVA', () => {
  const d = calcularPrecio({ precioDibsa: 100, marca: 'SKF', utilidad: 0.25, envioEstimado: 10 });
  assert.equal(d.costo, 100);
  assert.equal(d.precioVenta, 135);
  assert.equal(d.iva, 21.6);
  assert.equal(d.precioConIva, 156.6);
  assert.equal(d.utilidadPesos, 25);
});

test('utilidad por defecto: 25 % sobre el costo (definida por la duena)', () => {
  assert.equal(UTILIDAD_POR_DEFECTO, 0.25);
  assert.equal(UTILIDAD_ES_PROVISIONAL, false);
  const d = calcularPrecio({ precioDibsa: 108.40, marca: 'FAG' });
  assert.equal(d.costo, 83.41);
  assert.equal(d.precioVenta, 104.26);
});

test('no se permite vender bajo costo', () => {
  assert.throws(() => calcularPrecio({ precioDibsa: 100, marca: 'SKF', utilidad: -0.1 }));
  assert.throws(() => calcularPrecio({ precioDibsa: 0, marca: 'SKF' }));
});

test('utilidad de un pedido descuenta costo, envio y comision', () => {
  const precio = calcularPrecio({ precioDibsa: 100, marca: 'SKF', utilidad: 0.25, envioEstimado: 10 });
  const u = utilidadDePedido([{ cantidad: 2, precio }], 0.04);
  assert.equal(u.subtotal, 270);
  assert.equal(u.total, 313.2);
  assert.equal(u.comision, 12.53);
  assert.equal(u.utilidad, 37.47);
});

test('entrega: se envia hoy solo si CDMX cubre toda la cantidad', () => {
  const base = { marca: 'FAG', existenciaLocal: 1, existenciaTotal: 3, ahora: VIERNES_10AM };
  assert.equal(avisoDeEntrega({ ...base, cantidad: 1 }), 'ENVIA_HOY');
  assert.equal(avisoDeEntrega({ ...base, cantidad: 3 }), 'MAYOR_TIEMPO'); // 1 en CDMX + 2 en sucursal
  assert.equal(avisoDeEntrega({ ...base, cantidad: 4 }), 'SIN_EXISTENCIA');
  assert.equal(avisoDeEntrega({ ...base, existenciaLocal: 0, cantidad: 1 }), 'MAYOR_TIEMPO'); // solo Toluca
});

test('entrega: corte de las 2 pm y dias habiles', () => {
  const base = { marca: 'FAG', cantidad: 1, existenciaLocal: 5, existenciaTotal: 5 };
  assert.equal(avisoDeEntrega({ ...base, ahora: mx('2026-11-13T13:59:00') }), 'ENVIA_HOY');
  assert.equal(avisoDeEntrega({ ...base, ahora: mx('2026-11-13T14:00:00') }), 'ENVIA_SIGUIENTE_DIA');
  assert.equal(avisoDeEntrega({ ...base, ahora: VIERNES_3PM }), 'ENVIA_SIGUIENTE_DIA');
  assert.equal(avisoDeEntrega({ ...base, ahora: SABADO_10AM }), 'ENVIA_SIGUIENTE_DIA');
});

test('Martin siempre es consultar', () => {
  assert.equal(avisoDeEntrega({ marca: 'Martin', cantidad: 1, existenciaLocal: 9, existenciaTotal: 9, ahora: VIERNES_10AM }), 'CONSULTAR');
});

test('aviso de envio: gratis hasta 30 kg', () => {
  assert.equal(avisoDeEnvio(0.13), 'ENVIO_GRATIS');
  assert.equal(avisoDeEnvio(30), 'ENVIO_GRATIS');
  assert.equal(avisoDeEnvio(30.01), 'ENVIO_A_COTIZAR');
  assert.equal(avisoDeEnvio(null), 'PESO_POR_CONFIRMAR');
});

test('envio del pedido: limites de 2,000 MXN y 30 kg', () => {
  const uno = (precio: number, pesoKg?: number | null) => [{ precio, cantidad: 1, pesoKg }];
  const a = envioDelPedido(uno(1999.99));
  assert.equal(a.tipo, 'COBRADO');
  assert.equal(a.costo, 199);           // IVA incluido
  assert.equal(a.costoSinIva, 171.55);  // 199 / 1.16
  assert.equal(a.faltaParaGratis, 0.01);
  assert.ok(a.avance < 1 && a.avance > 0.99);
  const b = envioDelPedido(uno(2000));
  assert.deepEqual(b, { tipo: 'GRATIS', costo: 0, costoSinIva: 0, subtotal: 2000, faltaParaGratis: 0, avance: 1 });
  // cantidades multiplican; peso desconocido cuenta como ligero
  assert.equal(envioDelPedido([{ precio: 500, cantidad: 4, pesoKg: null }]).tipo, 'GRATIS');
  assert.equal(envioDelPedido(uno(2500, 30)).tipo, 'GRATIS');
  const c = envioDelPedido(uno(2500, 30.01));
  assert.deepEqual(c, { tipo: 'A_COTIZAR', costo: 0, costoSinIva: 0, subtotal: 2500, faltaParaGratis: 0, avance: 1 });
  assert.equal(envioDelPedido(uno(100, 31)).tipo, 'A_COTIZAR');
  assert.deepEqual(envioDelPedido([]), { tipo: 'COBRADO', costo: 0, costoSinIva: 0, subtotal: 0, faltaParaGratis: 2000, avance: 0 });
});

// Regla de la duena (2026-12-11): los $199 de envio ya traen IVA.
test('montos del pedido: el envio de $199 ya incluye IVA y la suma cuadra al centavo', () => {
  assert.equal(COSTO_ENVIO_SIN_IVA, 171.55);
  assert.equal(envioConIva(COSTO_ENVIO_SIN_IVA), 199);
  assert.equal(envioConIva(0), 0);
  // 250 x 1.16 = 290 + 199 = 489; IVA = 489 - 250 - 171.55 = 67.45
  assert.deepEqual(montosDelPedido(250, COSTO_ENVIO_SIN_IVA), { subtotal: 250, envio: 171.55, envioConIva: 199, iva: 67.45, total: 489 });
  // 1999.99 x 1.16 = 2319.99 + 199 = 2518.99
  const casi = montosDelPedido(1999.99, envioDelPedido([{ precio: 1999.99, cantidad: 1 }]).costoSinIva);
  assert.deepEqual(casi, { subtotal: 1999.99, envio: 171.55, envioConIva: 199, iva: 347.45, total: 2518.99 });
  // desde 2,000: envio gratis
  assert.deepEqual(montosDelPedido(2000, envioDelPedido([{ precio: 2000, cantidad: 1 }]).costoSinIva),
    { subtotal: 2000, envio: 0, envioConIva: 0, iva: 320, total: 2320 });
  for (const sub of [0.01, 5.15, 99.99, 250, 1234.57, 1999.99]) {
    const m = montosDelPedido(sub, COSTO_ENVIO_SIN_IVA);
    assert.equal(Math.round((m.subtotal + m.envio + m.iva) * 100) / 100, m.total, String(sub));
    assert.equal(Math.round((m.total - 199) * 100) / 100, Math.round(sub * 1.16 * 100) / 100, String(sub));
  }
});

test('envio del pedido: peso por confirmar (kg < 0) se cotiza', () => {
  assert.equal(envioDelPedido([{ precio: 25000, cantidad: 1, pesoKg: -1 }]).tipo, 'A_COTIZAR');
  assert.equal(envioDelPedido([{ precio: 100, cantidad: 1, pesoKg: 1 }, { precio: 25000, cantidad: 1, pesoKg: -1 }]).tipo, 'A_COTIZAR');
  assert.equal(avisoDeEnvio(-1), 'PESO_POR_CONFIRMAR');
});

test('cuenta regresiva del corte de envio', () => {
  // 2026-11-16 es lunes; Mexico centro es UTC-6 todo el año
  assert.deepEqual(tiempoParaCorte(new Date('2026-11-16T18:00:00Z')), { saleHoy: true, minutosRestantes: 120, siguienteSalida: 'HOY' });
  assert.deepEqual(tiempoParaCorte(new Date('2026-11-16T19:59:00Z')), { saleHoy: true, minutosRestantes: 1, siguienteSalida: 'HOY' });
  assert.deepEqual(tiempoParaCorte(new Date('2026-11-16T20:00:00Z')), { saleHoy: false, minutosRestantes: 0, siguienteSalida: 'SIGUIENTE_DIA_HABIL' });
  assert.equal(tiempoParaCorte(new Date('2026-11-14T18:00:00Z')).saleHoy, false); // sabado
  assert.equal(tiempoParaCorte(new Date('2026-11-15T18:00:00Z')).saleHoy, false); // domingo
  // 03:00 UTC del sabado sigue siendo viernes 21:00 en Mexico: ya paso el corte
  assert.equal(tiempoParaCorte(new Date('2026-11-14T03:00:00Z')).saleHoy, false);
});

test('busqueda tolera guiones y espacios', () => {
  assert.equal(claveDeBusqueda('6205-2RS'), '62052RS');
  assert.equal(claveDeBusqueda('6205 2rs'), '62052RS');
  assert.equal(claveDeBusqueda('NK30/20TN'), 'NK3020TN');
});

test('categoria deducida de la descripcion', () => {
  assert.equal(categoriaDe('RODAMIENTO FAG'), 'RODAMIENTO');
  assert.equal(categoriaDe('RETEN VITON ISB'), 'RETEN');
  assert.equal(categoriaDe('CHUMACERA INA'), 'CHUMACERA');
  assert.equal(categoriaDe('BANDA JASON'), 'BANDA');
  assert.equal(categoriaDe('CATARINA MARTIN'), 'CATARINA');
  assert.equal(categoriaDe('POLEA MARTIN'), 'POLEA');
  assert.equal(categoriaDe('MARTIN'), 'OTROS');
});

const CSV = `﻿"ID_PRODUCTO","MARCA","DESCRIPCION","PRECIO_UNITARIO","PU","CDMX","QUERETARO","SLP","PUEBLA","LEON","MONTERREY","TOLUCA","GUADALAJARA","TORREON","SALTILLO","VERACRUZ"
"62052RSR","FAG","RODAMIENTO FAG",102.99,"MXN 102.99",41,0,0,0,147,0,4,0,0,0,0
"MR36N","MC GILL","RODAMIENTO MC GILL",927.46,"MXN 927.46",0,0,1,0,0,0,0,1,0,0,0
"MR36N","MC GILL","MC GILL",927.46,"MXN 927.46",4,2,0,2,0,0,0,0,0,0,0
"60B20","MARTIN","CATARINA MARTIN",1117,"MXN 1,117.00",0,0,0,0,0,0,0,0,0,0,0
"160B19","MARTIN","MARTIN",13945,"MXN 13,945.00",0,0,0,0,0,0,0,0,0,0,0
"62052RS","ISB","RODAMIENTO ISB",47.88,"MXN 47.88",339,0,0,0,0,2,34,0,0,1,309
"MALO","FAG","RODAMIENTO FAG",0,"MXN 0.00",1,0,0,0,0,0,0,0,0,0,0
`;

test('lector de CSV respeta comas dentro de comillas', () => {
  const filas = leerCsv(CSV);
  assert.equal(filas.length, 7);
  assert.equal(filas[3].PU, 'MXN 1,117.00');
});

test('importacion de DIBSA', () => {
  const r = importarDibsa(CSV);
  assert.equal(r.renglonesLeidos, 7);
  // MALO viene sin precio (0): ya no se descarta; se conserva con precio 0
  // (con existencia se publica como "precio no disponible en linea").
  assert.equal(r.productos.length, 6);
  assert.equal(r.repetidosUnidos, 1);
  assert.equal(r.descartados.length, 0);
  assert.equal(r.productos.find((p) => p.numeroDeParte === 'MALO')!.precioDibsa, 0);

  const fag = r.productos.find((p) => p.numeroDeParte === '62052RSR')!;
  assert.equal(fag.existenciaLocal, 41);
  assert.equal(fag.existenciaTotal, 192);

  const mr = r.productos.find((p) => p.numeroDeParte === 'MR36N')!;
  assert.equal(mr.existencias.CDMX, 4);
  assert.equal(mr.existencias.SLP, 1);
  assert.equal(mr.existenciaTotal, 10);
  assert.equal(mr.descripcion, 'RODAMIENTO MC GILL');

  assert.equal(r.productos.find((p) => p.numeroDeParte === '60B20')!.publicar, true);
  assert.equal(r.productos.find((p) => p.numeroDeParte === '160B19')!.publicar, false);
  assert.equal(r.productos.find((p) => p.marca === 'ISB')!.existenciaDesdeInventarioPropio, true);
});

test('horario de actualizacion: lunes a viernes 9, 15 y 19 h; sabado 9 y 13 h', () => {
  assert.equal(tocaSincronizar(mx('2026-11-13T09:05:00')), true);
  assert.equal(tocaSincronizar(mx('2026-11-13T15:00:00')), true);
  assert.equal(tocaSincronizar(mx('2026-11-13T19:30:00')), true);
  assert.equal(tocaSincronizar(mx('2026-11-13T08:00:00')), false);
  assert.equal(tocaSincronizar(mx('2026-11-13T12:00:00')), false);
  assert.equal(tocaSincronizar(mx('2026-11-13T13:00:00')), false); // 13 h solo el sabado
  assert.equal(tocaSincronizar(mx('2026-11-13T16:00:00')), false);
  assert.equal(tocaSincronizar(mx('2026-11-14T09:00:00')), true);  // sabado
  assert.equal(tocaSincronizar(mx('2026-11-14T13:10:00')), true);  // sabado
  assert.equal(tocaSincronizar(mx('2026-11-14T15:00:00')), false); // sabado, despues de la 1
  assert.equal(tocaSincronizar(mx('2026-11-14T19:00:00')), false);
  assert.equal(tocaSincronizar(mx('2026-11-15T09:00:00')), false); // domingo
});

const CSV_ISB = `\ufeff"ID_PRODUCTO","MARCA","DESCRIPCION","PRECIO_UNITARIO","EXISTENCIA"
"UCP205","ISB","CHUMACERA PISO","      11.57 USD","      72.00"
"UCP205-16","ISB","CHUMACERA PISO","      11.57 USD","     433.00"
"6205-2RS","ISB","RODAMIENTO","       1.00 USD","      15.00"
"26X38X8TCFPM","ISB","VITON DOBLE LABIO","       2.33 USD","      30.00"
"NA49/22","ISB","AGUJAS","       9.00 USD","      20.00"
"NA4922","ISB","AGUJAS","       9.00 USD","      14.00"
"NA49 22","ISB","AGUJAS","       9.00 USD","      16.00"
"6206","ISB","RODAMIENTO","       1.00 USD","        .00"
"6207","OTP","RODAMIENTO","       1.00 USD","      99.00"
"9999","ISB","SOLO EN ISB","       1.00 USD","       5.00"
"9998","ISB","SOLO EN ISB","       1.00 USD","        .00"
`;
const CSV_DIBSA_ISB = `"ID_PRODUCTO","MARCA","DESCRIPCION","PRECIO_UNITARIO","PU","CDMX","QUERETARO","SLP","PUEBLA","LEON","MONTERREY","TOLUCA","GUADALAJARA","TORREON","SALTILLO","VERACRUZ"
"UCP205","ISB","CHUMACERA ISB",220.91,"",0,0,0,0,0,0,0,0,0,3,0
"UCP205-16","ISB","CHUMACERA ISB",220.91,"",0,0,0,1,0,0,0,0,0,0,0
"UCP205-16-J7","ISB","CHUMACERA ISB",220.91,"",0,0,0,0,0,0,0,0,0,0,0
"62052RS","ISB","RODAMIENTO ISB",47.88,"",339,0,0,0,0,2,34,0,0,1,309
"026X38X8TCFPM","ISB","RETEN VITON ISB",62.65,"",0,0,0,0,0,0,0,0,0,0,0
"NA49-22","ISB","RODAMIENTO ISB",100,"",0,0,0,0,0,0,0,0,0,0,0
"6206","ISB","RODAMIENTO ISB",50,"",8,0,0,0,0,0,0,0,0,0,0
"6207","ISB","RODAMIENTO ISB",50,"",8,0,0,0,0,0,0,0,0,0,0
"6208","ISB","RODAMIENTO ISB",50,"",8,0,0,0,0,0,0,0,0,0,0
"UCP205","NTN","CHUMACERA NTN",265.01,"",9,0,0,0,0,1,0,0,0,0,0
`;

test('existencia de ISB: sale de su archivo, toda en CDMX; el precio sigue siendo de DIBSA', () => {
  const { productos } = importarDibsa(CSV_DIBSA_ISB);
  const copia = JSON.stringify(productos);
  const r = aplicarExistenciaIsb(productos, CSV_ISB);
  assert.equal(JSON.stringify(productos), copia, 'no modifica la entrada');
  const p = (np: string, marca = 'ISB') => r.productos.find((x) => x.numeroDeParte === np && x.marca === marca)!;
  const existencia = (np: string, marca?: string) => [p(np, marca).existenciaLocal, p(np, marca).existenciaTotal];

  assert.deepEqual(existencia('UCP205'), [72, 72]);           // exacto; ignora Saltillo de DIBSA
  assert.equal(p('UCP205').existencias.CDMX, 72);
  assert.equal(p('UCP205').existencias.SALTILLO, 0);
  assert.equal(p('UCP205').precioDibsa, 220.91);
  assert.deepEqual(existencia('UCP205-16'), [433, 433]);      // otros nombres (J7) unidos
  assert.deepEqual(existencia('62052RS'), [15, 15]);          // por clave: 6205-2RS
  assert.deepEqual(existencia('026X38X8TCFPM'), [30, 30]);    // sin el cero a la izquierda
  assert.deepEqual(existencia('NA49-22'), [14, 14]);          // la clave junta NA4922 y NA49 22: la menor (NA49/22 no: la "/" separa cifras)
  assert.deepEqual(existencia('6206'), [0, 0]);               // en el archivo con .00
  assert.deepEqual(existencia('6207'), [0, 0]);               // solo esta como OTP: no cuenta
  assert.deepEqual(existencia('6208'), [0, 0]);               // no esta en el archivo
  assert.deepEqual(existencia('UCP205', 'NTN'), [9, 10]);     // otras marcas no cambian
  assert.ok(r.productos.filter((x) => x.marca === 'ISB').every((x) => x.existenciaDesdeInventarioPropio));

  assert.equal(r.numerosIsb, 10);
  assert.equal(r.conExistenciaDelArchivo, 6);
  assert.equal(r.sinRenglonIsb, 2);
  assert.equal(r.soloEnIsb, 3);                // 9999, 9998 y NA49/22
  assert.equal(r.soloEnIsbConExistencia, 2);
});

test('existencia de ISB: cantidades con separador de miles', () => {
  const dibsa = `"ID_PRODUCTO","MARCA","DESCRIPCION","PRECIO_UNITARIO","CDMX"
"62052RSC3","ISB","RODAMIENTO ISB",50,0
"6082Z","ISB","RODAMIENTO ISB",20,0
"6206","ISB","RODAMIENTO ISB",50,0
`;
  const isb = `"ID_PRODUCTO","MARCA","DESCRIPCION","PRECIO_UNITARIO","EXISTENCIA"
"62052RSC3","ISB","RODAMIENTO RIGIDO DE BOLAS","       2.64 USD","   1,723.00"
"6082Z","ISB","RODAMIENTO ISB","        .84 USD","   1,000.00"
"6206","ISB","RODAMIENTO ISB","        .84 USD","  12,345.00"
`;
  const r = aplicarExistenciaIsb(importarDibsa(dibsa).productos, isb);
  const total = (np: string) => r.productos.find((p) => p.numeroDeParte === np)!.existenciaTotal;
  assert.deepEqual([total('62052RSC3'), total('6082Z'), total('6206')], [1723, 1000, 12345]);
});

test('existencia de ISB: la "/" entre cifras separa piezas distintas', () => {
  const dibsa = `"ID_PRODUCTO","MARCA","DESCRIPCION","PRECIO_UNITARIO","CDMX"
"618/4SS","ISB","RODAMIENTO ISB",50,0
"6184SS","ISB","RODAMIENTO ISB",50,0
"619/5-2RS","ISB","RODAMIENTO ISB",50,0
"62/22","ISB","RODAMIENTO ISB",50,0
`;
  const isb = `"ID_PRODUCTO","MARCA","DESCRIPCION","PRECIO_UNITARIO","EXISTENCIA"
"6184SS","ISB","RODAMIENTO ISB","        .84 USD","       7.00"
"619/52RS","ISB","RODAMIENTO ISB","        .84 USD","       5.00"
"6222","ISB","RODAMIENTO ISB","        .84 USD","       9.00"
`;
  const r = aplicarExistenciaIsb(importarDibsa(dibsa).productos, isb);
  const total = (np: string) => r.productos.find((p) => p.numeroDeParte === np)!.existenciaTotal;
  assert.equal(total('618/4SS'), 0);      // no toma la de 6184SS
  assert.equal(total('6184SS'), 7);
  assert.equal(total('619/5-2RS'), 5);    // mismo numero con otro guion: si cruza
  assert.equal(total('62/22'), 0);        // 6222 es otra pieza
});

test('existencia de ISB: un archivo sin columnas o sin marca ISB se rechaza', () => {
  const { productos } = importarDibsa(CSV_DIBSA_ISB);
  assert.throws(() => aplicarExistenciaIsb(productos, '"ID_PRODUCTO","MARCA"\n"6205","ISB"\n'));
  assert.throws(() => aplicarExistenciaIsb(productos, '"ID_PRODUCTO","MARCA","EXISTENCIA"\n"6205","OTP","      3.00"\n'));
  assert.throws(() => aplicarExistenciaIsb(productos, ''));
});

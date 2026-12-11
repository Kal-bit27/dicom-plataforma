import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exportarCatalogo } from '../src/catalogo/exportar.ts';
import { familiaIso, medidasEstimadas, medidasIso } from '../src/catalogo/medidas-iso.ts';
import { importarDibsa, type ProductoDibsa } from '../src/nucleo/importar-dibsa.ts';
import { calcularPrecio } from '../src/nucleo/precios.ts';
import { leerConfiguracionPagos } from '../src/pagos/configuracion-pagos.ts';
import { crearPreferencia } from '../src/pagos/mercadopago.ts';
import { RepositorioEnMemoria, type Pedido } from '../src/pagos/pedidos.ts';
import { catalogoDesdeCsv, catalogoDesdeProductos } from '../src/pedidos/catalogo-servidor.ts';
import { ALFABETO_FOLIO, generarFolio, manejarCrearPedido } from '../src/pedidos/crear-pedido.ts';
import { LIMITE_PEDIDOS, LimitadorPorIp } from '../src/pedidos/limitador.ts';

const config = leerConfiguracionPagos({ MP_ACCESS_TOKEN: 'TEST-token', MP_WEBHOOK_SECRET: 's', URL_SITIO: 'https://dicom.mx' });

function producto(p: Partial<ProductoDibsa> & { numeroDeParte: string; marca: string }): ProductoDibsa {
  return {
    clave: p.numeroDeParte.toUpperCase().replace(/[^A-Z0-9]/g, ''),
    descripcion: `RODAMIENTO ${p.marca}`, categoria: 'RODAMIENTO', precioDibsa: 100,
    existencias: {}, existenciaLocal: 10, existenciaTotal: 10, existenciaDesdeInventarioPropio: false,
    soloConsulta: false, publicar: true, renglonesUnidos: 1, otrosNombres: [], datos: [],
    ...p,
  };
}

// SKF no tiene factor propio (1.0): costo 100, precio de venta 125 (+25 %).
const PRODUCTOS = [
  producto({ numeroDeParte: '6205-2RS', marca: 'SKF', existenciaTotal: 50 }),
  producto({ numeroDeParte: '6206', marca: 'SKF', existenciaLocal: 0, existenciaTotal: 3 }),
  // Esferico grande: unos 87 kg -> envio por cotizar.
  producto({
    numeroDeParte: '23240', marca: 'SKF', precioDibsa: 1000, tipo: 'Rodamiento de rodillos esféricos',
    medidas: { agujeroMm: 200, exteriorMm: 420, anchoMm: 138 },
  }),
  producto({ numeroDeParte: 'P-123', marca: 'MARTIN', soloConsulta: true, categoria: 'POLEA', descripcion: 'POLEA MARTIN' }),
  producto({ numeroDeParte: 'NO-PUBLICAR', marca: 'SKF', publicar: false }),
];
// Tablas de medidas presentes pero sin datos para estas piezas: el peso queda
// sin conocer y, si la pieza no es grande, se vende como ligera.
const SIN_TABLAS = { medidas: () => null, estimadas: () => null };
const catalogo = catalogoDesdeProductos(PRODUCTOS, SIN_TABLAS);

const CUERPO = {
  cliente: { nombre: 'Juan Pérez', correo: 'juan@example.com', telefono: '55 1234 5678' },
  direccion: { calle: 'Av. Uno 1', colonia: 'Centro', ciudad: 'Ciudad de México', estado: 'CDMX', codigo_postal: '06000', referencias: '' },
  factura: null,
  renglones: [{ numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 2 }],
};
type Cuerpo = typeof CUERPO & Record<string, unknown>;

const pedir = (cuerpo: unknown, init: RequestInit = {}) => new Request('https://api.dicom.mx/api/pedidos', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo), ...init,
});

function escenario(pedidos: Pedido[] = []) {
  const repositorio = new RepositorioEnMemoria(pedidos);
  // Limite propio por escenario: las pruebas no comparten la cuenta de IP del proceso.
  return { repositorio, deps: { config, repositorio, catalogo, limitador: new LimitadorPorIp(LIMITE_PEDIDOS) } };
}

async function crear(cuerpo: unknown) {
  const { repositorio, deps } = escenario();
  const r = await manejarCrearPedido(pedir(cuerpo), deps);
  const datos = await r.json() as Record<string, unknown>;
  const pedido = typeof datos.folio === 'string' ? await repositorio.buscarPorFolio(datos.folio) : null;
  return { r, datos, pedido };
}

const conRenglones = (renglones: unknown[]) => ({ ...CUERPO, renglones });

// ---------- catalogo del servidor ----------

test('catalogo: mismo precio y costo que el exportador; lo no publicado no entra', () => {
  const p = catalogo.buscar('6205-2rs', 'skf');
  const esperado = calcularPrecio({ precioDibsa: 100, marca: 'SKF' });
  assert.deepEqual(p, {
    numeroDeParte: '6205-2RS', marca: 'SKF', precioVenta: esperado.precioVenta, costo: esperado.costo,
    existenciaTotal: 50, existenciaLocal: 10, pesoKg: null, soloCotizar: false,
  });
  assert.equal(p?.precioVenta, 125);
  assert.equal(catalogo.buscar('NO-PUBLICAR', 'SKF'), null);
  assert.equal(catalogo.buscar('P-123', 'MARTIN')?.soloCotizar, true);
  assert.ok((catalogo.buscar('23240', 'SKF')?.pesoKg ?? 0) > 30);
  // Mismo precio que ve la pagina.
  const exportado = exportarCatalogo(PRODUCTOS, { fecha: new Date() });
  for (const r of exportado.cat) {
    const marca = exportado.marcas[(r[1] as number | undefined) ?? 0];
    assert.equal(catalogo.buscar(r[0] as string, marca)?.precioVenta, (r[3] as number | undefined) ?? 0, String(r[0]));
  }
});

test('catalogo desde los archivos: la existencia de ISB sale de su archivo', () => {
  const dibsa = 'ID_PRODUCTO,MARCA,DESCRIPCION,PRECIO_UNITARIO,CDMX,QUERETARO\n'
    + '6205-2RS,SKF,RODAMIENTO SKF,100,4,1\n'
    + '6305,ISB,RODAMIENTO ISB,80,0,0\n';
  const isb = 'ID_PRODUCTO,MARCA,EXISTENCIA\n6305,ISB,7\n';
  assert.equal(catalogoDesdeCsv(dibsa).buscar('6305', 'ISB')?.existenciaTotal, 0);
  const c = catalogoDesdeCsv(dibsa, isb);
  assert.equal(c.buscar('6305', 'ISB')?.existenciaTotal, 7);
  assert.equal(c.buscar('6205-2RS', 'SKF')?.existenciaTotal, 5);
  const { productos } = importarDibsa(dibsa);
  assert.equal(c.buscar('6305', 'ISB')?.precioVenta, calcularPrecio({ precioDibsa: 80, marca: 'ISB' }).precioVenta);
  assert.equal(productos.length, 2);
});

test('catalogo: pieza sin peso conocido y sin tamano legible desde $60,000 va con peso por confirmar; los conceptos de cobro no entran', () => {
  const c = catalogoDesdeProductos([
    producto({ numeroDeParte: 'CARO', marca: 'SKF', categoria: 'OTROS', descripcion: 'OTRO SKF', precioDibsa: 60000 }),
    producto({ numeroDeParte: 'MEDIO', marca: 'SKF', categoria: 'OTROS', descripcion: 'OTRO SKF', precioDibsa: 20000 }),
    producto({ numeroDeParte: 'BARATO', marca: 'SKF', categoria: 'OTROS', descripcion: 'OTRO SKF', precioDibsa: 100 }),
    producto({ numeroDeParte: 'ENVIOFLETE', marca: 'INA', categoria: 'OTROS', descripcion: 'FLETE' }),
    producto({ numeroDeParte: 'CARGOPORORDENMINIMA', marca: 'TIMKEN', categoria: 'OTROS', descripcion: 'TIMKEN' }),
  ], SIN_TABLAS);
  assert.equal(c.buscar('CARO', 'SKF')?.pesoKg, -1);
  assert.equal(c.buscar('MEDIO', 'SKF')?.pesoKg, null);   // $25,000: antes por confirmar, ahora se vende normal
  assert.equal(c.buscar('BARATO', 'SKF')?.pesoKg, null);
  assert.equal(c.buscar('ENVIOFLETE', 'INA'), null);
  assert.equal(c.buscar('CARGOPORORDENMINIMA', 'TIMKEN'), null);
});

test('catalogo del servidor: misma regla de tamano que el exportador', () => {
  const opciones = { medidas: medidasIso, familia: familiaIso, estimadas: medidasEstimadas };
  const c = catalogoDesdeProductos([
    producto({ numeroDeParte: '23196CAMKE4', marca: 'NSK', tipo: 'Rodamiento de rodillos esféricos', precioDibsa: 8000 }),
    producto({ numeroDeParte: 'HCB71908', marca: 'FAG', tipo: 'Rodamiento de bolas de contacto angular', precioDibsa: 26000 }),
  ], opciones);
  assert.equal(c.buscar('23196CAMKE4', 'NSK')?.pesoKg, -1);
  assert.equal(c.buscar('HCB71908', 'FAG')?.pesoKg, null);
  const pagina = exportarCatalogo([
    producto({ numeroDeParte: '23196CAMKE4', marca: 'NSK', tipo: 'Rodamiento de rodillos esféricos', precioDibsa: 8000 }),
  ], { fecha: new Date(), ...opciones });
  assert.equal(pagina.cat[0][9], -1);
});

test('pedido con pieza de peso por confirmar: envio por cotizar', async () => {
  const c = catalogoDesdeProductos([producto({ numeroDeParte: 'CARO', marca: 'SKF', categoria: 'OTROS', descripcion: 'OTRO SKF', precioDibsa: 60000 })]);
  const repositorio = new RepositorioEnMemoria([]);
  const r = await manejarCrearPedido(pedir(conRenglones([{ numero_de_parte: 'CARO', marca: 'SKF', cantidad: 1 }])), { config, repositorio, catalogo: c });
  const datos = await r.json() as Record<string, unknown>;
  assert.equal(r.status, 201, JSON.stringify(datos));
  const pedido = await repositorio.buscarPorFolio(datos.folio as string);
  assert.equal(pedido?.envio_por_cotizar, true);
  assert.equal(pedido?.envio, 0);
});

// ---------- montos (siempre del servidor) ----------

test('pedido menor a $2,000: envio de $199 con IVA incluido', async () => {
  const { r, datos, pedido } = await crear(CUERPO);
  assert.equal(r.status, 201);
  // 2 x 125 = 250; 250 x 1.16 = 290 + 199 = 489; envio sin IVA 171.55; IVA 489 - 250 - 171.55 = 67.45
  assert.deepEqual({ ...datos, folio: undefined }, {
    folio: undefined, subtotal: 250, envio: 171.55, envio_con_iva: 199, envio_por_cotizar: false, iva: 67.45, total: 489,
  });
  assert.match(String(datos.folio), new RegExp(`^D-[${ALFABETO_FOLIO}]{8}$`));
  assert.ok(pedido);
  assert.equal(pedido.estado, 'PENDIENTE_DE_PAGO');
  assert.equal(pedido.total, 489);
  assert.equal(pedido.envio, 171.55);
  assert.equal(pedido.iva, 67.45);
  assert.equal(pedido.costo_total, 200);
  assert.equal(pedido.utilidad, 50); // el envio no cuenta como ganancia
  assert.equal(pedido.telefono, '5512345678');
  assert.equal(pedido.factura, null);
  assert.deepEqual(pedido.renglones, [
    { numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 2, precio_unitario: 125, costo_unitario: 100 },
  ]);
  assert.deepEqual(pedido.direccion_envio, {
    calle: 'Av. Uno 1', colonia: 'Centro', ciudad: 'Ciudad de México', estado: 'CDMX', codigo_postal: '06000',
  });
});

test('pedido desde $2,000 antes de IVA: envio gratis', async () => {
  const { r, datos } = await crear(conRenglones([{ numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 16 }]));
  assert.equal(r.status, 201);
  assert.equal(datos.subtotal, 2000);
  assert.equal(datos.envio, 0);
  assert.equal(datos.envio_con_iva, 0);
  assert.equal(datos.envio_por_cotizar, false);
  assert.equal(datos.iva, 320);
  assert.equal(datos.total, 2320);
});

test('pieza de mas de 30 kg: envio por cotizar (0 en el total) y el pedido queda marcado', async () => {
  const { r, datos, pedido } = await crear(conRenglones([
    { numero_de_parte: '23240', marca: 'SKF', cantidad: 1 },
    { numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 1 },
  ]));
  assert.equal(r.status, 201);
  // 1250 + 125 = 1375; IVA 220; total 1595
  assert.deepEqual([datos.subtotal, datos.envio, datos.envio_por_cotizar, datos.iva, datos.total], [1375, 0, true, 220, 1595]);
  assert.equal(pedido?.envio_por_cotizar, true);
  assert.equal(pedido?.envio, 0);
});

test('la preferencia de Mercado Pago del pedido creado suma exactamente el total', async () => {
  const casos = [
    [{ numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 2 }],
    [{ numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 16 }],
    [{ numero_de_parte: '23240', marca: 'SKF', cantidad: 1 }],
    [{ numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 3 }, { numero_de_parte: '6206', marca: 'SKF', cantidad: 3 }],
  ];
  for (const renglones of casos) {
    const { pedido } = await crear(conRenglones(renglones));
    assert.ok(pedido);
    let cuerpo: { items: { title: string; unit_price: number; quantity: number }[] } | undefined;
    await crearPreferencia(pedido, config, (async (_url: string | URL, init?: RequestInit) => {
      cuerpo = JSON.parse(String(init?.body));
      return Response.json({ id: 'p', init_point: 'u' });
    }) as typeof fetch);
    const suma = Math.round(cuerpo!.items.reduce((s, a) => s + a.unit_price * a.quantity, 0) * 100) / 100;
    assert.equal(suma, pedido.total, JSON.stringify(renglones));
    const envio = cuerpo!.items.filter((a) => a.title === 'Envío');
    assert.deepEqual(envio.map((a) => [a.unit_price, a.quantity]), pedido.envio > 0 ? [[199, 1]] : []);
  }
});

test('el navegador no manda precios: los que lleguen se ignoran', async () => {
  const { r, datos, pedido } = await crear({
    ...CUERPO, subtotal: 1, envio: 0, iva: 0, total: 1,
    renglones: [{ numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 2, precio_unitario: 1, precio: 1, precioVenta: 1 }],
  });
  assert.equal(r.status, 201);
  assert.equal(datos.total, 489);
  assert.equal(pedido?.renglones[0].precio_unitario, 125);
});

test('la misma pieza dos veces se junta en un renglon', async () => {
  const { datos, pedido } = await crear(conRenglones([
    { numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 1 }, { numero_de_parte: '6205-2rs', marca: 'skf', cantidad: 1 },
  ]));
  assert.equal(datos.subtotal, 250);
  assert.equal(pedido?.renglones.length, 1);
  assert.equal(pedido?.renglones[0].cantidad, 2);
});

test('factura opcional: se guarda normalizada', async () => {
  const { r, pedido } = await crear({
    ...CUERPO, factura: { rfc: 'dic-010101-ab1', razon_social: 'Distribuidora SA de CV', regimen: '601', uso_cfdi: 'G03', codigo_postal: '06000' },
  });
  assert.equal(r.status, 201);
  assert.deepEqual(pedido?.factura, {
    rfc: 'DIC010101AB1', razon_social: 'Distribuidora SA de CV', regimen: '601', uso_cfdi: 'G03', codigo_postal: '06000',
  });
  const fisica = await crear({ ...CUERPO, factura: { rfc: 'PEJJ800101AB1', razon_social: 'Juan Pérez', codigo_postal: '06000' } });
  assert.equal(fisica.r.status, 201);
  assert.equal(fisica.pedido?.factura?.regimen, null);
});

test('telefono: acepta prefijo 52 y separadores', async () => {
  for (const telefono of ['+52 55 1234 5678', '525512345678', '(55) 1234-5678']) {
    const { r, pedido } = await crear({ ...CUERPO, cliente: { ...CUERPO.cliente, telefono } });
    assert.equal(r.status, 201, telefono);
    assert.equal(pedido?.telefono, '5512345678');
  }
});

// ---------- errores ----------

test('400: dice que dato falta o no es valido', async () => {
  const cliente = (c: Record<string, unknown>) => ({ ...CUERPO, cliente: { ...CUERPO.cliente, ...c } });
  const direccion = (d: Record<string, unknown>) => ({ ...CUERPO, direccion: { ...CUERPO.direccion, ...d } });
  const factura = (f: Record<string, unknown>) => ({
    ...CUERPO, factura: { rfc: 'DIC010101AB1', razon_social: 'Distribuidora', codigo_postal: '06000', ...f },
  });
  const pieza = (r: Record<string, unknown>) => conRenglones([{ numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 1, ...r }]);
  const casos: [unknown, string, RegExp][] = [
    [cliente({ nombre: '' }), 'cliente.nombre', /nombre/],
    [cliente({ nombre: undefined }), 'cliente.nombre', /nombre/],
    [{ ...CUERPO, cliente: undefined }, 'cliente.nombre', /nombre/],
    [cliente({ correo: 'juan@' }), 'cliente.correo', /correo/],
    [cliente({ correo: 'juan@example' }), 'cliente.correo', /correo/],
    [cliente({ correo: 'a@x.mx,b@y.mx' }), 'cliente.correo', /correo/],
    [cliente({ correo: 'juan perez@example.com' }), 'cliente.correo', /correo/],
    [cliente({ telefono: '12345' }), 'cliente.telefono', /10 dígitos/],
    [cliente({ telefono: '55123456789' }), 'cliente.telefono', /10 dígitos/],
    [cliente({ telefono: '' }), 'cliente.telefono', /teléfono/],
    [direccion({ calle: ' ' }), 'direccion.calle', /calle/],
    [direccion({ ciudad: '' }), 'direccion.ciudad', /ciudad/],
    [direccion({ estado: null }), 'direccion.estado', /estado/],
    [direccion({ codigo_postal: '6000' }), 'direccion.codigo_postal', /5 dígitos/],
    [direccion({ codigo_postal: 6000 }), 'direccion.codigo_postal', /código postal/],
    [direccion({ calle: 'x'.repeat(201) }), 'direccion.calle', /demasiado largo/],
    [factura({ rfc: 'XAXX01010' }), 'factura.rfc', /RFC/],
    [factura({ rfc: 'XAXX0101010000' }), 'factura.rfc', /RFC/],
    [factura({ razon_social: '' }), 'factura.razon_social', /razón social/],
    [factura({ codigo_postal: '123' }), 'factura.codigo_postal', /5 dígitos/],
    [{ ...CUERPO, factura: 'si' }, 'factura', /facturación/],
    [conRenglones([]), 'renglones', /vacío/],
    [{ ...CUERPO, renglones: undefined }, 'renglones', /vacío/],
    [conRenglones(Array.from({ length: 101 }, () => ({ numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 1 }))), 'renglones', /100/],
    [pieza({ cantidad: 0 }), 'renglones[0].cantidad', /entre 1 y 9999/],
    [pieza({ cantidad: 1.5 }), 'renglones[0].cantidad', /entero/],
    [pieza({ cantidad: 10000 }), 'renglones[0].cantidad', /9999/],
    [pieza({ cantidad: '2' }), 'renglones[0].cantidad', /entero/],
    [pieza({ numero_de_parte: '' }), 'renglones[0].numero_de_parte', /número de parte/],
    [pieza({ marca: undefined }), 'renglones[0].marca', /marca/],
    [conRenglones(['6205']), 'renglones[0]', /Pieza 1/],
    [[], '', /datos del pedido/],
  ];
  for (const [cuerpo, campo, mensaje] of casos) {
    const { r, datos } = await crear(cuerpo);
    assert.equal(r.status, 400, `${campo}: ${JSON.stringify(datos)}`);
    assert.equal(datos.campo, campo, JSON.stringify(datos));
    assert.match(String(datos.error), mensaje, campo);
  }
});

test('400 cuerpo que no es JSON, 413 cuerpo de mas de 100 KB, 405 otro metodo', async () => {
  const { repositorio, deps } = escenario();
  const noJson = await manejarCrearPedido(pedir(undefined, { body: '{"cliente":' }), deps);
  assert.equal(noJson.status, 400);
  const enorme = await manejarCrearPedido(pedir({ ...CUERPO, relleno: 'x'.repeat(101 * 1024) }), deps);
  assert.equal(enorme.status, 413);
  assert.match(((await enorme.json()) as { error: string }).error, /demasiado grande/);
  // sin content-length (cuerpo en partes)
  const partes = new ReadableStream({
    start(c) { for (let i = 0; i < 11; i++) c.enqueue(new Uint8Array(10 * 1024).fill(32)); c.close(); },
  });
  const sinLongitud = await manejarCrearPedido(new Request('https://api.dicom.mx/api/pedidos', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: partes, duplex: 'half',
  } as RequestInit), deps);
  assert.equal(sinLongitud.status, 413);
  const get = await manejarCrearPedido(new Request('https://api.dicom.mx/api/pedidos'), deps);
  assert.equal(get.status, 405);
  assert.equal(await repositorio.buscarPorFolio('x'), null);
});

test('409: sin existencia suficiente, inexistente, no publicada o solo cotizar; no se guarda nada', async () => {
  const { repositorio, deps } = escenario();
  let guardados = 0;
  const crearOriginal = repositorio.crear.bind(repositorio);
  repositorio.crear = async (p) => { guardados++; return crearOriginal(p); };
  const r = await manejarCrearPedido(pedir(conRenglones([
    { numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 1 },
    { numero_de_parte: '6206', marca: 'SKF', cantidad: 5 },
    { numero_de_parte: 'NO-EXISTE', marca: 'SKF', cantidad: 1 },
    { numero_de_parte: 'NO-PUBLICAR', marca: 'SKF', cantidad: 1 },
    { numero_de_parte: 'P-123', marca: 'MARTIN', cantidad: 1 },
  ])), deps);
  assert.equal(r.status, 409);
  const datos = await r.json() as { error: string; renglones: unknown[] };
  assert.match(datos.error, /disponibles/);
  assert.deepEqual(datos.renglones, [
    { numero_de_parte: '6206', marca: 'SKF', disponible: 3, motivo: 'SIN_EXISTENCIA' },
    { numero_de_parte: 'NO-EXISTE', marca: 'SKF', disponible: 0, motivo: 'NO_EXISTE' },
    { numero_de_parte: 'NO-PUBLICAR', marca: 'SKF', disponible: 0, motivo: 'NO_EXISTE' },
    { numero_de_parte: 'P-123', marca: 'MARTIN', disponible: 0, motivo: 'SOLO_COTIZAR' },
  ]);
  assert.equal(guardados, 0);
  // La misma pieza repetida cuenta junta contra la existencia.
  const repetida = await manejarCrearPedido(pedir(conRenglones([
    { numero_de_parte: '6206', marca: 'SKF', cantidad: 2 }, { numero_de_parte: '6206', marca: 'SKF', cantidad: 2 },
  ])), deps);
  assert.equal(repetida.status, 409);
  // Justo la existencia si se puede.
  const justa = await manejarCrearPedido(pedir(conRenglones([{ numero_de_parte: '6206', marca: 'SKF', cantidad: 3 }])), deps);
  assert.equal(justa.status, 201);
});

// ---------- CORS ----------

test('CORS: solo el origen de URL_SITIO, nunca "*"', async () => {
  const { deps } = escenario();
  const previa = await manejarCrearPedido(new Request('https://api.dicom.mx/api/pedidos', {
    method: 'OPTIONS', headers: { origin: 'https://dicom.mx', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
  }), deps);
  assert.equal(previa.status, 204);
  assert.equal(previa.headers.get('access-control-allow-origin'), 'https://dicom.mx');
  assert.match(previa.headers.get('access-control-allow-methods') ?? '', /POST/);
  assert.match(previa.headers.get('access-control-allow-headers') ?? '', /Content-Type/i);

  const permitido = await manejarCrearPedido(pedir(CUERPO, { headers: { origin: 'https://dicom.mx', 'content-type': 'application/json' } }), deps);
  assert.equal(permitido.status, 201);
  assert.equal(permitido.headers.get('access-control-allow-origin'), 'https://dicom.mx');
  assert.match(permitido.headers.get('vary') ?? '', /Origin/);
  // los errores tambien llevan el encabezado, para que la pagina pueda leer el mensaje
  const invalido = await manejarCrearPedido(pedir(conRenglones([]), { headers: { origin: 'https://dicom.mx', 'content-type': 'application/json' } }), deps);
  assert.equal(invalido.status, 400);
  assert.equal(invalido.headers.get('access-control-allow-origin'), 'https://dicom.mx');

  for (const origin of ['https://otro.com', 'http://dicom.mx', 'https://dicom.mx.otro.com']) {
    const previaAjena = await manejarCrearPedido(new Request('https://api.dicom.mx/api/pedidos', {
      method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST' },
    }), deps);
    assert.equal(previaAjena.headers.get('access-control-allow-origin'), null, origin);
    assert.equal(previaAjena.headers.get('access-control-allow-methods'), null, origin);
    const ajeno = await manejarCrearPedido(pedir(CUERPO, { headers: { origin, 'content-type': 'application/json' } }), deps);
    assert.equal(ajeno.headers.get('access-control-allow-origin'), null, origin);
  }
});

// ---------- folio ----------

test('folio: D- y 8 caracteres sin ambiguos; si ya existe se genera otro', async () => {
  for (let i = 0; i < 2000; i++) assert.match(generarFolio(), /^D-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/);
  const existente = { folio: 'D-AAAAAAAA' } as Pedido;
  const { repositorio, deps } = escenario([existente]);
  const folios = ['D-AAAAAAAA', 'D-BBBBBBBB'];
  const r = await manejarCrearPedido(pedir(CUERPO), { ...deps, generarFolio: () => folios.shift()! });
  assert.equal(r.status, 201);
  assert.equal(((await r.json()) as { folio: string }).folio, 'D-BBBBBBBB');
  assert.equal((await repositorio.buscarPorFolio('D-AAAAAAAA'))?.nombre, undefined); // el anterior no se toca
  assert.equal((await repositorio.buscarPorFolio('D-BBBBBBBB'))?.nombre, 'Juan Pérez');
});

test('folio: si nunca hay uno libre o falla la base de datos -> 500 sin detalles internos', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { deps } = escenario([{ folio: 'D-AAAAAAAA' } as Pedido]);
  const siempreIgual = await manejarCrearPedido(pedir(CUERPO), { ...deps, generarFolio: () => 'D-AAAAAAAA' });
  assert.equal(siempreIgual.status, 500);
  const caida = await manejarCrearPedido(pedir(CUERPO), {
    ...deps, repositorio: { ...deps.repositorio, crear: async () => { throw new Error('conexión rechazada'); } } as never,
  });
  assert.equal(caida.status, 500);
  assert.doesNotMatch(JSON.stringify(await caida.json()), /conexión/);
});

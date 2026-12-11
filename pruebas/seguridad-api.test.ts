// Hallazgos de la revision de seguridad de /api/pedidos, /api/pagos/crear y el webhook.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import type { ProductoDibsa } from '../src/nucleo/importar-dibsa.ts';
import { leerCuerpoNode } from '../src/pagos/adaptador-node.ts';
import { leerConfiguracionPagos } from '../src/pagos/configuracion-pagos.ts';
import type { Correo } from '../src/pagos/correo.ts';
import { manejarCrearPago } from '../src/pagos/crear-pago.ts';
import { RepositorioEnMemoria, type Pedido } from '../src/pagos/pedidos.ts';
import { manejarWebhook } from '../src/pagos/webhook.ts';
import { catalogoDesdeProductos } from '../src/pedidos/catalogo-servidor.ts';
import { manejarCrearPedido } from '../src/pedidos/crear-pedido.ts';
import { ipDelCliente, LIMITE_CREAR_PAGO, LIMITE_PEDIDOS, LimitadorPorIp } from '../src/pedidos/limitador.ts';

const SECRETO = 'secreto-de-prueba';
const config = leerConfiguracionPagos({
  MP_ACCESS_TOKEN: 'TEST-token', MP_WEBHOOK_SECRET: SECRETO, URL_SITIO: 'https://dicom.mx/',
  CORREO_PEDIDOS: 'pedidos@dicom.mx', RESEND_API_KEY: 're_x', CORREO_REMITENTE: 'DICOM <pedidos@dicom.mx>',
});
const HORA = 60 * 60 * 1000;

function producto(p: Partial<ProductoDibsa> & { numeroDeParte: string; marca: string }): ProductoDibsa {
  return {
    clave: p.numeroDeParte.toUpperCase().replace(/[^A-Z0-9]/g, ''),
    descripcion: `RODAMIENTO ${p.marca}`, categoria: 'RODAMIENTO', precioDibsa: 100,
    existencias: {}, existenciaLocal: 10, existenciaTotal: 1000, existenciaDesdeInventarioPropio: false,
    soloConsulta: false, publicar: true, renglonesUnidos: 1, otrosNombres: [], datos: [],
    ...p,
  };
}
const SIN_TABLAS = { medidas: () => null, estimadas: () => null };
const catalogo = catalogoDesdeProductos([producto({ numeroDeParte: '6205-2RS', marca: 'SKF' })], SIN_TABLAS);

const CUERPO = {
  cliente: { nombre: 'Juan Pérez', correo: 'juan@example.com', telefono: '5512345678' },
  direccion: { calle: 'Av. Uno 1', ciudad: 'CDMX', estado: 'CDMX', codigo_postal: '06000' },
  renglones: [{ numero_de_parte: '6205-2RS', marca: 'SKF', cantidad: 1 }],
};

const pedirPedido = (headers: Record<string, string>, cuerpo: unknown = CUERPO) =>
  new Request('https://api.dicom.mx/api/pedidos', { method: 'POST', headers, body: JSON.stringify(cuerpo) });
const pedirPago = (headers: Record<string, string>, body: BodyInit = JSON.stringify({ folio: 'PRUEBA-0001' })) =>
  new Request('https://api.dicom.mx/api/pagos/crear', { method: 'POST', headers, body });
const JSON_CT = { 'content-type': 'application/json' };

const pedidoBase = (cambios: Partial<Pedido> = {}): Pedido => ({
  folio: 'PRUEBA-0001', nombre: 'Juan Pérez', correo: 'juan@example.com', telefono: '5512345678',
  direccion_envio: { calle: 'Av. Uno 1', ciudad: 'CDMX', estado: 'CDMX', codigo_postal: '06000' },
  estado: 'PENDIENTE_DE_PAGO', creado: new Date(), subtotal: 300, envio: 0, envio_por_cotizar: false, iva: 48, total: 348,
  costo_total: 250, utilidad: 50, factura: null,
  pago_id: null, pago_estado: null, pago_neto: null, pagado: null, aviso_enviado: null,
  renglones: [{ numero_de_parte: '6205-2RSR', marca: 'FAG', cantidad: 2, precio_unitario: 150 }],
  ...cambios,
});

function fetchMp(respuesta: () => Response) {
  const llamadas: string[] = [];
  const fn = (async (url: string | URL) => {
    llamadas.push(String(url));
    if (String(url).startsWith('https://api.mercadopago.com/')) return respuesta();
    throw new Error(`Red no permitida en pruebas: ${url}`);
  }) as typeof fetch;
  return { fn, llamadas };
}
const preferencia = () => Response.json({ id: 'p', init_point: 'https://mp/pagar' });

function depsPedido(extra: Record<string, unknown> = {}) {
  const repositorio = new RepositorioEnMemoria();
  let guardados = 0;
  const crear = repositorio.crear.bind(repositorio);
  repositorio.crear = async (p) => { guardados++; return crear(p); };
  return {
    repositorio, guardados: () => guardados,
    deps: { config, repositorio, catalogo, limitador: new LimitadorPorIp(LIMITE_PEDIDOS), ...extra },
  };
}

function depsPago(pedido: Pedido = pedidoBase(), extra: Record<string, unknown> = {}) {
  const { fn, llamadas } = fetchMp(preferencia);
  return {
    llamadas,
    deps: {
      config, repositorio: new RepositorioEnMemoria([pedido]), fetchFn: fn,
      limitador: new LimitadorPorIp(LIMITE_CREAR_PAGO), ...extra,
    },
  };
}

// ---------- 1. pedidos y pagos desde otro sitio ----------

test('pedido desde otro sitio: text/plain -> 415, Origin ajeno -> 403; no se guarda nada', async () => {
  const { deps, guardados } = depsPedido();
  const textoPlano = await manejarCrearPedido(pedirPedido({ 'content-type': 'text/plain', origin: 'https://malo.com' }), deps);
  assert.notEqual(textoPlano.status, 201);
  assert.ok([403, 415].includes(textoPlano.status), String(textoPlano.status));
  assert.equal((await manejarCrearPedido(pedirPedido({ 'content-type': 'text/plain' }), deps)).status, 415);
  assert.equal((await manejarCrearPedido(pedirPedido({ 'content-type': 'application/x-www-form-urlencoded' }), deps)).status, 415);
  for (const origin of ['https://malo.com', 'http://dicom.mx', 'https://dicom.mx.malo.com', 'null']) {
    const r = await manejarCrearPedido(pedirPedido({ ...JSON_CT, origin }), deps);
    assert.equal(r.status, 403, origin);
    assert.equal(r.headers.get('access-control-allow-origin'), null, origin);
  }
  assert.equal(guardados(), 0);
  // Sin Origin (servidor a servidor) y desde el sitio si se permite; el charset no estorba.
  assert.equal((await manejarCrearPedido(pedirPedido({ 'content-type': 'application/json; charset=utf-8' }), deps)).status, 201);
  assert.equal((await manejarCrearPedido(pedirPedido({ ...JSON_CT, origin: 'https://dicom.mx' }), deps)).status, 201);
});

test('crear pago desde otro sitio: text/plain -> 415, Origin ajeno -> 403; no se llama a Mercado Pago', async () => {
  const { deps, llamadas } = depsPago();
  assert.equal((await manejarCrearPago(pedirPago({ 'content-type': 'text/plain' }), deps)).status, 415);
  assert.equal((await manejarCrearPago(pedirPago({ 'content-type': 'text/plain', origin: 'https://malo.com' }), deps)).status !== 200, true);
  assert.equal((await manejarCrearPago(pedirPago({ ...JSON_CT, origin: 'https://malo.com' }), deps)).status, 403);
  assert.equal(llamadas.length, 0);
  assert.equal((await manejarCrearPago(pedirPago(JSON_CT), deps)).status, 200);
  assert.equal((await manejarCrearPago(pedirPago({ ...JSON_CT, origin: 'https://dicom.mx' }), deps)).status, 200);
});

// ---------- 2. tope del cuerpo ----------

test('crear pago: cuerpo de mas de 1 KB -> 413, con o sin content-length', async () => {
  const { deps, llamadas } = depsPago();
  const grande = JSON.stringify({ folio: 'PRUEBA-0001', relleno: 'x'.repeat(2048) });
  assert.equal((await manejarCrearPago(pedirPago(JSON_CT, grande), deps)).status, 413);
  const partes = new ReadableStream({
    start(c) { for (let i = 0; i < 4; i++) c.enqueue(new TextEncoder().encode(' '.repeat(512))); c.close(); },
  });
  const enPartes = await manejarCrearPago(new Request('https://api.dicom.mx/api/pagos/crear', {
    method: 'POST', headers: JSON_CT, body: partes, duplex: 'half',
  } as RequestInit), deps);
  assert.equal(enPartes.status, 413);
  assert.equal(llamadas.length, 0);
});

function peticionNode(trozos: number, tamano: number, headers: Record<string, string> = {}) {
  let leidos = 0;
  const flujo = Readable.from((function* () {
    for (let i = 0; i < trozos; i++) { leidos++; yield Buffer.alloc(tamano, 120); }
  })(), { objectMode: false });
  return { req: Object.assign(flujo, { headers }), leidos: () => leidos };
}

test('adaptador node: rechaza por content-length sin leer y deja de leer al pasar el tope', async () => {
  const declarado = peticionNode(10, 1024, { 'content-length': String(200 * 1024) });
  assert.equal(await leerCuerpoNode(declarado.req, 100 * 1024), null);
  assert.equal(declarado.leidos(), 0);

  const sinLongitud = peticionNode(10_000, 1024);   // 10 MB en trozos de 1 KB
  assert.equal(await leerCuerpoNode(sinLongitud.req, 100 * 1024), null);
  assert.ok(sinLongitud.leidos() < 200, `leyó ${sinLongitud.leidos()} KB`);

  const chico = peticionNode(3, 10);
  assert.equal((await leerCuerpoNode(chico.req, 100 * 1024))?.length, 30);
});

// ---------- 3. limite por IP ----------

test('limite: 10 pedidos por IP en 10 minutos -> 429 con Retry-After; otra IP sigue', async () => {
  let ahora = 1_000_000;
  const limitador = new LimitadorPorIp({ ...LIMITE_PEDIDOS, ahora: () => ahora });
  const { deps } = depsPedido({ limitador });
  const desde = (ip: string) => pedirPedido({ ...JSON_CT, 'x-forwarded-for': `${ip}, 10.0.0.1` });
  for (let i = 0; i < 10; i++) assert.equal((await manejarCrearPedido(desde('1.1.1.1'), deps)).status, 201, `pedido ${i + 1}`);
  const bloqueado = await manejarCrearPedido(desde('1.1.1.1'), deps);
  assert.equal(bloqueado.status, 429);
  assert.equal(bloqueado.headers.get('retry-after'), '600');
  assert.match(((await bloqueado.json()) as { error: string }).error, /Demasiadas solicitudes/);
  assert.equal((await manejarCrearPedido(desde('2.2.2.2'), deps)).status, 201);
  ahora += 10 * 60 * 1000 + 1;
  assert.equal((await manejarCrearPedido(desde('1.1.1.1'), deps)).status, 201);
});

test('limite: sin x-forwarded-for cuenta la IP del socket que pasa el adaptador', async () => {
  const { deps } = depsPedido({ ipSocket: '9.9.9.9' });
  const sinXff = () => pedirPedido(JSON_CT);
  for (let i = 0; i < 10; i++) assert.equal((await manejarCrearPedido(sinXff(), deps)).status, 201);
  assert.equal((await manejarCrearPedido(sinXff(), deps)).status, 429);
  assert.equal((await manejarCrearPedido(sinXff(), { ...deps, ipSocket: '8.8.8.8' })).status, 201);
  assert.equal(ipDelCliente(new Request('https://x/', { headers: { 'x-forwarded-for': ' 3.3.3.3 , 4.4.4.4' } }), '5.5.5.5'), '3.3.3.3');
  assert.equal(ipDelCliente(new Request('https://x/'), '5.5.5.5'), '5.5.5.5');
});

test('limite: 30 solicitudes de pago por IP en 10 minutos -> 429 con Retry-After', async () => {
  const { deps } = depsPago(pedidoBase(), { ipSocket: '7.7.7.7' });
  for (let i = 0; i < 30; i++) assert.equal((await manejarCrearPago(pedirPago(JSON_CT), deps)).status, 200, `pago ${i + 1}`);
  const bloqueado = await manejarCrearPago(pedirPago(JSON_CT), deps);
  assert.equal(bloqueado.status, 429);
  assert.ok(Number(bloqueado.headers.get('retry-after')) > 0);
});

test('limite: la memoria queda acotada (se olvidan las IPs viejas)', () => {
  let ahora = 0;
  const l = new LimitadorPorIp({ maximo: 2, ventanaMs: 1000, ahora: () => ahora, maximoClaves: 50 });
  for (let i = 0; i < 1000; i++) { ahora += 1; l.intentar(`ip-${i}`); }
  assert.ok(l.claves <= 50, String(l.claves));
  // La IP mas reciente conserva su cuenta.
  assert.equal(l.intentar('ip-999').permitido, true);
  assert.equal(l.intentar('ip-999').permitido, false);
});

// ---------- 4. pedidos vencidos ----------

test('crear pago: pedido de mas de 48 horas o sin fecha -> 410 y no se llama a Mercado Pago', async () => {
  const ahora = new Date('2026-12-11T12:00:00Z');
  for (const creado of [new Date(ahora.getTime() - 49 * HORA), null]) {
    const { deps, llamadas } = depsPago(pedidoBase({ creado }), { ahora: () => ahora });
    const r = await manejarCrearPago(pedirPago(JSON_CT), deps);
    assert.equal(r.status, 410, String(creado));
    assert.match(((await r.json()) as { error: string }).error, /venció.*48 horas.*pedido nuevo/);
    assert.equal(llamadas.length, 0);
  }
  const { deps } = depsPago(pedidoBase({ creado: new Date(ahora.getTime() - 47 * HORA) }), { ahora: () => ahora });
  assert.equal((await manejarCrearPago(pedirPago(JSON_CT), deps)).status, 200);
});

test('crear pedido: guarda la fecha de creacion', async () => {
  const ahora = new Date('2026-12-11T12:00:00Z');
  const { deps, repositorio } = depsPedido({ ahora: () => ahora });
  const r = await manejarCrearPedido(pedirPedido(JSON_CT), deps);
  const { folio } = await r.json() as { folio: string };
  assert.equal((await repositorio.buscarPorFolio(folio))?.creado?.toISOString(), ahora.toISOString());
});

// ---------- 5 y 6. webhook ----------

const hmac = (manifiesto: string) => createHmac('sha256', SECRETO).update(manifiesto).digest('hex');
function notificacion(ts: string, idPago = '777') {
  const v1 = hmac(`id:${idPago};request-id:req-1;ts:${ts};`);
  return new Request(`https://dicom.mx/api/pagos/webhook?data.id=${idPago}&type=payment`, {
    method: 'POST', headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': 'req-1' }, body: '{}',
  });
}
const pagoMp = (cambios: Record<string, unknown> = {}) => ({
  id: 777, status: 'approved', status_detail: 'accredited', external_reference: 'PRUEBA-0001',
  transaction_amount: 348, currency_id: 'MXN', date_approved: '2026-12-10T12:00:00.000-06:00', ...cambios,
});
function escenarioWebhook(pago: Record<string, unknown>, pedido: Pedido, ahora?: number) {
  const repositorio = new RepositorioEnMemoria([pedido]);
  const { fn, llamadas } = fetchMp(() => Response.json(pago));
  const enviados: Correo[] = [];
  const deps = { config, repositorio, fetchFn: fn, enviar: async (c: Correo) => { enviados.push(c); }, ...(ahora ? { ahora: () => ahora } : {}) };
  return { repositorio, llamadas, enviados, deps };
}
const pagado = (cambios: Partial<Pedido> = {}) =>
  pedidoBase({ estado: 'PAGADO', pago_id: '777', pago_estado: 'approved', pagado: new Date(), aviso_enviado: new Date(), ...cambios });
const ahoraSeg = () => String(Math.floor(Date.now() / 1000));

test('webhook: reembolso, contracargo o cancelacion del pago guardado -> cambia el estado y una sola alerta', async (t) => {
  t.mock.method(console, 'error', () => {});
  const casos = [['refunded', 'REEMBOLSADO', /reembolsado/], ['charged_back', 'CONTRACARGO', /contracargo/], ['cancelled', 'CANCELADO', /cancelado/]] as const;
  for (const [estadoMp, estado, texto] of casos) {
    const { repositorio, enviados, deps } = escenarioWebhook(
      pagoMp({ status: estadoMp, status_detail: 'x' }), pagado({ estado: 'ENVIADO', nombre: 'Ana <script>' }),
    );
    for (let i = 0; i < 10; i++) assert.equal((await manejarWebhook(notificacion(ahoraSeg()), deps)).status, 200);
    const p = await repositorio.buscarPorFolio('PRUEBA-0001');
    assert.equal(p?.estado, estado, estadoMp);
    assert.equal(p?.pago_estado, estadoMp);
    assert.equal(enviados.length, 1, estadoMp);
    assert.equal(enviados[0].para, 'pedidos@dicom.mx');
    assert.match(enviados[0].asunto, /PRUEBA-0001/);
    assert.match(enviados[0].asunto, texto);
    assert.match(enviados[0].texto, /ENVIADO a /);
    assert.match(enviados[0].html, /Ana &lt;script&gt;/);
    assert.doesNotMatch(enviados[0].html, /<script>/);
  }
});

test('webhook: reembolso de otro pago (no el guardado en el pedido) -> sin cambios ni correo', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { repositorio, enviados, deps } = escenarioWebhook(pagoMp({ id: 888, status: 'refunded' }), pagado());
  assert.equal((await manejarWebhook(notificacion(ahoraSeg(), '888'), deps)).status, 200);
  assert.equal((await repositorio.buscarPorFolio('PRUEBA-0001'))?.estado, 'PAGADO');
  assert.equal(enviados.length, 0);
});

test('webhook: firma con ts de mas de 48 horas o de mas de 10 minutos en el futuro -> 401', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const ahora = Date.parse('2026-12-11T12:00:00Z');
  const seg = (ms: number) => String(Math.floor(ms / 1000));
  for (const ts of [seg(ahora - 49 * HORA), seg(ahora + 11 * 60 * 1000), String(ahora - 49 * HORA)]) {
    const { llamadas, deps } = escenarioWebhook(pagoMp(), pedidoBase(), ahora);
    assert.equal((await manejarWebhook(notificacion(ts), deps)).status, 401, ts);
    assert.equal(llamadas.length, 0, ts);
  }
  // Dentro de la ventana, en segundos o en milisegundos.
  for (const ts of [seg(ahora - 47 * HORA), seg(ahora + 5 * 60 * 1000), String(ahora - HORA)]) {
    const { repositorio, deps } = escenarioWebhook(pagoMp(), pedidoBase(), ahora);
    assert.equal((await manejarWebhook(notificacion(ts), deps)).status, 200, ts);
    assert.equal((await repositorio.buscarPorFolio('PRUEBA-0001'))?.estado, 'PAGADO', ts);
  }
});

// ---------- peso por omision ----------

test('catalogo del servidor sin tablas de medidas: pieza sin peso conocido va con peso por confirmar', async () => {
  const piezas = [producto({ numeroDeParte: '6205-2RS', marca: 'SKF' })];
  assert.equal(catalogoDesdeProductos(piezas, SIN_TABLAS).buscar('6205-2RS', 'SKF')?.pesoKg, null);
  for (const opciones of [{}, { medidas: () => null }, { estimadas: () => null }]) {
    assert.equal(catalogoDesdeProductos(piezas, opciones).buscar('6205-2RS', 'SKF')?.pesoKg, -1, JSON.stringify(Object.keys(opciones)));
  }
  const sinOpciones = catalogoDesdeProductos(piezas);
  const repositorio = new RepositorioEnMemoria();
  const r = await manejarCrearPedido(pedirPedido(JSON_CT), {
    config, repositorio, catalogo: sinOpciones, limitador: new LimitadorPorIp(LIMITE_PEDIDOS),
  });
  const { folio } = await r.json() as { folio: string };
  assert.equal((await repositorio.buscarPorFolio(folio))?.envio_por_cotizar, true);
});

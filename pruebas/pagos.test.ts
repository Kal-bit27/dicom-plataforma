import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { leerConfiguracionPagos } from '../src/pagos/configuracion-pagos.ts';
import { correoAvisoPedidoPagado, correoConfirmacionCliente, enviarCorreo, type Correo } from '../src/pagos/correo.ts';
import { manejarCrearPago } from '../src/pagos/crear-pago.ts';
import { consultarPago, crearPreferencia, ErrorMercadoPago, validarFirma } from '../src/pagos/mercadopago.ts';
import { RepositorioEnMemoria, type Pedido } from '../src/pagos/pedidos.ts';
import { manejarWebhook } from '../src/pagos/webhook.ts';

const SECRETO = 'secreto-de-prueba';
const config = leerConfiguracionPagos({
  MP_ACCESS_TOKEN: 'TEST-token', MP_WEBHOOK_SECRET: SECRETO, URL_SITIO: 'https://dicom.mx/',
  CORREO_PEDIDOS: 'pedidos@dicom.mx', RESEND_API_KEY: 're_x', CORREO_REMITENTE: 'DICOM <pedidos@dicom.mx>',
});

// 2 x FAG 6205-2RSR a 150.00 + IVA = 348.00
const pedidoBase = (cambios: Partial<Pedido> = {}): Pedido => ({
  folio: 'PRUEBA-0001', nombre: 'Juan Pérez', correo: 'juan@example.com', telefono: '5512345678',
  direccion_envio: { calle: 'Av. Uno 1', colonia: 'Centro', ciudad: 'CDMX', estado: 'CDMX', codigo_postal: '06000' },
  estado: 'PENDIENTE_DE_PAGO', creado: new Date(), subtotal: 300, envio: 0, envio_por_cotizar: false, iva: 48, total: 348,
  costo_total: 250, utilidad: 50, factura: null,
  pago_id: null, pago_estado: null, pago_neto: null, pagado: null, aviso_enviado: null,
  renglones: [{ numero_de_parte: '6205-2RSR', marca: 'FAG', cantidad: 2, precio_unitario: 150 }],
  ...cambios,
});

interface Llamada { url: string; init?: RequestInit }
// fetch falso: responde segun el inicio de la URL; nunca sale a la red.
function fetchFalso(rutas: Record<string, () => Response>) {
  const llamadas: Llamada[] = [];
  const fn = (async (url: string | URL, init?: RequestInit) => {
    llamadas.push({ url: String(url), init });
    for (const [prefijo, r] of Object.entries(rutas)) if (String(url).startsWith(prefijo)) return r();
    throw new Error(`Red no permitida en pruebas: ${url}`);
  }) as typeof fetch;
  return { fn, llamadas };
}

const hmac = (secreto: string, manifiesto: string) => createHmac('sha256', secreto).update(manifiesto).digest('hex');

// ---------- configuracion ----------

test('configuracion: nombra las variables que faltan sin mostrar secretos', () => {
  assert.throws(() => leerConfiguracionPagos({ MP_WEBHOOK_SECRET: 'muy-secreto' }), (e: Error) => {
    assert.match(e.message, /MP_ACCESS_TOKEN/);
    assert.match(e.message, /URL_SITIO/);
    assert.doesNotMatch(e.message, /MP_WEBHOOK_SECRET|muy-secreto/);
    return true;
  });
  assert.equal(config.urlSitio, 'https://dicom.mx');
  assert.equal(config.modoPrueba, true);
  const prod = leerConfiguracionPagos({ MP_ACCESS_TOKEN: 'APP_USR-1', MP_WEBHOOK_SECRET: 's', URL_SITIO: 'https://dicom.mx' });
  assert.equal(prod.modoPrueba, false);
  assert.equal(prod.correoPedidos, null);
});

// ---------- firma ----------

test('firma valida segun el algoritmo de Mercado Pago', () => {
  const v1 = hmac(SECRETO, 'id:123456;request-id:abc-1;ts:1704908010;');
  assert.equal(validarFirma({ xSignature: `ts=1704908010,v1=${v1}`, xRequestId: 'abc-1', dataId: '123456', secreto: SECRETO }), true);
  // con espacios y en otro orden
  assert.equal(validarFirma({ xSignature: ` v1=${v1} , ts=1704908010`, xRequestId: 'abc-1', dataId: '123456', secreto: SECRETO }), true);
});

test('firma invalida: otro secreto, otro id, otra solicitud u otro ts', () => {
  const v1 = hmac(SECRETO, 'id:123456;request-id:abc-1;ts:1704908010;');
  const base = { xSignature: `ts=1704908010,v1=${v1}`, xRequestId: 'abc-1', dataId: '123456', secreto: SECRETO };
  assert.equal(validarFirma({ ...base, secreto: 'otro' }), false);
  assert.equal(validarFirma({ ...base, dataId: '999' }), false);
  assert.equal(validarFirma({ ...base, xRequestId: 'abc-2' }), false);
  assert.equal(validarFirma({ ...base, xSignature: `ts=1704908011,v1=${v1}` }), false);
});

test('firma mal formada: devuelve false sin lanzar error', () => {
  const v1 = hmac(SECRETO, 'id:1;request-id:r;ts:1;');
  for (const xSignature of [
    null, undefined, '', 'basura', 'ts=1', `v1=${v1}`, `ts=,v1=${v1}`, `ts=abc,v1=${v1}`,
    'ts=1,v1=zz', 'ts=1,v1=abc', 'ts=1,v1=abcd', `ts=1;v1=${v1}`, '=,=,,',
  ]) {
    assert.equal(validarFirma({ xSignature, xRequestId: 'r', dataId: '1', secreto: SECRETO }), false, String(xSignature));
  }
  assert.equal(validarFirma({ xSignature: `ts=1,v1=${v1}`, xRequestId: 'r', dataId: '1', secreto: '' }), false);
});

test('firma: data.id alfanumerico se usa en minusculas', () => {
  const v1 = hmac(SECRETO, 'id:abc123def;request-id:r1;ts:1700000000;');
  assert.equal(validarFirma({ xSignature: `ts=1700000000,v1=${v1}`, xRequestId: 'r1', dataId: 'ABC123DEF', secreto: SECRETO }), true);
  const conMayusculas = hmac(SECRETO, 'id:ABC123DEF;request-id:r1;ts:1700000000;');
  assert.equal(validarFirma({ xSignature: `ts=1700000000,v1=${conMayusculas}`, xRequestId: 'r1', dataId: 'ABC123DEF', secreto: SECRETO }), false);
});

test('firma: sin data.id o sin x-request-id se omite esa parte', () => {
  const sinId = hmac(SECRETO, 'request-id:r1;ts:1700000000;');
  assert.equal(validarFirma({ xSignature: `ts=1700000000,v1=${sinId}`, xRequestId: 'r1', dataId: null, secreto: SECRETO }), true);
  const sinSolicitud = hmac(SECRETO, 'id:55;ts:1700000000;');
  assert.equal(validarFirma({ xSignature: `ts=1700000000,v1=${sinSolicitud}`, xRequestId: undefined, dataId: '55', secreto: SECRETO }), true);
});

test('firma: la antiguedad del ts solo se revisa si se pide', () => {
  const v1 = hmac(SECRETO, 'id:1;request-id:r;ts:1700000000;');
  const e = { xSignature: `ts=1700000000,v1=${v1}`, xRequestId: 'r', dataId: '1', secreto: SECRETO };
  const unDiaDespues = 1700000000_000 + 86_400_000;
  assert.equal(validarFirma({ ...e, ahora: unDiaDespues }), true);
  assert.equal(validarFirma({ ...e, ahora: unDiaDespues, toleranciaSeg: 300 }), false);
  assert.equal(validarFirma({ ...e, ahora: 1700000000_000 + 60_000, toleranciaSeg: 300 }), true);
});

// ---------- preferencia ----------

test('preferencia: total con IVA en MXN, folio, notificacion y regreso', async () => {
  const { fn, llamadas } = fetchFalso({
    'https://api.mercadopago.com/checkout/preferences': () =>
      Response.json({ id: 'pref-1', init_point: 'https://www.mercadopago.com.mx/checkout/v1/redirect?pref_id=pref-1' }, { status: 201 }),
  });
  const r = await crearPreferencia(pedidoBase(), config, fn, new Date('2026-12-10T18:00:00.000Z'));
  assert.deepEqual(r, { id: 'pref-1', urlPago: 'https://www.mercadopago.com.mx/checkout/v1/redirect?pref_id=pref-1' });
  const { init } = llamadas[0];
  assert.equal(init?.method, 'POST');
  const enc = init?.headers as Record<string, string>;
  assert.equal(enc.Authorization, 'Bearer TEST-token');
  assert.equal(enc['X-Idempotency-Key'], 'PRUEBA-0001');
  const cuerpo = JSON.parse(String(init?.body));
  assert.deepEqual(cuerpo.items, [
    { id: '6205-2RSR', title: 'FAG 6205-2RSR', quantity: 2, unit_price: 174, currency_id: 'MXN' },
  ]);
  assert.equal(cuerpo.external_reference, 'PRUEBA-0001');
  assert.equal(cuerpo.notification_url, undefined); // se configura en el panel de Mercado Pago
  assert.deepEqual(cuerpo.back_urls, {
    success: 'https://dicom.mx/?f=PRUEBA-0001&estado=aprobado',
    failure: 'https://dicom.mx/?f=PRUEBA-0001&estado=rechazado',
    pending: 'https://dicom.mx/?f=PRUEBA-0001&estado=pendiente',
  });
  assert.equal(cuerpo.expires, true);
  assert.equal(cuerpo.expiration_date_to, '2026-12-12T18:00:00.000+00:00'); // 48 h despues
  assert.equal(cuerpo.auto_return, 'approved');
  assert.equal(cuerpo.statement_descriptor, 'DICOM');
  assert.equal(cuerpo.binary_mode, false);
  assert.deepEqual(cuerpo.payer, { name: 'Juan Pérez', email: 'juan@example.com', phone: { number: '5512345678' } });
});

test('preferencia: si el IVA por pieza no cuadra con el total, un solo articulo por el total', async () => {
  // 5 x 1.03 = 5.15 + IVA 0.82 = 5.97; por pieza 1.19 x 5 = 5.95
  const pedido = pedidoBase({
    folio: 'P-2', subtotal: 5.15, iva: 0.82, total: 5.97,
    renglones: [{ numero_de_parte: 'X1', marca: 'SKF', cantidad: 5, precio_unitario: 1.03 }],
  });
  const { fn, llamadas } = fetchFalso({ 'https://api.mercadopago.com/': () => Response.json({ id: 'p', init_point: 'u' }) });
  await crearPreferencia(pedido, config, fn);
  const cuerpo = JSON.parse(String(llamadas[0].init?.body));
  assert.deepEqual(cuerpo.items, [{ id: 'P-2', title: 'Pedido P-2', quantity: 1, unit_price: 5.97, currency_id: 'MXN' }]);
});

test('preferencia: con envio, concepto "Envío" aparte y la suma es exactamente el total', async () => {
  // 2 x 150 = 300 x 1.16 = 348 + envio 199 (IVA incluido) = 547; envio sin IVA 171.55,
  // IVA 547 - 300 - 171.55 = 75.45; por pieza 174 x 2 + 199 = 547
  const pedido = pedidoBase({ envio: 171.55, iva: 75.45, total: 547 });
  const { fn, llamadas } = fetchFalso({ 'https://api.mercadopago.com/': () => Response.json({ id: 'p', init_point: 'u' }) });
  await crearPreferencia(pedido, config, fn);
  const items = JSON.parse(String(llamadas[0].init?.body)).items;
  assert.deepEqual(items, [
    { id: '6205-2RSR', title: 'FAG 6205-2RSR', quantity: 2, unit_price: 174, currency_id: 'MXN' },
    { id: 'ENVIO', title: 'Envío', quantity: 1, unit_price: 199, currency_id: 'MXN' },
  ]);
});

test('preferencia: con envio y el IVA por pieza descuadrado, piezas juntas + "Envío" por el total exacto', async () => {
  // 5 x 1.03 = 5.15 x 1.16 = 5.97 + 199 = 204.97 (IVA 28.27); por pieza daria 5.95 + 199 = 204.95
  const pedido = pedidoBase({
    folio: 'P-3', subtotal: 5.15, envio: 171.55, iva: 28.27, total: 204.97,
    renglones: [{ numero_de_parte: 'X1', marca: 'SKF', cantidad: 5, precio_unitario: 1.03 }],
  });
  const { fn, llamadas } = fetchFalso({ 'https://api.mercadopago.com/': () => Response.json({ id: 'p', init_point: 'u' }) });
  await crearPreferencia(pedido, config, fn);
  const items = JSON.parse(String(llamadas[0].init?.body)).items;
  assert.deepEqual(items, [
    { id: 'P-3', title: 'Pedido P-3', quantity: 1, unit_price: 5.97, currency_id: 'MXN' },
    { id: 'ENVIO', title: 'Envío', quantity: 1, unit_price: 199, currency_id: 'MXN' },
  ]);
});

test('preferencia: error de Mercado Pago con estado y mensaje', async () => {
  const { fn } = fetchFalso({
    'https://api.mercadopago.com/': () => Response.json({ message: 'invalid access token' }, { status: 401 }),
  });
  await assert.rejects(crearPreferencia(pedidoBase(), config, fn), /HTTP 401.*invalid access token/);
});

test('consultar pago: datos que se usan', async () => {
  const { fn, llamadas } = fetchFalso({ 'https://api.mercadopago.com/v1/payments/': () => Response.json(pagoMp()) });
  const p = await consultarPago('777', config, fn);
  assert.equal(llamadas[0].url, 'https://api.mercadopago.com/v1/payments/777');
  assert.deepEqual(p, {
    id: '777', estado: 'approved', detalleEstado: 'accredited', referenciaExterna: 'PRUEBA-0001',
    monto: 348, moneda: 'MXN', fechaAprobado: '2026-12-10T12:00:00.000-06:00', netoRecibido: 331.5,
  });
});

// ---------- webhook ----------

function pagoMp(cambios: Record<string, unknown> = {}) {
  return {
    id: 777, status: 'approved', status_detail: 'accredited', external_reference: 'PRUEBA-0001',
    transaction_amount: 348, currency_id: 'MXN', date_approved: '2026-12-10T12:00:00.000-06:00',
    transaction_details: { net_received_amount: 331.5 }, ...cambios,
  };
}

// ts de ahora: el webhook rechaza firmas de mas de 48 horas.
const tsAhora = () => String(Math.floor(Date.now() / 1000));

function notificacion(idPago = '777', { tipo = 'payment', secreto = SECRETO, ts = tsAhora() } = {}) {
  const solicitud = 'req-1';
  const v1 = hmac(secreto, `id:${idPago};request-id:${solicitud};ts:${ts};`);
  return new Request(`https://dicom.mx/api/pagos/webhook?data.id=${idPago}&type=${tipo}`, {
    method: 'POST',
    headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': solicitud, 'content-type': 'application/json' },
    body: JSON.stringify({ action: `${tipo}.updated`, type: tipo, data: { id: idPago } }),
  });
}

function escenario(pago: () => Response, pedido = pedidoBase()) {
  const repositorio = new RepositorioEnMemoria([pedido]);
  const { fn, llamadas } = fetchFalso({ 'https://api.mercadopago.com/v1/payments/': pago });
  const enviados: Correo[] = [];
  const deps = { config, repositorio, fetchFn: fn, enviar: async (c: Correo) => { enviados.push(c); } };
  return { repositorio, llamadas, enviados, deps };
}

test('webhook: firma invalida -> 401 y no consulta nada', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { llamadas, deps } = escenario(() => Response.json(pagoMp()));
  const r = await manejarWebhook(notificacion('777', { secreto: 'otro' }), deps);
  assert.equal(r.status, 401);
  assert.equal(llamadas.length, 0);
  const sinFirma = new Request('https://dicom.mx/api/pagos/webhook?data.id=777&type=payment', { method: 'POST', body: '{}' });
  assert.equal((await manejarWebhook(sinFirma, deps)).status, 401);
});

test('webhook: pago aprobado por el total -> pedido pagado y dos correos', async () => {
  const { repositorio, llamadas, enviados, deps } = escenario(() => Response.json(pagoMp()));
  const r = await manejarWebhook(notificacion(), deps);
  assert.equal(r.status, 200);
  assert.equal(llamadas[0].url, 'https://api.mercadopago.com/v1/payments/777');
  const p = await repositorio.buscarPorFolio('PRUEBA-0001');
  assert.equal(p?.estado, 'PAGADO');
  assert.equal(p?.pago_id, '777');
  assert.equal(p?.pago_neto, 331.5);
  assert.equal(p?.pago_estado, 'approved');
  assert.equal(p?.pagado?.toISOString(), '2026-12-10T18:00:00.000Z');
  assert.deepEqual(enviados.map((c) => c.para), ['pedidos@dicom.mx', 'juan@example.com']);
  assert.match(enviados[0].texto, /utilidad/);
  assert.match(enviados[0].texto, /777/);
});

test('webhook: notificacion repetida no manda otra vez los correos', async () => {
  const { enviados, deps } = escenario(() => Response.json(pagoMp()));
  assert.equal((await manejarWebhook(notificacion(), deps)).status, 200);
  assert.equal((await manejarWebhook(notificacion(), deps)).status, 200);
  assert.equal(enviados.length, 2);
});

test('webhook: el monto o la moneda no coinciden -> no se marca pagado', async (t) => {
  const errores = t.mock.method(console, 'error', () => {});
  for (const cambios of [{ transaction_amount: 1 }, { transaction_amount: 348.02 }, { currency_id: 'USD' }]) {
    const { repositorio, enviados, deps } = escenario(() => Response.json(pagoMp(cambios)));
    const r = await manejarWebhook(notificacion(), deps);
    assert.equal(r.status, 200);
    assert.equal((await repositorio.buscarPorFolio('PRUEBA-0001'))?.estado, 'PENDIENTE_DE_PAGO');
    assert.equal(enviados.length, 0);
  }
  assert.equal(errores.mock.callCount(), 3);
  // un centavo de diferencia se tolera
  const { repositorio, deps } = escenario(() => Response.json(pagoMp({ transaction_amount: 348.01 })));
  await manejarWebhook(notificacion(), deps);
  assert.equal((await repositorio.buscarPorFolio('PRUEBA-0001'))?.estado, 'PAGADO');
});

test('webhook: pago pendiente o rechazado -> sin cambios', async (t) => {
  t.mock.method(console, 'info', () => {});
  for (const status of ['pending', 'in_process', 'rejected']) {
    const { repositorio, enviados, deps } = escenario(() => Response.json(pagoMp({ status, date_approved: null })));
    assert.equal((await manejarWebhook(notificacion(), deps)).status, 200);
    assert.equal((await repositorio.buscarPorFolio('PRUEBA-0001'))?.estado, 'PENDIENTE_DE_PAGO');
    assert.equal(enviados.length, 0);
  }
});

test('webhook: si falla la consulta a Mercado Pago -> 500 para que reintente', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { repositorio, deps } = escenario(() => Response.json({ message: 'boom' }, { status: 503 }));
  assert.equal((await manejarWebhook(notificacion(), deps)).status, 500);
  assert.equal((await repositorio.buscarPorFolio('PRUEBA-0001'))?.estado, 'PENDIENTE_DE_PAGO');
  const caida = escenario(() => { throw new TypeError('fetch failed'); });
  assert.equal((await manejarWebhook(notificacion(), caida.deps)).status, 500);
});

test('webhook: otros tipos de notificacion se ignoran con 200', async () => {
  const { llamadas, deps } = escenario(() => Response.json(pagoMp()));
  const r = await manejarWebhook(notificacion('888', { tipo: 'merchant_order' }), deps);
  assert.equal(r.status, 200);
  assert.equal(llamadas.length, 0);
});

test('webhook: si falla un correo, el pedido queda pagado y responde 200', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { repositorio, deps } = escenario(() => Response.json(pagoMp()));
  const intentos: string[] = [];
  const r = await manejarWebhook(notificacion(), {
    ...deps, enviar: async (c: Correo) => { intentos.push(c.para); throw new Error('Resend caido'); },
  });
  assert.equal(r.status, 200);
  assert.equal(intentos.length, 2);
  assert.equal((await repositorio.buscarPorFolio('PRUEBA-0001'))?.estado, 'PAGADO');
});

test('webhook: pago aprobado sin transaction_amount -> no se marca pagado ni hay correos', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { repositorio, enviados, deps } = escenario(() => Response.json(pagoMp({ transaction_amount: undefined })));
  assert.equal((await manejarWebhook(notificacion(), deps)).status, 200);
  assert.equal((await repositorio.buscarPorFolio('PRUEBA-0001'))?.estado, 'PENDIENTE_DE_PAGO');
  assert.equal(enviados.length, 0);
});

test('webhook: tres notificaciones simultaneas del mismo pago -> solo dos correos', async () => {
  const { repositorio, enviados, deps } = escenario(() => Response.json(pagoMp()));
  const respuestas = await Promise.all([1, 2, 3].map(() => manejarWebhook(notificacion(), deps)));
  assert.deepEqual(respuestas.map((r) => r.status), [200, 200, 200]);
  assert.equal(enviados.length, 2);
  assert.deepEqual(enviados.map((c) => c.para).sort(), ['juan@example.com', 'pedidos@dicom.mx']);
  assert.equal((await repositorio.buscarPorFolio('PRUEBA-0001'))?.estado, 'PAGADO');
});

test('webhook: el id del pago sale solo de la URL firmada, no del cuerpo', async () => {
  const { llamadas, deps } = escenario(() => Response.json(pagoMp()));
  // firma valida sin data.id en la URL; el cuerpo trae un id que no esta firmado
  const ts = tsAhora();
  const v1 = hmac(SECRETO, `request-id:req-1;ts:${ts};`);
  const r = await manejarWebhook(new Request('https://dicom.mx/api/pagos/webhook?type=payment', {
    method: 'POST',
    headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': 'req-1' },
    body: JSON.stringify({ type: 'payment', data: { id: '777' } }),
  }), deps);
  assert.equal(r.status, 400);
  assert.equal(llamadas.length, 0);
});

test('webhook: pago aprobado distinto en un pedido ya pagado -> alerta de doble cobro al dueno', async (t) => {
  const errores = t.mock.method(console, 'error', () => {});
  const pedido = pedidoBase({ estado: 'PAGADO', pago_id: '111', aviso_enviado: new Date() });
  const { enviados, deps } = escenario(() => Response.json(pagoMp()), pedido);
  const r = await manejarWebhook(notificacion(), deps);
  assert.equal(r.status, 200);
  assert.equal(errores.mock.callCount(), 1);
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].para, 'pedidos@dicom.mx');
  assert.equal(enviados[0].asunto, 'Pago duplicado en pedido PRUEBA-0001: revisar reembolso');
  for (const dato of ['111', '777', '$348.00']) assert.ok(enviados[0].texto.includes(dato), dato);
  // si el correo de alerta falla, igual responde 200
  const falla = await manejarWebhook(notificacion(), { ...deps, enviar: async () => { throw new Error('Resend caido'); } });
  assert.equal(falla.status, 200);
});

test('webhook: doble cobro en la carrera (marcarPagado devuelve false) -> alerta', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { repositorio, enviados, deps } = escenario(() => Response.json(pagoMp()));
  // otro pago gana la carrera justo despues de leer el pedido
  const buscar = repositorio.buscarPorFolio.bind(repositorio);
  let primera = true;
  repositorio.buscarPorFolio = async (folio) => {
    const p = await buscar(folio);
    if (primera) {
      primera = false;
      await repositorio.marcarPagado(folio, { pagoId: '111', pagadoEn: new Date() });
    }
    return p;
  };
  assert.equal((await manejarWebhook(notificacion(), deps)).status, 200);
  assert.deepEqual(enviados.map((c) => c.asunto), ['Pago duplicado en pedido PRUEBA-0001: revisar reembolso']);
});

test('webhook: sin CORREO_PEDIDOS el doble cobro solo se registra en la bitacora', async (t) => {
  const errores = t.mock.method(console, 'error', () => {});
  const pedido = pedidoBase({ estado: 'PAGADO', pago_id: '111', aviso_enviado: new Date() });
  const { enviados, deps } = escenario(() => Response.json(pagoMp()), pedido);
  const sinCorreo = { ...deps, config: { ...config, correoPedidos: null } };
  assert.equal((await manejarWebhook(notificacion(), sinCorreo)).status, 200);
  assert.equal(enviados.length, 0);
  assert.equal(errores.mock.callCount(), 1);
});

test('webhook: si los correos fallaron, la notificacion repetida los reenvia y anota aviso_enviado', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { repositorio, enviados, deps } = escenario(() => Response.json(pagoMp()));
  const r1 = await manejarWebhook(notificacion(), { ...deps, enviar: async () => { throw new Error('Resend caido'); } });
  assert.equal(r1.status, 200);
  assert.equal((await repositorio.buscarPorFolio('PRUEBA-0001'))?.aviso_enviado, null);
  assert.equal((await manejarWebhook(notificacion(), deps)).status, 200);
  assert.deepEqual(enviados.map((c) => c.para), ['pedidos@dicom.mx', 'juan@example.com']);
  assert.ok((await repositorio.buscarPorFolio('PRUEBA-0001'))?.aviso_enviado instanceof Date);
  // una tercera notificacion ya no reenvia
  await manejarWebhook(notificacion(), deps);
  assert.equal(enviados.length, 2);
});

test('webhook: Mercado Pago responde 404 o 400 (id falso del panel) -> 200; 5xx -> 500', async (t) => {
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
  for (const status of [404, 400]) {
    const { enviados, deps } = escenario(() => Response.json({ message: 'not found' }, { status }));
    assert.equal((await manejarWebhook(notificacion('123456'), deps)).status, 200, String(status));
    assert.equal(enviados.length, 0);
  }
  const { deps } = escenario(() => Response.json({ message: 'boom' }, { status: 500 }));
  assert.equal((await manejarWebhook(notificacion(), deps)).status, 500);
});

test('consultar pago: el error expone el estado HTTP', async () => {
  const { fn } = fetchFalso({ 'https://api.mercadopago.com/': () => Response.json({ message: 'Payment not found' }, { status: 404 }) });
  await assert.rejects(consultarPago('1', config, fn), (e: unknown) => {
    assert.ok(e instanceof ErrorMercadoPago);
    assert.equal(e.estado, 404);
    return true;
  });
});

// ---------- crear pago ----------

const pedirPago = (cuerpo: unknown) => new Request('https://dicom.mx/api/pagos/crear', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo),
});

test('crear pago: usa el total guardado, no el del navegador', async () => {
  const { fn, llamadas } = fetchFalso({ 'https://api.mercadopago.com/': () => Response.json({ id: 'p', init_point: 'https://mp/pagar' }) });
  const deps = { config, repositorio: new RepositorioEnMemoria([pedidoBase()]), fetchFn: fn };
  const r = await manejarCrearPago(pedirPago({ folio: 'PRUEBA-0001', total: 1 }), deps);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { urlPago: 'https://mp/pagar' });
  const items = JSON.parse(String(llamadas[0].init?.body)).items;
  assert.equal(items[0].unit_price * items[0].quantity, 348);
});

test('crear pago: rechaza un pedido ya pagado (409), uno inexistente (404) y un cuerpo sin folio (400)', async () => {
  const { fn, llamadas } = fetchFalso({});
  const deps = { config, repositorio: new RepositorioEnMemoria([pedidoBase({ estado: 'PAGADO' })]), fetchFn: fn };
  assert.equal((await manejarCrearPago(pedirPago({ folio: 'PRUEBA-0001' }), deps)).status, 409);
  assert.equal((await manejarCrearPago(pedirPago({ folio: 'NO-EXISTE' }), deps)).status, 404);
  assert.equal((await manejarCrearPago(pedirPago({}), deps)).status, 400);
  assert.equal(llamadas.length, 0);
});

// ---------- correos ----------

test('correo al cliente: sin DIBSA, sin costo ni utilidad', () => {
  const pedido = pedidoBase({ costo_total: 123.45, utilidad: 67.89 });
  const c = correoConfirmacionCliente(pedido);
  for (const texto of [c.asunto, c.html, c.texto]) {
    assert.doesNotMatch(texto, /dibsa/i);
    assert.doesNotMatch(texto, /utilidad|costo/i);
    assert.doesNotMatch(texto, /123\.45|67\.89/);
  }
  assert.match(c.texto, /PRUEBA-0001/);
  assert.match(c.texto, /\$348\.00/);
  assert.match(c.texto, /factura/);
  assert.match(c.texto, /cancelación o reembolso/);
  assert.match(c.texto, /DICOM/);
});

test('correo interno: datos del cliente, pago, neto y utilidad', async () => {
  const pago = await consultarPago('777', config, fetchFalso({ 'https://api.mercadopago.com/': () => Response.json(pagoMp()) }).fn);
  const c = correoAvisoPedidoPagado(pedidoBase(), pago);
  for (const dato of ['PRUEBA-0001', 'Juan Pérez', 'juan@example.com', '5512345678', 'Av. Uno 1', '6205-2RSR', 'FAG',
    '$150.00', '$348.00', '777', '$331.50', '$250.00', '$50.00']) {
    assert.ok(c.html.includes(dato) && c.texto.includes(dato), dato);
  }
});

test('correos: el HTML escapa los datos del cliente', () => {
  const c = correoConfirmacionCliente(pedidoBase({
    nombre: '<script>alert(1)</script>',
    direccion_envio: { calle: '<img src=x onerror=alert(1)>', ciudad: 'A&B', estado: 'X', codigo_postal: '"1"' },
  }));
  assert.doesNotMatch(c.html, /<script>|<img/);
  assert.match(c.html, /&lt;script&gt;/);
  assert.match(c.html, /A&amp;B/);
  assert.match(c.html, /&quot;1&quot;/);
});

test('enviar correo: llama a Resend con remitente, destinatario y textos', async () => {
  const { fn, llamadas } = fetchFalso({ 'https://api.resend.com/emails': () => Response.json({ id: 'e1' }) });
  await enviarCorreo({ para: 'juan@example.com', asunto: 'Hola', html: '<p>Hola</p>', texto: 'Hola' }, config, fn);
  assert.equal((llamadas[0].init?.headers as Record<string, string>).Authorization, 'Bearer re_x');
  assert.deepEqual(JSON.parse(String(llamadas[0].init?.body)), {
    from: 'DICOM <pedidos@dicom.mx>', to: ['juan@example.com'], subject: 'Hola', html: '<p>Hola</p>', text: 'Hola',
  });
  const falla = fetchFalso({ 'https://api.resend.com/': () => Response.json({ message: 'dominio no verificado' }, { status: 403 }) });
  await assert.rejects(enviarCorreo({ para: 'a@b.c', asunto: 'x', html: '', texto: '' }, config, falla.fn), /HTTP 403.*dominio/);
});

test('enviar correo: CORREO_PEDIDOS con varios buzones separados por comas', async () => {
  const { fn, llamadas } = fetchFalso({ 'https://api.resend.com/emails': () => Response.json({ id: 'e1' }) });
  await enviarCorreo({
    para: 'Ventas_Dicom@distind.com.mx, dist.ind.com@gmail.com,covarrubias@distind.com.mx,', asunto: 'x', html: '', texto: '',
  }, config, fn);
  assert.deepEqual(JSON.parse(String(llamadas[0].init?.body)).to,
    ['Ventas_Dicom@distind.com.mx', 'dist.ind.com@gmail.com', 'covarrubias@distind.com.mx']);
});

test('correos: renglon de envio cobrado, gratis o por cotizar', () => {
  // 300 x 1.16 = 348 + 199 = 547: se ve Subtotal 300 + IVA 48 + Envio 199 (IVA incluido) = 547
  const cobrado = correoConfirmacionCliente(pedidoBase({ envio: 171.55, iva: 75.45, total: 547 }));
  for (const t of [cobrado.texto, cobrado.html]) {
    assert.match(t, /Envío: \$199\.00 \(IVA incluido\)/);
    assert.match(t, /IVA: \$48\.00/);
    assert.match(t, /Total: \$547\.00/);
  }
  assert.match(correoConfirmacionCliente(pedidoBase()).texto, /Envío: gratis/);
  const cotizar = correoConfirmacionCliente(pedidoBase({ envio_por_cotizar: true }));
  for (const t of [cotizar.texto, cotizar.html]) assert.match(t, /Envío por cotizar: un asesor le confirma el costo/);
});

test('correo interno: datos de factura cuando el cliente la pidio', async () => {
  const pago = await consultarPago('777', config, fetchFalso({ 'https://api.mercadopago.com/': () => Response.json(pagoMp()) }).fn);
  const con = correoAvisoPedidoPagado(pedidoBase({
    factura: { rfc: 'DIC010101AB1', razon_social: 'Distribuidora & Cía', regimen: '601', uso_cfdi: 'G03', codigo_postal: '06000' },
  }), pago);
  for (const dato of ['DIC010101AB1', 'Distribuidora & Cía', '601', 'G03']) assert.ok(con.texto.includes(dato), dato);
  assert.match(con.html, /Distribuidora &amp; Cía/);
  assert.match(correoAvisoPedidoPagado(pedidoBase(), pago).texto, /No pidió factura/);
});

test('crear pago: CORS solo para el origen de URL_SITIO', async () => {
  const { fn } = fetchFalso({ 'https://api.mercadopago.com/': () => Response.json({ id: 'p', init_point: 'https://mp/pagar' }) });
  const deps = { config, repositorio: new RepositorioEnMemoria([pedidoBase()]), fetchFn: fn };
  const previa = await manejarCrearPago(new Request('https://api.dicom.mx/api/pagos/crear', {
    method: 'OPTIONS', headers: { origin: 'https://dicom.mx', 'access-control-request-method': 'POST' },
  }), deps);
  assert.equal(previa.status, 204);
  assert.equal(previa.headers.get('access-control-allow-origin'), 'https://dicom.mx');
  assert.match(previa.headers.get('access-control-allow-methods') ?? '', /POST/);
  const conOrigen = (origin: string) => new Request('https://api.dicom.mx/api/pagos/crear', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ folio: 'PRUEBA-0001' }),
  });
  const ok = await manejarCrearPago(conOrigen('https://dicom.mx'), deps);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://dicom.mx');
  const ajeno = await manejarCrearPago(conOrigen('https://otro.com'), deps);
  assert.equal(ajeno.headers.get('access-control-allow-origin'), null);
});

// POST /api/cotizaciones: la cotizacion masiva se manda por correo al cliente,
// con precios del catalogo del servidor. El envio de correo va doblado.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ProductoDibsa } from '../src/nucleo/importar-dibsa.ts';
import { leerConfiguracionPagos } from '../src/pagos/configuracion-pagos.ts';
import { enviarCorreo, type Correo } from '../src/pagos/correo.ts';
import { catalogoDesdeProductos } from '../src/pedidos/catalogo-servidor.ts';
import { cargaCarrito, MAXIMO_RENGLONES_CARRITO, TEXTO_SIN_COINCIDENCIA } from '../src/pedidos/correo-cotizacion.ts';
import { manejarCrearCotizacion, type DependenciasCrearCotizacion } from '../src/pedidos/crear-cotizacion.ts';
import { ALFABETO_FOLIO } from '../src/pedidos/crear-pedido.ts';
import { LIMITE_COTIZACIONES, LimitadorPorIp } from '../src/pedidos/limitador.ts';

const config = leerConfiguracionPagos({
  MP_ACCESS_TOKEN: 'TEST-token', MP_WEBHOOK_SECRET: 's', URL_SITIO: 'https://dicom.mx',
  CORREO_PEDIDOS: 'ventas@dicom.mx, dueno@dicom.mx', RESEND_API_KEY: 're_x', CORREO_REMITENTE: 'DICOM <pedidos@dicom.mx>',
});

function producto(p: Partial<ProductoDibsa> & { numeroDeParte: string; marca: string }): ProductoDibsa {
  return {
    clave: p.numeroDeParte.toUpperCase().replace(/[^A-Z0-9]/g, ''),
    descripcion: `RODAMIENTO ${p.marca}`, categoria: 'RODAMIENTO', precioDibsa: 100,
    existencias: {}, existenciaLocal: 10, existenciaTotal: 10, existenciaDesdeInventarioPropio: false,
    soloConsulta: false, publicar: true, renglonesUnidos: 1, otrosNombres: [], datos: [],
    ...p,
  };
}
// SKF: 100 x 1 x 1.25 = 125. INA 530033230 (automotriz): 1603.75 x 1 x 1.20 = 1924.50.
const catalogo = catalogoDesdeProductos([
  producto({ numeroDeParte: '6205-2RS', marca: 'SKF', existenciaLocal: 10, existenciaTotal: 50 }),
  producto({ numeroDeParte: '6206', marca: 'SKF', existenciaLocal: 0, existenciaTotal: 3 }),
  producto({ numeroDeParte: '530033230', marca: 'INA', precioDibsa: 1603.75, descripcion: 'INA' }),
  producto({ numeroDeParte: 'P-123', marca: 'MARTIN', soloConsulta: true, categoria: 'POLEA', descripcion: 'POLEA MARTIN' }),
], { medidas: () => null, estimadas: () => null });

// Viernes 10:00 en la Ciudad de Mexico: antes del corte, sale hoy.
const VIERNES_10AM = new Date('2026-12-11T16:00:00Z');

function escenario(cambios: Partial<DependenciasCrearCotizacion> = {}) {
  const enviados: Correo[] = [];
  const deps: DependenciasCrearCotizacion = {
    config, catalogo, ahora: () => VIERNES_10AM,
    enviar: async (c) => { enviados.push(c); },
    limitador: new LimitadorPorIp(LIMITE_COTIZACIONES),
    ...cambios,
  };
  return { enviados, deps };
}

const pedir = (cuerpo: unknown, headers: Record<string, string> = { 'content-type': 'application/json' }, method = 'POST') =>
  new Request('https://api.dicom.mx/api/cotizaciones', { method, headers, body: method === 'POST' ? JSON.stringify(cuerpo) : undefined });

const CUERPO = {
  correo: 'cliente@example.com', nombre: 'Juan Pérez', empresa: 'Taller Uno', telefono: '55 1234 5678',
  renglones: [
    // El navegador manda precios: se ignoran.
    { pedida: '6205 2rs skf', marca: 'skf', parte: '6205-2rs', cantidad: 3, precio: 0.01, precioUnitario: 1, importe: 0.03 },
    { pedida: 'kit distribucion ina', marca: 'INA', parte: '530033230', cantidad: 1, precio: 1 },
    { pedida: '6206', marca: 'SKF', parte: '6206', cantidad: 5 },
    { pedida: 'polea 2bk50', marca: 'MARTIN', parte: 'P-123', cantidad: 2 },
    { pedida: 'XYZ-999', cantidad: 1 },
  ],
};

async function cotizar(cuerpo: unknown, cambios: Partial<DependenciasCrearCotizacion> = {}) {
  const e = escenario(cambios);
  const r = await manejarCrearCotizacion(pedir(cuerpo), e.deps);
  return { r, datos: await r.json() as Record<string, unknown>, enviados: e.enviados };
}

test('cotizacion: precios del servidor (no los del navegador), totales al centavo, folio C- y correo a cliente con CCO a ventas', async () => {
  const { r, datos, enviados } = await cotizar(CUERPO);
  assert.equal(r.status, 201, JSON.stringify(datos));
  assert.match(String(datos.folio), new RegExp(`^C-[${ALFABETO_FOLIO}]{8}$`));
  assert.equal(datos.enviado, true);
  assert.equal(enviados.length, 1);
  const c = enviados[0];
  assert.equal(c.para, 'cliente@example.com');
  assert.equal(c.asunto, `Cotización DICOM ${datos.folio}`);
  assert.equal(c.copiaOculta, 'ventas@dicom.mx, dueno@dicom.mx');
  assert.equal(c.responderA, 'ventas@dicom.mx');
  // 3 x 125 + 1 x 1924.50 + 5 x 125 = 2924.50; IVA 467.92; total 3392.42.
  for (const t of ['$375.00', '$1,924.50', '$625.00', 'Subtotal: $2,924.50', 'IVA (16 %): $467.92', 'Total: $3,392.42']) {
    assert.ok(c.texto.includes(t), t);
    assert.ok(c.html.includes(t.replace('Total: ', '<b>Total: ')), t);
  }
  assert.ok(!c.texto.includes('$0.01') && !c.html.includes('$0.03'));
  assert.match(c.texto, /3 x 6205 2rs skf -> SKF 6205-2RS: \$125\.00 c\/u = \$375\.00 \(CDMX 10 \/ total 50\. Entrega inmediata: se envía hoy mismo/);
  assert.match(c.texto, /5 x 6206 -> SKF 6206: .*No hay existencia suficiente/);
  for (const t of ['El envío se calcula al confirmar el pedido.', 'Precios más IVA, sujetos a existencia. Vigencia: 24 horas.',
    'Estimado cliente: le compartimos la cotización que solicitó', 'Cañito 25, Col. San Diego, Coyoacán, Ciudad de México',
    'WhatsApp 56 1129 4121', 'Ventas_Dicom@distind.com.mx', 'Empresa: Taller Uno']) {
    assert.ok(c.texto.includes(t) && c.html.includes(t), t);
  }
  // Al carrito: solo lo que tiene precio y existencia (no 6206, ni Martin, ni lo no encontrado).
  const url = 'https://dicom.mx/?cot=SKF~6205-2RS~3%3BINA~530033230~1';
  assert.ok(c.texto.includes(url));
  assert.ok(c.html.includes(`href="${url}"`) && c.html.includes('Agregar toda la cotización al carrito</a>'));
});

test('cotizacion: pieza que solo se cotiza -> "Por cotizar"; sin coincidencia -> se cotiza por correo; fuera de los totales', async () => {
  const { r, enviados } = await cotizar({
    correo: 'cliente@example.com',
    renglones: [
      { pedida: 'polea', marca: 'MARTIN', parte: 'P-123', cantidad: 2, precio: 50 },
      { pedida: 'no existe', marca: 'SKF', parte: 'NO-EXISTE', cantidad: 1 },
      { pedida: 'solo marca', marca: 'SKF', cantidad: 1 },
      { pedida: 'nada', cantidad: 4 },
    ],
  });
  assert.equal(r.status, 201);
  const { texto, html } = enviados[0];
  assert.match(texto, /2 x polea -> MARTIN P-123: Por cotizar\n/);
  for (const p of ['no existe', 'solo marca', 'nada']) assert.ok(texto.includes(`${p}: ${TEXTO_SIN_COINCIDENCIA}`), p);
  assert.ok(html.includes('Por cotizar') && html.includes(TEXTO_SIN_COINCIDENCIA));
  assert.ok(texto.includes('Subtotal: $0.00') && texto.includes('Total: $0.00'));
  // Nada con precio: sin boton de carrito.
  assert.ok(!texto.includes('?cot=') && !html.includes('Agregar toda la cotización al carrito'));
});

test('cotizacion: datos invalidos -> 400 con campo y sin correo', async () => {
  const fila = { pedida: '6205', marca: 'SKF', parte: '6205-2RS', cantidad: 1 };
  const casos: [unknown, string][] = [
    [{ ...CUERPO, correo: 'no-es-correo' }, 'correo'],
    [{ ...CUERPO, correo: 'a@b.com,otro@c.com' }, 'correo'],
    [{ ...CUERPO, correo: undefined }, 'correo'],
    [{ ...CUERPO, renglones: [] }, 'renglones'],
    [{ ...CUERPO, renglones: Array.from({ length: 201 }, () => fila) }, 'renglones'],
    [{ ...CUERPO, renglones: [{ ...fila, cantidad: 0 }] }, 'renglones[0].cantidad'],
    [{ ...CUERPO, renglones: [fila, { ...fila, cantidad: 100_000 }] }, 'renglones[1].cantidad'],
    [{ ...CUERPO, renglones: [{ ...fila, cantidad: 1.5 }] }, 'renglones[0].cantidad'],
    [{ ...CUERPO, renglones: [{ ...fila, cantidad: '2' }] }, 'renglones[0].cantidad'],
    [{ ...CUERPO, renglones: [{ ...fila, pedida: 'x'.repeat(61) }] }, 'renglones[0].pedida'],
    [{ ...CUERPO, renglones: [{ ...fila, pedida: '' }] }, 'renglones[0].pedida'],
  ];
  for (const [cuerpo, campo] of casos) {
    const { r, datos, enviados } = await cotizar(cuerpo);
    assert.equal(r.status, 400, campo);
    assert.equal(datos.campo, campo);
    assert.equal(typeof datos.error, 'string');
    assert.equal(enviados.length, 0);
  }
  // 200 renglones y cantidad 99,999 si caben.
  const { r } = await cotizar({ ...CUERPO, renglones: Array.from({ length: 200 }, () => ({ ...fila, cantidad: 99_999 })) });
  assert.equal(r.status, 201);
});

test('cotizacion: cuerpo de mas de 60 KB -> 413; GET -> 405', async () => {
  const { deps, enviados } = escenario();
  const grande = { ...CUERPO, nombre: 'x'.repeat(61 * 1024) };
  assert.equal((await manejarCrearCotizacion(pedir(grande), deps)).status, 413);
  assert.equal((await manejarCrearCotizacion(pedir(null, {}, 'GET'), deps)).status, 405);
  assert.equal(enviados.length, 0);
});

test('cotizacion desde otro sitio: text/plain -> 415, Origin ajeno -> 403; no se manda correo. CORS para URL_SITIO', async () => {
  const { deps, enviados } = escenario();
  assert.equal((await manejarCrearCotizacion(pedir(CUERPO, { 'content-type': 'text/plain' }), deps)).status, 415);
  const ajena = await manejarCrearCotizacion(pedir(CUERPO, { 'content-type': 'application/json', origin: 'https://malo.example' }), deps);
  assert.equal(ajena.status, 403);
  assert.equal(ajena.headers.get('access-control-allow-origin'), null);
  assert.equal(enviados.length, 0);
  const previa = await manejarCrearCotizacion(pedir(null, { origin: 'https://dicom.mx' }, 'OPTIONS'), deps);
  assert.equal(previa.status, 204);
  assert.equal(previa.headers.get('access-control-allow-origin'), 'https://dicom.mx');
  const propia = await manejarCrearCotizacion(pedir(CUERPO, { 'content-type': 'application/json', origin: 'https://dicom.mx' }), deps);
  assert.equal(propia.status, 201);
});

test('limite: 5 cotizaciones por IP en 10 minutos -> la 6a es 429 con Retry-After; otra IP sigue', async () => {
  assert.deepEqual(LIMITE_COTIZACIONES, { maximo: 5, ventanaMs: 10 * 60 * 1000 });
  const { deps, enviados } = escenario();
  const desde = (ip: string) => pedir(CUERPO, { 'content-type': 'application/json', 'x-forwarded-for': ip });
  for (let i = 0; i < 5; i++) assert.equal((await manejarCrearCotizacion(desde('10.0.0.1'), deps)).status, 201);
  const sexta = await manejarCrearCotizacion(desde('10.0.0.1'), deps);
  assert.equal(sexta.status, 429);
  assert.ok(Number(sexta.headers.get('retry-after')) > 0);
  assert.equal(enviados.length, 5);
  assert.equal((await manejarCrearCotizacion(desde('10.0.0.2'), deps)).status, 201);
});

test('cotizacion: lo que escribe el cliente se escapa en el HTML', async () => {
  const { r, enviados } = await cotizar({
    ...CUERPO, nombre: '<img src=x onerror=alert(1)>', empresa: '"><script>alert(2)</script>',
    renglones: [{ pedida: '<script>alert(1)</script>', cantidad: 1 }, { ...CUERPO.renglones[0], pedida: 'a&b "c"' }],
  });
  assert.equal(r.status, 201);
  const { html } = enviados[0];
  assert.ok(!html.includes('<script>') && !html.includes('<img'), html);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('&quot;&gt;&lt;script&gt;alert(2)'));
  assert.ok(html.includes('a&amp;b &quot;c&quot;'));
});

test('cotizacion: sin inyeccion de encabezados por correo o nombre; el asunto solo lleva el folio', async () => {
  for (const correo of ['cliente@example.com\r\nBcc: otro@malo.example', 'cliente@example.com\nCc:otro@malo.example',
    'cliente@example.com otro@malo.example', 'Cliente <cliente@example.com>']) {
    const { r, enviados } = await cotizar({ ...CUERPO, correo });
    assert.equal(r.status, 400, JSON.stringify(correo));
    assert.equal(enviados.length, 0);
  }
  const { r, datos, enviados } = await cotizar({ ...CUERPO, nombre: 'Juan\r\nBcc: otro@malo.example', empresa: 'X\nSubject: hola' });
  assert.equal(r.status, 201);
  const c = enviados[0];
  assert.equal(c.para, 'cliente@example.com');
  assert.equal(c.asunto, `Cotización DICOM ${datos.folio}`);
  assert.equal(c.copiaOculta, config.correoPedidos);
  assert.ok(!/[\r\n]Bcc:|[\r\n]Subject:/.test(c.texto) && !/[\r\n]Bcc:/.test(c.html));
  assert.ok(c.texto.includes('Cliente: Juan Bcc: otro@malo.example'));

  // Lo que llega a Resend: from fijo, to solo el cliente, reply_to y bcc de ventas.
  const cuerpos: Record<string, unknown>[] = [];
  const fetchFn = (async (_url: string | URL, init?: RequestInit) => {
    cuerpos.push(JSON.parse(String(init?.body)));
    return Response.json({ id: '1' });
  }) as typeof fetch;
  await enviarCorreo(c, config, fetchFn);
  assert.deepEqual(
    { from: cuerpos[0].from, to: cuerpos[0].to, subject: cuerpos[0].subject, reply_to: cuerpos[0].reply_to, bcc: cuerpos[0].bcc },
    { from: 'DICOM <pedidos@dicom.mx>', to: ['cliente@example.com'], subject: c.asunto, reply_to: 'ventas@dicom.mx', bcc: ['ventas@dicom.mx', 'dueno@dicom.mx'] },
  );
});

test('carrito: carga marca~parte~cantidad unida con ";" y codificada; maximo 60; sin "~" ni ";" en los datos', () => {
  assert.deepEqual(cargaCarrito([]), { carga: '', renglones: 0, recortada: false });
  const r = cargaCarrito([
    { marca: 'SKF', parte: '6205-2RS', cantidad: 3 }, { marca: 'MC GILL', parte: 'CF 1/2 SB', cantidad: 1 },
    { marca: 'SKF', parte: 'A~B', cantidad: 1 }, { marca: 'X;Y', parte: '1', cantidad: 1 }, { marca: 'SKF', parte: '6206', cantidad: 0 },
  ]);
  assert.equal(r.carga, 'SKF~6205-2RS~3%3BMC%20GILL~CF%201%2F2%20SB~1');
  assert.equal(r.renglones, 2);
  assert.deepEqual(decodeURIComponent(r.carga).split(';').map((x) => x.split('~')), [['SKF', '6205-2RS', '3'], ['MC GILL', 'CF 1/2 SB', '1']]);
  const muchos = cargaCarrito(Array.from({ length: 61 }, (_, i) => ({ marca: 'SKF', parte: `P${i}`, cantidad: 1 })));
  assert.deepEqual([muchos.renglones, muchos.recortada], [MAXIMO_RENGLONES_CARRITO, true]);
  assert.equal(MAXIMO_RENGLONES_CARRITO, 60);
  assert.ok(!decodeURIComponent(muchos.carga).includes('P60'));
});

test('cotizacion: mas de 60 piezas con precio -> la liga lleva las primeras 60 y el correo lo dice', async () => {
  const fila = { pedida: '6205', marca: 'SKF', parte: '6205-2RS', cantidad: 1 };
  const { r, enviados } = await cotizar({ ...CUERPO, renglones: Array.from({ length: 61 }, () => fila) });
  assert.equal(r.status, 201);
  const { texto } = enviados[0];
  assert.equal(decodeURIComponent(texto.match(/\?cot=(\S+)/)![1]).split(';').length, 60);
  assert.ok(texto.includes('El botón agrega las primeras 60 piezas'));
});

test('cotizacion: el proveedor de correo falla -> 502 con mensaje en espanol', async () => {
  const caido = await cotizar(CUERPO, { enviar: async () => { throw new Error('Resend caido'); } });
  assert.equal(caido.r.status, 502);
  assert.match(String(caido.datos.error), /No se pudo enviar la cotización por correo/);
  // Con el envio real (Resend doblado con fetch): HTTP 500 -> 502.
  const fetchFn = (async () => Response.json({ message: 'error' }, { status: 500 })) as unknown as typeof fetch;
  const real = await cotizar(CUERPO, { enviar: undefined, fetchFn });
  assert.equal(real.r.status, 502);
  // Sin clave de Resend: tampoco se manda (y no se intenta la red).
  const sinClave = await cotizar(CUERPO, {
    enviar: undefined, config: { ...config, resendApiKey: null },
    fetchFn: (async () => { throw new Error('no debe llamarse'); }) as typeof fetch,
  });
  assert.equal(sinClave.r.status, 502);
});

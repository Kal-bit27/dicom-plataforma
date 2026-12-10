// Servidor de prueba para cobrar un pedido de ejemplo con Mercado Pago (sandbox).
// Uso: npm run pagos:prueba   (lee .env si existe: node --env-file-if-exists=.env)
//
// Rutas:
//   GET  /pedido/:folio       estado del pedido y boton "Pagar con Mercado Pago"
//   POST /api/pagos/crear     {"folio"} -> {"urlPago"}
//   POST /api/pagos/webhook   notificaciones de Mercado Pago
//
// Para que lleguen las notificaciones, URL_SITIO debe ser una direccion publica
// (por ejemplo un tunel hacia este puerto) y la clave secreta del webhook debe
// ir en MP_WEBHOOK_SECRET. Los datos viven en memoria: se pierden al reiniciar.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { leerConfiguracionPagos, type ConfiguracionPagos } from './configuracion-pagos.ts';
import { escaparHtml as h } from './correo.ts';
import { manejarCrearPago } from './crear-pago.ts';
import { RepositorioEnMemoria, type Pedido } from './pedidos.ts';
import { manejarWebhook } from './webhook.ts';

let config: ConfiguracionPagos;
try {
  config = leerConfiguracionPagos();
} catch (e) {
  console.error((e as Error).message, '\nCopia .env.ejemplo a .env y llénalo.');
  process.exit(1);
}

// 2 x FAG 6205-2RSR a $150.00 + IVA = $348.00. Si hay CORREO_PEDIDOS, la
// confirmacion "al cliente" tambien llega ahi para poder revisarla.
const pedidoDeEjemplo: Pedido = {
  folio: 'PRUEBA-0001',
  nombre: 'Cliente de Prueba',
  correo: config.correoPedidos ?? 'cliente@example.com',
  telefono: '5555555555',
  direccion_envio: {
    calle: 'Av. Ejemplo 123', colonia: 'Centro', ciudad: 'Ciudad de México',
    estado: 'CDMX', codigo_postal: '06000',
  },
  estado: 'PENDIENTE_DE_PAGO',
  subtotal: 300, iva: 48, total: 348,
  costo_total: 250, utilidad: 50,
  pago_id: null, pago_estado: null, pago_neto: null, pagado: null, aviso_enviado: null,
  renglones: [{ numero_de_parte: '6205-2RSR', marca: 'FAG', cantidad: 2, precio_unitario: 150 }],
};
const repositorio = new RepositorioEnMemoria([pedidoDeEjemplo]);

const MENSAJES_RESULTADO: Record<string, string> = {
  aprobado: 'Mercado Pago aprobó el pago. El pedido cambia a PAGADO cuando llega la notificación.',
  pendiente: 'El pago quedó pendiente en Mercado Pago.',
  rechazado: 'El pago no se completó. Puedes intentar de nuevo.',
};

async function paginaPedido(folio: string, resultado: string | null): Promise<Response> {
  const p = await repositorio.buscarPorFolio(folio);
  if (!p) return new Response('Pedido no encontrado', { status: 404 });
  const aviso = resultado && MENSAJES_RESULTADO[resultado] ? `<p><b>${MENSAJES_RESULTADO[resultado]}</b></p>` : '';
  const boton = p.estado === 'PENDIENTE_DE_PAGO'
    ? `<button id="pagar">Pagar con Mercado Pago</button><p id="error"></p>
<script>
document.getElementById('pagar').onclick = async () => {
  const r = await fetch('/api/pagos/crear', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folio: ${JSON.stringify(p.folio).replace(/</g, '\\u003c')} }) });
  const d = await r.json();
  if (d.urlPago) location.href = d.urlPago; else document.getElementById('error').textContent = d.error;
};
</script>`
    : '';
  const html = `<!doctype html><html lang="es"><meta charset="utf-8"><title>Pedido ${h(p.folio)}</title>
<body style="font-family:sans-serif;max-width:40rem;margin:2rem auto">
<h1>Pedido ${h(p.folio)}</h1>
${config.modoPrueba ? '<p>Modo de prueba (credenciales TEST de Mercado Pago)</p>' : ''}
${aviso}
<p>Estado: <b>${h(p.estado)}</b>${p.pago_id ? ` · pago ${h(p.pago_id)}` : ''}</p>
<ul>${p.renglones.map((r) => `<li>${r.cantidad} x ${h(r.marca)} ${h(r.numero_de_parte)} a $${r.precio_unitario.toFixed(2)} + IVA</li>`).join('')}</ul>
<p>Total con IVA: <b>$${p.total.toFixed(2)} MXN</b></p>
${boton}
</body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

async function rutear(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/api/pagos/crear') return manejarCrearPago(request, { config, repositorio });
  if (url.pathname === '/api/pagos/webhook') return manejarWebhook(request, { config, repositorio });
  const m = url.pathname.match(/^\/pedido\/([^/]+)$/);
  if (m && request.method === 'GET') return paginaPedido(decodeURIComponent(m[1]), url.searchParams.get('resultado'));
  if (url.pathname === '/') return Response.redirect(new URL('/pedido/PRUEBA-0001', url), 302);
  return new Response('No encontrado', { status: 404 });
}

// Convierte la peticion de node:http a Request estandar y de regreso.
async function atender(req: IncomingMessage, res: ServerResponse) {
  try {
    const partes: Buffer[] = [];
    for await (const parte of req) partes.push(parte as Buffer);
    const encabezados = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v !== undefined) encabezados.set(k, Array.isArray(v) ? v.join(', ') : v);
    }
    const tieneCuerpo = req.method !== 'GET' && req.method !== 'HEAD';
    const request = new Request(`http://${req.headers.host ?? 'localhost'}${req.url ?? '/'}`, {
      method: req.method, headers: encabezados, body: tieneCuerpo ? Buffer.concat(partes) : undefined,
    });
    const respuesta = await rutear(request);
    res.writeHead(respuesta.status, Object.fromEntries(respuesta.headers));
    res.end(Buffer.from(await respuesta.arrayBuffer()));
  } catch (e) {
    console.error('Error en el servidor de prueba:', e);
    res.writeHead(500).end('Error interno');
  }
}

const puerto = Number(process.env.PORT ?? 3000);
createServer(atender).listen(puerto, () => {
  console.log(`Servidor de pagos de prueba en http://localhost:${puerto}/pedido/PRUEBA-0001`
    + (config.modoPrueba ? ' (Mercado Pago en modo de prueba)' : ' (CUIDADO: credenciales de producción)'));
});

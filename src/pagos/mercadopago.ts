// Cliente minimo de la API REST de Mercado Pago (Checkout Pro), sin
// dependencias. `fetchFn` se puede sustituir en las pruebas.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { IVA } from '../nucleo/configuracion.ts';
import { envioConIva } from '../nucleo/entrega.ts';
import { redondear } from '../nucleo/precios.ts';
import type { ConfiguracionPagos } from './configuracion-pagos.ts';
import type { Pedido } from './pedidos.ts';

export const API_MERCADO_PAGO = 'https://api.mercadopago.com';

export interface ArticuloPreferencia {
  id: string;
  title: string;
  quantity: number;
  unit_price: number;
  currency_id: 'MXN';
}

export interface Preferencia {
  id: string;
  urlPago: string;
}

export interface PagoMercadoPago {
  id: string;
  estado: string;                    // status: approved, pending, in_process, rejected...
  detalleEstado: string | null;      // status_detail
  referenciaExterna: string | null;  // external_reference = folio del pedido
  monto: number;                     // transaction_amount
  moneda: string;                    // currency_id
  fechaAprobado: string | null;      // date_approved
  netoRecibido: number | null;       // transaction_details.net_received_amount
}

// Error de la API de Mercado Pago; `estado` es el codigo HTTP de la respuesta.
export class ErrorMercadoPago extends Error {
  estado: number;
  constructor(mensaje: string, estado: number) {
    super(mensaje);
    this.name = 'ErrorMercadoPago';
    this.estado = estado;
  }
}

async function errorDeMercadoPago(r: Response, accion: string): Promise<ErrorMercadoPago> {
  let detalle = '';
  try {
    const cuerpo = await r.json() as { message?: string; error?: string };
    detalle = cuerpo.message ?? cuerpo.error ?? '';
  } catch { /* cuerpo sin JSON */ }
  return new ErrorMercadoPago(`Mercado Pago rechazó ${accion} (HTTP ${r.status})${detalle ? `: ${detalle}` : ''}`, r.status);
}

// Articulos que se mandan a Mercado Pago, cobrando el IVA incluido.
// Mercado Pago cobra suma(unit_price x quantity). El total del pedido es
// redondear(subtotal x 1.16) + envio con IVA ($199 exactos), asi que redondear
// el IVA por pieza puede dar unos centavos de diferencia. En ese caso las piezas se juntan en un
// solo articulo "Pedido FOLIO" por lo que falta para el total exacto: nunca se
// cobra distinto del total guardado. Si hay envio, siempre va como concepto
// "Envío" aparte.
export function articulosDePreferencia(pedido: Pedido): ArticuloPreferencia[] {
  const total = redondear(pedido.total);
  const envio: ArticuloPreferencia[] = pedido.envio > 0
    ? [{ id: 'ENVIO', title: 'Envío', quantity: 1, unit_price: envioConIva(pedido.envio), currency_id: 'MXN' }]
    : [];
  const piezas: ArticuloPreferencia[] = pedido.renglones.map((r) => ({
    id: r.numero_de_parte,
    title: `${r.marca} ${r.numero_de_parte}`,
    quantity: r.cantidad,
    unit_price: redondear(r.precio_unitario * (1 + IVA)),
    currency_id: 'MXN',
  }));
  const suma = (articulos: ArticuloPreferencia[]) =>
    redondear(articulos.reduce((s, a) => s + a.unit_price * a.quantity, 0));
  if (piezas.length > 0 && suma([...piezas, ...envio]) === total) return [...piezas, ...envio];
  const juntas: ArticuloPreferencia[] = [{
    id: pedido.folio,
    title: `Pedido ${pedido.folio}`,
    quantity: 1,
    unit_price: redondear(total - suma(envio)),
    currency_id: 'MXN',
  }];
  if (envio.length > 0 && juntas[0].unit_price > 0 && suma([...juntas, ...envio]) === total) return [...juntas, ...envio];
  return [{ ...juntas[0], unit_price: total }];
}

// Vigencia de la liga de pago: pasado ese tiempo ya no se puede pagar el pedido.
const VIGENCIA_PREFERENCIA_MS = 48 * 60 * 60 * 1000;

export function cuerpoPreferencia(pedido: Pedido, config: ConfiguracionPagos, ahora: Date = new Date()) {
  const regreso = (resultado: string) =>
    // Regresa a la portada con datos en la consulta (no en el #): Mercado Pago agrega
    // sus propios parametros a la URL y la pagina los pasa a la vista #/gracias.
    `${config.urlSitio}/?f=${encodeURIComponent(pedido.folio)}&estado=${resultado}`;
  return {
    items: articulosDePreferencia(pedido),
    payer: {
      name: pedido.nombre,
      email: pedido.correo,
      ...(pedido.telefono ? { phone: { number: pedido.telefono } } : {}),
    },
    external_reference: pedido.folio,
    // Sin notification_url a propósito: la URL del webhook se configura en el panel
    // de Mercado Pago (Tus integraciones > Webhooks). Así las notificaciones llegan
    // firmadas con x-signature; una URL puesta aquí tendría prioridad sobre la del panel.
    back_urls: {
      success: regreso('aprobado'),
      failure: regreso('rechazado'),
      pending: regreso('pendiente'),
    },
    expires: true,
    expiration_date_to: new Date(ahora.getTime() + VIGENCIA_PREFERENCIA_MS).toISOString().replace('Z', '+00:00'),
    auto_return: 'approved',
    statement_descriptor: 'DICOM',
    binary_mode: false,
  };
}

// Crea la preferencia de Checkout Pro y devuelve la liga de pago. Con
// credenciales de prueba (TEST-...) init_point ya abre el entorno de pruebas.
export async function crearPreferencia(
  pedido: Pedido, config: ConfiguracionPagos, fetchFn: typeof fetch = fetch, ahora: Date = new Date(),
): Promise<Preferencia> {
  const r = await fetchFn(`${API_MERCADO_PAGO}/checkout/preferences`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': pedido.folio,
    },
    body: JSON.stringify(cuerpoPreferencia(pedido, config, ahora)),
  });
  if (!r.ok) throw await errorDeMercadoPago(r, `la preferencia del pedido ${pedido.folio}`);
  const datos = await r.json() as { id: string; init_point: string };
  return { id: datos.id, urlPago: datos.init_point };
}

export async function consultarPago(
  idPago: string, config: ConfiguracionPagos, fetchFn: typeof fetch = fetch,
): Promise<PagoMercadoPago> {
  const r = await fetchFn(`${API_MERCADO_PAGO}/v1/payments/${encodeURIComponent(idPago)}`, {
    headers: { Authorization: `Bearer ${config.accessToken}` },
  });
  if (!r.ok) throw await errorDeMercadoPago(r, `la consulta del pago ${idPago}`);
  const p = await r.json() as {
    id: number | string; status: string; status_detail?: string | null;
    external_reference?: string | null; transaction_amount: number; currency_id: string;
    date_approved?: string | null;
    transaction_details?: { net_received_amount?: number | null } | null;
  };
  return {
    id: String(p.id),
    estado: p.status,
    detalleEstado: p.status_detail ?? null,
    referenciaExterna: p.external_reference || null,
    monto: Number(p.transaction_amount),
    moneda: p.currency_id,
    fechaAprobado: p.date_approved ?? null,
    netoRecibido: p.transaction_details?.net_received_amount ?? null,
  };
}

export interface EntradaFirma {
  xSignature: string | null | undefined;  // encabezado x-signature: "ts=...,v1=..."
  xRequestId: string | null | undefined;  // encabezado x-request-id
  dataId: string | null | undefined;      // parametro data.id de la URL
  secreto: string;
  ahora?: number;                         // ms, para las pruebas
  toleranciaSeg?: number;                 // antiguedad maxima de ts; apagado por defecto
  toleranciaFuturoSeg?: number;           // adelanto maximo de ts; si falta, toleranciaSeg
}

// Firma de las notificaciones segun la documentacion de Mercado Pago:
// HMAC-SHA256 (hex) con la clave secreta sobre
// "id:{data.id};request-id:{x-request-id};ts:{ts};". data.id se pasa a
// minusculas si es alfanumerico; si falta data.id o x-request-id se omite esa
// parte. Nunca lanza error: ante cualquier dato mal formado devuelve false.
//
// La antiguedad de `ts` no se revisa salvo que se pida con toleranciaSeg (el
// webhook la pide). La documentacion no deja claro si viene en segundos o
// milisegundos: se aceptan ambos (un valor mayor a 1e12 se toma como milisegundos).
export function validarFirma(e: EntradaFirma): boolean {
  try {
    if (!e.xSignature || !e.secreto) return false;
    let ts: string | undefined;
    let v1: string | undefined;
    for (const parte of e.xSignature.split(',')) {
      const i = parte.indexOf('=');
      if (i < 0) continue;
      const clave = parte.slice(0, i).trim();
      const v = parte.slice(i + 1).trim();
      if (clave === 'ts') ts = v;
      else if (clave === 'v1') v1 = v;
    }
    if (!ts || !v1 || !/^\d+$/.test(ts) || !/^[0-9a-f]+$/i.test(v1) || v1.length % 2 !== 0) return false;

    if (e.toleranciaSeg !== undefined) {
      const n = Number(ts);
      const tsMs = n > 1e12 ? n : n * 1000;
      const diferencia = (e.ahora ?? Date.now()) - tsMs;   // > 0: ts en el pasado
      if (diferencia > e.toleranciaSeg * 1000) return false;
      if (-diferencia > (e.toleranciaFuturoSeg ?? e.toleranciaSeg) * 1000) return false;
    }

    let manifiesto = '';
    if (e.dataId) {
      const id = /^[a-z0-9]+$/i.test(e.dataId) ? e.dataId.toLowerCase() : e.dataId;
      manifiesto += `id:${id};`;
    }
    if (e.xRequestId) manifiesto += `request-id:${e.xRequestId};`;
    manifiesto += `ts:${ts};`;

    const esperado = createHmac('sha256', e.secreto).update(manifiesto).digest();
    const recibido = Buffer.from(v1, 'hex');
    return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
  } catch {
    return false;
  }
}

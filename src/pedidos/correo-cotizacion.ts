// Correo de la cotizacion masiva (POST /api/cotizaciones) y liga para agregarla
// al carrito. Todo el HTML de la cotizacion sale de htmlCotizacion: cuando la
// duena mande su formato oficial, solo se cambia esa funcion.
//
// Todo texto que escribe el cliente (lo pedido, nombre, empresa, telefono, correo)
// pasa por escaparHtml. El asunto solo lleva el folio.
import { ZONA_HORARIA } from '../nucleo/configuracion.ts';
import { escaparHtml as h, type ContenidoCorreo } from '../pagos/correo.ts';

// Datos de contacto de DICOM (los mismos que publica la pagina, sitio/js/app.js).
export const DICOM_NOMBRE = 'DICOM';
export const DICOM_DIRECCION = 'Cañito 25, Col. San Diego, Coyoacán, Ciudad de México';
export const DICOM_TELEFONO = '55 7129 3275';
export const DICOM_WHATSAPP = '56 1129 4121';
export const DICOM_CORREO_VENTAS = 'Ventas_Dicom@distind.com.mx';

export const TEXTO_VIGENCIA = 'Precios más IVA, sujetos a existencia. Vigencia: 24 horas.';
export const TEXTO_ENVIO = 'El envío se calcula al confirmar el pedido.';
export const TEXTO_POR_COTIZAR = 'Por cotizar';
export const TEXTO_SIN_COINCIDENCIA = 'Sin coincidencia: la cotizamos y le respondemos por correo';

// ---------- liga "Agregar toda la cotizacion al carrito" ----------

// URL_SITIO/?cot=<carga>; carga = encodeURIComponent de "marca~parte~cantidad"
// unidos con ";". La pagina la lee con el decodificador inverso.
export const MAXIMO_RENGLONES_CARRITO = 60;
const SEPARADORES = /[~;]/;

export interface RenglonCarrito { marca: string; parte: string; cantidad: number }

export interface CargaCarrito {
  carga: string;          // ya con encodeURIComponent; '' si no hay renglones
  renglones: number;      // los que van en la carga
  recortada: boolean;     // habia mas de MAXIMO_RENGLONES_CARRITO
}

// Pura. Las marcas y numeros de parte nunca llevan "~" ni ";"; si alguno los
// trae (o la cantidad no es un entero positivo) ese renglon no entra.
export function cargaCarrito(renglones: RenglonCarrito[]): CargaCarrito {
  const validos = renglones.filter((r) =>
    !!r.marca && !!r.parte && !SEPARADORES.test(r.marca) && !SEPARADORES.test(r.parte)
    && Number.isInteger(r.cantidad) && r.cantidad > 0);
  const van = validos.slice(0, MAXIMO_RENGLONES_CARRITO);
  return {
    carga: encodeURIComponent(van.map((r) => `${r.marca}~${r.parte}~${r.cantidad}`).join(';')),
    renglones: van.length,
    recortada: validos.length > MAXIMO_RENGLONES_CARRITO,
  };
}

// ---------- cotizacion ----------

export type EstadoRenglon = 'CON_PRECIO' | 'POR_COTIZAR' | 'SIN_COINCIDENCIA';

export interface RenglonCotizado {
  pedida: string;               // lo que escribio el cliente
  cantidad: number;
  estado: EstadoRenglon;
  marca?: string;               // del catalogo (no lo que mando la pagina)
  parte?: string;
  precioUnitario?: number;      // sin IVA, del catalogo del servidor
  importe?: number;
  existenciaLocal?: number;     // CDMX
  existenciaTotal?: number;
  entrega?: string;             // TEXTO_AVISO de entrega.ts
}

export interface Cotizacion {
  folio: string;
  fecha: Date;
  correo: string;
  nombre: string | null;
  empresa: string | null;
  telefono: string | null;
  renglones: RenglonCotizado[];
  subtotal: number;
  iva: number;
  total: number;
  urlCarrito: string | null;    // null si ninguna pieza tiene precio y existencia
  renglonesCarrito: number;
  carritoRecortado: boolean;
}

const formatoPesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const pesos = (n: number) => formatoPesos.format(n);
const formatoFecha = new Intl.DateTimeFormat('es-MX', { timeZone: ZONA_HORARIA, dateStyle: 'long', timeStyle: 'short' });

// Trato de usted; el nombre del cliente va en sus datos, no en el saludo.
const SALUDO = 'Estimado cliente: le compartimos la cotización que solicitó en DICOM.';

function avisoCarrito(c: Cotizacion): string | null {
  if (!c.urlCarrito) return null;
  return c.carritoRecortado
    ? `El botón agrega las primeras ${c.renglonesCarrito} piezas con precio y existencia; las demás puede agregarlas desde la página.`
    : 'El botón agrega al carrito todas las piezas con precio y existencia.';
}

function estadoEnTexto(r: RenglonCotizado): string {
  if (r.estado === 'POR_COTIZAR') return TEXTO_POR_COTIZAR;
  if (r.estado === 'SIN_COINCIDENCIA') return TEXTO_SIN_COINCIDENCIA;
  return `${pesos(r.precioUnitario!)} c/u = ${pesos(r.importe!)}`;
}

const existenciaEnTexto = (r: RenglonCotizado) =>
  r.estado === 'CON_PRECIO' ? `CDMX ${r.existenciaLocal ?? 0} / total ${r.existenciaTotal ?? 0}` : '';

const datosCliente = (c: Cotizacion) => [
  c.nombre ? `Cliente: ${c.nombre}` : '', c.empresa ? `Empresa: ${c.empresa}` : '',
  c.telefono ? `Teléfono: ${c.telefono}` : '', `Correo: ${c.correo}`,
].filter(Boolean);

// El formato de la cotizacion en HTML. Unico lugar donde se arma.
export function htmlCotizacion(c: Cotizacion): string {
  const celda = 'style="border:1px solid #ccc;padding:6px"';
  const derecha = 'style="border:1px solid #ccc;padding:6px;text-align:right"';
  const filas = c.renglones.map((r, i) => {
    const pieza = r.marca ? `${h(r.marca)} ${h(r.parte ?? '')}` : '';
    const precio = r.estado === 'CON_PRECIO'
      ? `<td ${derecha}>${pesos(r.precioUnitario!)}</td><td ${derecha}>${pesos(r.importe!)}</td>`
      : `<td ${celda} colspan="2">${h(estadoEnTexto(r))}</td>`;
    const existencia = r.estado === 'CON_PRECIO' ? h(existenciaEnTexto(r)) : '';
    return `<tr><td ${derecha}>${i + 1}</td><td ${celda}>${h(r.pedida)}</td><td ${celda}>${pieza}</td>`
      + `<td ${derecha}>${r.cantidad}</td>${precio}<td ${celda}>${existencia}</td>`
      + `<td ${celda}>${h(r.entrega ?? '')}</td></tr>`;
  }).join('');
  const aviso = avisoCarrito(c);
  const boton = c.urlCarrito
    ? `<p style="margin:24px 0"><a href="${h(c.urlCarrito)}" style="background:#c8102e;color:#fff;`
      + `padding:14px 22px;border-radius:6px;text-decoration:none;font-weight:bold;font-size:16px;display:inline-block">`
      + `Agregar toda la cotización al carrito</a></p><p style="font-size:13px;color:#555">${h(aviso!)}</p>`
    : '';
  return `<div style="font-family:Arial,sans-serif;color:#222;max-width:760px">`
    + `<h2 style="margin-bottom:4px">Cotización ${h(c.folio)}</h2>`
    + `<p style="margin-top:0;color:#555">${h(formatoFecha.format(c.fecha))}</p>`
    + `<p>${h(SALUDO)}</p>`
    + `<p>${datosCliente(c).map(h).join('<br>')}</p>`
    + `<table cellspacing="0" style="border-collapse:collapse;font-size:14px">`
    + `<tr><th ${celda}>#</th><th ${celda}>Solicitado</th><th ${celda}>Pieza</th><th ${celda}>Cantidad</th>`
    + `<th ${celda}>Precio unitario (+ IVA)</th><th ${celda}>Importe</th><th ${celda}>Existencia</th>`
    + `<th ${celda}>Entrega</th></tr>${filas}</table>`
    + `<p>Subtotal: ${pesos(c.subtotal)}<br>IVA (16 %): ${pesos(c.iva)}<br><b>Total: ${pesos(c.total)}</b></p>`
    + `<p>${h(TEXTO_ENVIO)}<br>${h(TEXTO_VIGENCIA)}</p>`
    + boton
    + `<p>Quedamos a sus órdenes para cualquier duda; puede responder a este correo.</p>`
    + `<p style="font-size:13px;color:#555"><b>${h(DICOM_NOMBRE)}</b><br>${h(DICOM_DIRECCION)}<br>`
    + `Tel. ${h(DICOM_TELEFONO)} · WhatsApp ${h(DICOM_WHATSAPP)}<br>${h(DICOM_CORREO_VENTAS)}</p></div>`;
}

export function textoCotizacion(c: Cotizacion): string {
  const renglones = c.renglones.map((r, i) => {
    const pieza = r.marca ? ` -> ${r.marca} ${r.parte}` : '';
    const extra = [existenciaEnTexto(r), r.entrega ?? ''].filter(Boolean).join('. ');
    return `${i + 1}. ${r.cantidad} x ${r.pedida}${pieza}: ${estadoEnTexto(r)}${extra ? ` (${extra})` : ''}`;
  }).join('\n');
  const aviso = avisoCarrito(c);
  return `Cotización ${c.folio}\n${formatoFecha.format(c.fecha)}\n\n`
    + `${SALUDO}\n\n${datosCliente(c).join('\n')}\n\n${renglones}\n\n`
    + `Subtotal: ${pesos(c.subtotal)}\nIVA (16 %): ${pesos(c.iva)}\nTotal: ${pesos(c.total)}\n\n`
    + `${TEXTO_ENVIO}\n${TEXTO_VIGENCIA}\n\n`
    + (c.urlCarrito ? `Agregar toda la cotización al carrito: ${c.urlCarrito}\n${aviso}\n\n` : '')
    + `Quedamos a sus órdenes para cualquier duda; puede responder a este correo.\n\n`
    + `${DICOM_NOMBRE}\n${DICOM_DIRECCION}\nTel. ${DICOM_TELEFONO} · WhatsApp ${DICOM_WHATSAPP}\n${DICOM_CORREO_VENTAS}\n`;
}

// Asunto: solo el folio, nunca texto del cliente.
export function correoCotizacion(c: Cotizacion): ContenidoCorreo {
  return { asunto: `Cotización DICOM ${c.folio}`, html: htmlCotizacion(c), texto: textoCotizacion(c) };
}

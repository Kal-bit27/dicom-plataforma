// POST /api/cotizaciones: la "cotizacion masiva" de la pagina manda la lista del
// cliente y el servidor le envia la cotizacion por correo, desde CORREO_REMITENTE,
// con copia oculta a ventas (CORREO_PEDIDOS) y respuesta a ventas.
//
// Cuerpo: {correo, nombre?, empresa?, telefono?, renglones: [{pedida, marca?,
// parte?, cantidad}]}. `pedida` es lo que escribio el cliente; `marca` + `parte`,
// la pieza del catalogo que encontro la pagina (sin ellas: sin coincidencia).
// Los precios salen SIEMPRE del catalogo del servidor: cualquier precio que
// mande el navegador se ignora. No se guarda nada (no hay base de cotizaciones).
//
// Responde 201 {folio, enviado: true}. Errores {error: "mensaje"}:
//   400 datos invalidos (con `campo`), 413 cuerpo de mas de 60 KB, 405 metodo,
//   403 origen distinto de URL_SITIO, 415 sin Content-Type application/json,
//   429 mas de 5 cotizaciones de la misma IP en 10 minutos (con Retry-After),
//   502 el proveedor de correo fallo (la pagina ofrece mandarla por correo).
import { avisoDeEntrega, montosDelPedido, TEXTO_AVISO } from '../nucleo/entrega.ts';
import { redondear } from '../nucleo/precios.ts';
import type { ConfiguracionPagos } from '../pagos/configuracion-pagos.ts';
import { enviarCorreo, listaDeCorreos, type Correo } from '../pagos/correo.ts';
import type { CatalogoServidor } from './catalogo-servidor.ts';
import {
  cargaCarrito, correoCotizacion, type Cotizacion, type RenglonCarrito, type RenglonCotizado,
} from './correo-cotizacion.ts';
import { conCors } from './cors.ts';
import { DatoInvalido, generarFolio, objeto, RE_CORREO, texto } from './crear-pedido.ts';
import { ipDelCliente, LIMITE_COTIZACIONES, LimitadorPorIp, revisarLimite } from './limitador.ts';
import { leerCuerpo, rechazarSolicitudAjena } from './solicitud.ts';

export interface DependenciasCrearCotizacion {
  config: Pick<ConfiguracionPagos, 'urlSitio' | 'correoPedidos' | 'resendApiKey' | 'correoRemitente'>;
  catalogo: CatalogoServidor;
  enviar?: (correo: Correo) => Promise<void>;   // por defecto enviarCorreo (Resend)
  fetchFn?: typeof fetch;
  generarFolio?: () => string;
  ahora?: () => Date;
  limitador?: LimitadorPorIp;
  ipSocket?: string | null;
}

// Compartido por todas las solicitudes de este proceso (ver limitador.ts).
const limitadorCotizaciones = new LimitadorPorIp(LIMITE_COTIZACIONES);

export const LIMITE_CUERPO_COTIZACION_BYTES = 60 * 1024;
export const MAXIMO_RENGLONES_COTIZACION = 200;
export const MAXIMA_CANTIDAD_COTIZACION = 99_999;
export const MAXIMO_PEDIDA = 60;

const error = (status: number, mensaje: string, extra: Record<string, unknown> = {}) =>
  Response.json({ error: mensaje, ...extra }, { status });

export function manejarCrearCotizacion(request: Request, deps: DependenciasCrearCotizacion): Promise<Response> {
  return conCors(request, deps.config.urlSitio, () => crearCotizacion(request, deps));
}

// ---------- validacion ----------

interface RenglonSolicitado { pedida: string; marca: string | null; parte: string | null; cantidad: number }

interface Solicitud {
  correo: string;
  nombre: string | null;
  empresa: string | null;
  telefono: string | null;
  renglones: RenglonSolicitado[];
}

const opcional = (v: unknown, campo: string, nombre: string, max: number) =>
  texto(v, campo, nombre, { requerido: false, max });

function validar(cuerpo: unknown): Solicitud {
  if (!objeto(cuerpo)) throw new DatoInvalido('', 'Faltan los datos de la cotización');
  const correo = texto(cuerpo.correo, 'correo', 'el correo', { max: 254 })!;
  if (!RE_CORREO.test(correo)) throw new DatoInvalido('correo', 'El correo no es válido');
  const nombre = opcional(cuerpo.nombre, 'nombre', 'el nombre', 120);
  const empresa = opcional(cuerpo.empresa, 'empresa', 'la empresa', 120);
  const telefono = opcional(cuerpo.telefono, 'telefono', 'el teléfono', 30);

  const lista = cuerpo.renglones;
  if (!Array.isArray(lista) || lista.length === 0) throw new DatoInvalido('renglones', 'La lista está vacía');
  if (lista.length > MAXIMO_RENGLONES_COTIZACION) {
    throw new DatoInvalido('renglones', `La cotización no puede tener más de ${MAXIMO_RENGLONES_COTIZACION} renglones`);
  }
  const renglones = lista.map((r, i): RenglonSolicitado => {
    const campo = `renglones[${i}]`;
    if (!objeto(r)) throw new DatoInvalido(campo, `Renglón ${i + 1}: datos no válidos`);
    const cantidad = r.cantidad;
    if (typeof cantidad !== 'number' || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAXIMA_CANTIDAD_COTIZACION) {
      throw new DatoInvalido(`${campo}.cantidad`,
        `Renglón ${i + 1}: la cantidad debe ser un número entero entre 1 y ${MAXIMA_CANTIDAD_COTIZACION.toLocaleString('es-MX')}`);
    }
    return {
      pedida: texto(r.pedida, `${campo}.pedida`, `la pieza del renglón ${i + 1}`, { max: MAXIMO_PEDIDA })!,
      marca: opcional(r.marca, `${campo}.marca`, `la marca del renglón ${i + 1}`, 60),
      parte: opcional(r.parte, `${campo}.parte`, `el número de parte del renglón ${i + 1}`, 100),
      cantidad,
    };
  });
  return { correo, nombre, empresa, telefono, renglones };
}

// ---------- cotizacion ----------

// Cada renglon con el precio, la existencia y la entrega del catalogo del servidor.
function cotizarRenglones(
  renglones: RenglonSolicitado[], catalogo: CatalogoServidor, ahora: Date,
): RenglonCotizado[] {
  return renglones.map((r): RenglonCotizado => {
    const p = r.marca && r.parte ? catalogo.buscar(r.parte, r.marca) : null;
    const base = { pedida: r.pedida, cantidad: r.cantidad };
    if (!p) return { ...base, estado: 'SIN_COINCIDENCIA' };
    if (p.soloCotizar || !(p.precioVenta > 0)) {
      return { ...base, estado: 'POR_COTIZAR', marca: p.marca, parte: p.numeroDeParte };
    }
    const existenciaLocal = p.existenciaLocal ?? 0;
    const aviso = avisoDeEntrega({
      marca: p.marca, cantidad: r.cantidad, existenciaLocal, existenciaTotal: p.existenciaTotal, ahora,
    });
    return {
      ...base, estado: 'CON_PRECIO', marca: p.marca, parte: p.numeroDeParte,
      precioUnitario: p.precioVenta, importe: redondear(p.precioVenta * r.cantidad),
      existenciaLocal, existenciaTotal: p.existenciaTotal, entrega: TEXTO_AVISO[aviso],
    };
  });
}

async function crearCotizacion(request: Request, deps: DependenciasCrearCotizacion): Promise<Response> {
  if (request.method !== 'POST') return error(405, 'Método no permitido');
  const ajena = rechazarSolicitudAjena(request, deps.config.urlSitio);
  if (ajena) return ajena;
  const limite = revisarLimite(deps.limitador ?? limitadorCotizaciones, ipDelCliente(request, deps.ipSocket));
  if (limite) return limite;
  const cuerpoTexto = await leerCuerpo(request, LIMITE_CUERPO_COTIZACION_BYTES);
  if (cuerpoTexto === null) return error(413, 'La lista es demasiado grande');
  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(cuerpoTexto);
  } catch {
    return error(400, 'No se pudieron leer los datos de la cotización', { campo: '' });
  }
  let s: Solicitud;
  try {
    s = validar(cuerpo);
  } catch (e) {
    if (e instanceof DatoInvalido) return error(400, e.message, { campo: e.campo });
    throw e;
  }

  const fecha = (deps.ahora ?? (() => new Date()))();
  const renglones = cotizarRenglones(s.renglones, deps.catalogo, fecha);
  // Sin envio: se calcula al confirmar el pedido.
  const { subtotal, iva, total } = montosDelPedido(
    renglones.reduce((t, r) => t + (r.importe ?? 0), 0), 0,
  );
  // Al carrito solo lo que tiene precio y existencia para la cantidad pedida.
  const paraCarrito: RenglonCarrito[] = renglones
    .filter((r) => r.estado === 'CON_PRECIO' && r.cantidad <= (r.existenciaTotal ?? 0))
    .map((r) => ({ marca: r.marca!, parte: r.parte!, cantidad: r.cantidad }));
  const carrito = cargaCarrito(paraCarrito);
  const folio = (deps.generarFolio ?? (() => generarFolio('C')))();
  const cotizacion: Cotizacion = {
    folio, fecha, correo: s.correo, nombre: s.nombre, empresa: s.empresa, telefono: s.telefono,
    renglones, subtotal, iva, total,
    urlCarrito: carrito.renglones > 0 ? `${deps.config.urlSitio}/?cot=${carrito.carga}` : null,
    renglonesCarrito: carrito.renglones, carritoRecortado: carrito.recortada,
  };

  // Ventas recibe copia oculta (la misma lista que el aviso de pedido pagado) y
  // las respuestas del cliente llegan a su primer correo.
  const ventas = deps.config.correoPedidos;
  const correo: Correo = {
    para: s.correo,
    ...correoCotizacion(cotizacion),
    ...(ventas ? { responderA: listaDeCorreos(ventas)[0], copiaOculta: ventas } : {}),
  };
  const enviar = deps.enviar ?? ((c: Correo) => enviarCorreo(c, deps.config, deps.fetchFn));
  try {
    await enviar(correo);
  } catch (e) {
    console.error(`No se pudo enviar la cotización ${folio}:`, (e as Error).message);
    return error(502, 'No se pudo enviar la cotización por correo. Intente de nuevo o mándenos su lista por correo.');
  }
  // Sin datos personales: solo folio y renglones.
  console.info(`Cotización ${folio} enviada: ${renglones.length} renglones`);
  return Response.json({ folio, enviado: true }, { status: 201 });
}

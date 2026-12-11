// POST /api/pedidos: la pagina manda cliente, direccion, factura (opcional) y
// las piezas del carrito (numero de parte, marca, cantidad). El servidor revisa
// existencia y calcula todos los montos con el catalogo vigente: el navegador
// nunca manda precios. Responde 201 {folio, subtotal, envio, envio_con_iva,
// envio_por_cotizar, iva, total}: `envio` va sin IVA (171.55) y `envio_con_iva`
// es lo que paga el cliente ($199, IVA incluido); subtotal + envio + iva = total.
//
// Errores {error: "mensaje para el cliente"}:
//   400 datos invalidos (con `campo`), 413 cuerpo de mas de 100 KB, 405 metodo,
//   403 origen distinto de URL_SITIO, 415 sin Content-Type application/json,
//   429 demasiados pedidos de la misma IP (con Retry-After),
//   409 {error, renglones:[{numero_de_parte, marca, disponible, motivo}]} cuando
//   una pieza no existe, no tiene existencia suficiente o solo se cotiza.
import { randomBytes } from 'node:crypto';
import { envioDelPedido, montosDelPedido } from '../nucleo/entrega.ts';
import { normalizarMarca, redondear } from '../nucleo/precios.ts';
import type { ConfiguracionPagos } from '../pagos/configuracion-pagos.ts';
import type { DatosFactura, DireccionEnvio, Pedido, RenglonPedido, RepositorioPedidos } from '../pagos/pedidos.ts';
import type { CatalogoServidor } from './catalogo-servidor.ts';
import { conCors } from './cors.ts';
import { ipDelCliente, LIMITE_PEDIDOS, LimitadorPorIp, revisarLimite } from './limitador.ts';
import { leerCuerpo, rechazarSolicitudAjena } from './solicitud.ts';

export interface DependenciasCrearPedido {
  config: Pick<ConfiguracionPagos, 'urlSitio'>;
  repositorio: RepositorioPedidos;
  catalogo: CatalogoServidor;
  generarFolio?: () => string;
  ahora?: () => Date;
  limitador?: LimitadorPorIp;
  ipSocket?: string | null;    // IP del socket, la pasa el adaptador
}

// Compartido por todas las solicitudes de este proceso (ver limitador.ts).
const limitadorPedidos = new LimitadorPorIp(LIMITE_PEDIDOS);

export const LIMITE_CUERPO_BYTES = 100 * 1024;
export const MAXIMO_RENGLONES = 100;
export const MAXIMA_CANTIDAD = 9999;
const INTENTOS_FOLIO = 10;

// Sin caracteres que se confunden al dictarlos o leerlos: 0/O, 1/I/L.
export const ALFABETO_FOLIO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

// D-XXXXXXXX para pedidos; C-XXXXXXXX para cotizaciones (crear-cotizacion.ts).
export function generarFolio(prefijo = 'D'): string {
  let s = '';
  // 248 = 31 x 8: se descartan los bytes mayores para no cargar el azar hacia ninguna letra.
  while (s.length < 8) {
    for (const b of randomBytes(16)) {
      if (b < 248 && s.length < 8) s += ALFABETO_FOLIO[b % ALFABETO_FOLIO.length];
    }
  }
  return `${prefijo}-${s}`;
}

const error = (status: number, mensaje: string, extra: Record<string, unknown> = {}) =>
  Response.json({ error: mensaje, ...extra }, { status });

export function manejarCrearPedido(request: Request, deps: DependenciasCrearPedido): Promise<Response> {
  return conCors(request, deps.config.urlSitio, () => crearPedido(request, deps));
}

// ---------- validacion ----------

export class DatoInvalido extends Error {
  campo: string;
  constructor(campo: string, mensaje: string) {
    super(mensaje);
    this.campo = campo;
  }
}

interface OpcionesTexto { requerido?: boolean; max?: number }

export function texto(v: unknown, campo: string, nombre: string, { requerido = true, max = 200 }: OpcionesTexto = {}): string | null {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) {
    if (requerido) throw new DatoInvalido(campo, `Falta ${nombre}`);
    return null;
  }
  if (typeof v !== 'string') throw new DatoInvalido(campo, `Revisa ${nombre}: no es válido`);
  const t = v.trim().replace(/\s+/g, ' ');
  if (t.length > max) throw new DatoInvalido(campo, `Revisa ${nombre}: es demasiado largo (máximo ${max} caracteres)`);
  return t;
}

const requerido = (v: unknown, campo: string, nombre: string, max?: number) => texto(v, campo, nombre, { max })!;

export const objeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// Sin comas ni espacios: un correo con coma mandaria la confirmacion a varios buzones.
export const RE_CORREO = /^[^\s@,;<>()"'[\]\\]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/i;
const RE_CODIGO_POSTAL = /^\d{5}$/;
// Persona moral: 3 letras + fecha + homoclave (12); persona fisica: 4 letras (13).
const RE_RFC = /^[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}$/;

function codigoPostal(v: unknown, campo: string): string {
  const cp = requerido(v, campo, 'el código postal', 10);
  if (!RE_CODIGO_POSTAL.test(cp)) throw new DatoInvalido(campo, 'El código postal debe tener 5 dígitos');
  return cp;
}

function telefono(v: unknown): string {
  const campo = 'cliente.telefono';
  const t = requerido(v, campo, 'el teléfono', 30);
  let digitos = t.replace(/[\s\-().]/g, '').replace(/^\+/, '');
  if (/^\d{12}$/.test(digitos) && digitos.startsWith('52')) digitos = digitos.slice(2);
  if (!/^\d{10}$/.test(digitos)) throw new DatoInvalido(campo, 'El teléfono debe tener 10 dígitos');
  return digitos;
}

function factura(v: unknown): DatosFactura | null {
  if (v === undefined || v === null) return null;
  if (!objeto(v)) throw new DatoInvalido('factura', 'Revisa los datos de facturación');
  const rfc = requerido(v.rfc, 'factura.rfc', 'el RFC', 20).toUpperCase().replace(/[\s-]/g, '');
  if (!RE_RFC.test(rfc)) throw new DatoInvalido('factura.rfc', 'El RFC no es válido (12 o 13 caracteres)');
  return {
    rfc,
    razon_social: requerido(v.razon_social, 'factura.razon_social', 'la razón social', 300),
    regimen: texto(v.regimen, 'factura.regimen', 'el régimen fiscal', { requerido: false, max: 100 }),
    uso_cfdi: texto(v.uso_cfdi, 'factura.uso_cfdi', 'el uso del CFDI', { requerido: false, max: 100 }),
    codigo_postal: codigoPostal(v.codigo_postal, 'factura.codigo_postal'),
  };
}

interface RenglonSolicitado { numero_de_parte: string; marca: string; cantidad: number }

interface Solicitud {
  nombre: string;
  correo: string;
  telefono: string;
  direccion: DireccionEnvio;
  factura: DatosFactura | null;
  renglones: RenglonSolicitado[];
}

function validar(cuerpo: unknown): Solicitud {
  if (!objeto(cuerpo)) throw new DatoInvalido('', 'Faltan los datos del pedido');
  const c = objeto(cuerpo.cliente) ? cuerpo.cliente : {};
  const d = objeto(cuerpo.direccion) ? cuerpo.direccion : {};

  const nombre = requerido(c.nombre, 'cliente.nombre', 'el nombre', 120);
  const correo = requerido(c.correo, 'cliente.correo', 'el correo', 254);
  if (!RE_CORREO.test(correo)) throw new DatoInvalido('cliente.correo', 'El correo no es válido');
  const tel = telefono(c.telefono);

  const calle = requerido(d.calle, 'direccion.calle', 'la calle y número');
  const colonia = texto(d.colonia, 'direccion.colonia', 'la colonia', { requerido: false });
  const ciudad = requerido(d.ciudad, 'direccion.ciudad', 'la ciudad o municipio');
  const estado = requerido(d.estado, 'direccion.estado', 'el estado');
  const cp = codigoPostal(d.codigo_postal, 'direccion.codigo_postal');
  const referencias = texto(d.referencias, 'direccion.referencias', 'las referencias', { requerido: false, max: 500 });
  const direccion: DireccionEnvio = {
    calle, ...(colonia ? { colonia } : {}), ciudad, estado, codigo_postal: cp, ...(referencias ? { referencias } : {}),
  };

  const fact = factura(cuerpo.factura);

  const lista = cuerpo.renglones;
  if (!Array.isArray(lista) || lista.length === 0) throw new DatoInvalido('renglones', 'El carrito está vacío');
  if (lista.length > MAXIMO_RENGLONES) {
    throw new DatoInvalido('renglones', `El pedido no puede tener más de ${MAXIMO_RENGLONES} piezas distintas`);
  }
  const renglones = lista.map((r, i): RenglonSolicitado => {
    const campo = `renglones[${i}]`;
    if (!objeto(r)) throw new DatoInvalido(campo, `Pieza ${i + 1}: datos no válidos`);
    const cantidad = r.cantidad;
    if (typeof cantidad !== 'number' || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAXIMA_CANTIDAD) {
      throw new DatoInvalido(`${campo}.cantidad`, `Pieza ${i + 1}: la cantidad debe ser un número entero entre 1 y ${MAXIMA_CANTIDAD}`);
    }
    return {
      numero_de_parte: requerido(r.numero_de_parte, `${campo}.numero_de_parte`, `el número de parte de la pieza ${i + 1}`, 100),
      marca: requerido(r.marca, `${campo}.marca`, `la marca de la pieza ${i + 1}`, 60),
      cantidad,
    };
  });
  return { nombre, correo, telefono: tel, direccion, factura: fact, renglones };
}

// ---------- pedido ----------

async function crearPedido(request: Request, deps: DependenciasCrearPedido): Promise<Response> {
  if (request.method !== 'POST') return error(405, 'Método no permitido');
  const ajena = rechazarSolicitudAjena(request, deps.config.urlSitio);
  if (ajena) return ajena;
  const limite = revisarLimite(deps.limitador ?? limitadorPedidos, ipDelCliente(request, deps.ipSocket));
  if (limite) return limite;
  const cuerpoTexto = await leerCuerpo(request, LIMITE_CUERPO_BYTES);
  if (cuerpoTexto === null) return error(413, 'El pedido es demasiado grande');
  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(cuerpoTexto);
  } catch {
    return error(400, 'No se pudieron leer los datos del pedido', { campo: '' });
  }
  let s: Solicitud;
  try {
    s = validar(cuerpo);
  } catch (e) {
    if (e instanceof DatoInvalido) return error(400, e.message, { campo: e.campo });
    throw e;
  }

  // La misma pieza dos veces en el carrito se junta en un renglon.
  const juntos = new Map<string, RenglonSolicitado>();
  for (const r of s.renglones) {
    const llave = `${normalizarMarca(r.marca)}|${r.numero_de_parte.toUpperCase()}`;
    const previo = juntos.get(llave);
    if (previo) previo.cantidad += r.cantidad;
    else juntos.set(llave, { ...r });
  }

  const renglones: RenglonPedido[] = [];
  const pesos: (number | null)[] = [];
  const noDisponibles: { numero_de_parte: string; marca: string; disponible: number; motivo: string }[] = [];
  for (const r of juntos.values()) {
    const p = deps.catalogo.buscar(r.numero_de_parte, r.marca);
    const falta = (disponible: number, motivo: string) =>
      noDisponibles.push({ numero_de_parte: r.numero_de_parte, marca: r.marca, disponible, motivo });
    if (!p) { falta(0, 'NO_EXISTE'); continue; }
    if (p.soloCotizar || !(p.precioVenta > 0)) { falta(0, 'SOLO_COTIZAR'); continue; }
    if (r.cantidad > p.existenciaTotal) { falta(Math.max(0, p.existenciaTotal), 'SIN_EXISTENCIA'); continue; }
    renglones.push({
      numero_de_parte: p.numeroDeParte, marca: p.marca, cantidad: r.cantidad,
      precio_unitario: p.precioVenta, costo_unitario: p.costo,
    });
    pesos.push(p.pesoKg);
  }
  if (noDisponibles.length > 0) {
    return error(409, 'Algunas piezas ya no están disponibles en la cantidad que pediste. Revisa tu carrito.', {
      renglones: noDisponibles,
    });
  }

  // Montos: siempre del catalogo del servidor.
  const costoTotal = redondear(renglones.reduce((t, r) => t + (r.costo_unitario ?? 0) * r.cantidad, 0));
  const calculo = envioDelPedido(renglones.map((r, i) => ({ precio: r.precio_unitario, cantidad: r.cantidad, pesoKg: pesos[i] })));
  // El envio de $199 ya trae IVA: total = piezas con IVA + 199 exactos.
  const { subtotal, envio, envioConIva, iva, total } = montosDelPedido(
    renglones.reduce((t, r) => t + r.precio_unitario * r.cantidad, 0),
    calculo.tipo === 'COBRADO' ? calculo.costoSinIva : 0,
  );

  const base: Omit<Pedido, 'folio'> = {
    nombre: s.nombre,
    correo: s.correo,
    telefono: s.telefono,
    direccion_envio: s.direccion,
    estado: 'PENDIENTE_DE_PAGO',
    creado: (deps.ahora ?? (() => new Date()))(),
    subtotal, envio, envio_por_cotizar: calculo.tipo === 'A_COTIZAR', iva, total,
    costo_total: costoTotal,
    utilidad: redondear(subtotal - costoTotal),
    factura: s.factura,
    pago_id: null, pago_estado: null, pago_neto: null, pagado: null, aviso_enviado: null,
    renglones,
  };

  const nuevoFolio = deps.generarFolio ?? generarFolio;
  try {
    for (let i = 0; i < INTENTOS_FOLIO; i++) {
      const folio = nuevoFolio();
      if (await deps.repositorio.crear({ ...base, folio })) {
        return Response.json({
          folio, subtotal, envio, envio_con_iva: envioConIva, envio_por_cotizar: base.envio_por_cotizar, iva, total,
        }, { status: 201 });
      }
    }
    console.error(`No se encontró un folio libre en ${INTENTOS_FOLIO} intentos`);
  } catch (e) {
    console.error('No se pudo guardar el pedido:', e);
  }
  return error(500, 'No se pudo guardar el pedido. Intenta de nuevo en unos minutos.');
}

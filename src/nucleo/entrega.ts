import {
  COSTO_ENVIO_CON_IVA, HORA_CORTE_ENVIO, IVA, MARCAS_SOLO_CONSULTA, MINIMO_ENVIO_GRATIS,
  PESO_MAXIMO_ENVIO_GRATIS_KG, ZONA_HORARIA,
} from './configuracion.ts';
import { normalizarMarca, redondear } from './precios.ts';

// Envio sin IVA: 199 / 1.16 = 171.55. Es lo que se guarda en el pedido.
export const COSTO_ENVIO_SIN_IVA = redondear(COSTO_ENVIO_CON_IVA / (1 + IVA));

// Lo que paga el cliente por el envio guardado en un pedido (sin IVA). El
// envio vigente da exactamente COSTO_ENVIO_CON_IVA: 171.55 x 1.16 no se usa,
// para que un cambio de tarifa nunca cobre centavos de mas o de menos.
export function envioConIva(envioSinIva: number): number {
  if (envioSinIva <= 0) return 0;
  return envioSinIva === COSTO_ENVIO_SIN_IVA ? COSTO_ENVIO_CON_IVA : redondear(envioSinIva * (1 + IVA));
}

export interface MontosPedido {
  subtotal: number;      // piezas, sin IVA
  envio: number;         // sin IVA (COSTO_ENVIO_SIN_IVA o 0)
  envioConIva: number;   // lo que paga el cliente de envio (COSTO_ENVIO_CON_IVA o 0)
  iva: number;           // total - subtotal - envio: la suma cuadra al centavo
  total: number;         // redondear(subtotal x 1.16) + envioConIva
}

// Montos de un pedido. El envio ya trae IVA, asi que el total es el de las
// piezas con IVA mas el envio exacto, y el IVA guardado es lo que falta para
// cuadrar: subtotal + envio + iva = total, siempre al centavo.
export function montosDelPedido(subtotalSinIva: number, envioSinIva: number): MontosPedido {
  const subtotal = redondear(subtotalSinIva);
  const envio = envioSinIva > 0 ? redondear(envioSinIva) : 0;
  const conIva = envioConIva(envio);
  const total = redondear(redondear(subtotal * (1 + IVA)) + conIva);
  const iva = redondear(total - subtotal - envio);
  return { subtotal, envio, envioConIva: conIva, iva, total };
}

export type AvisoEntrega =
  | 'ENVIA_HOY'            // sale hoy mismo; el resto es tiempo de paqueteria
  | 'ENVIA_SIGUIENTE_DIA'  // hay en CDMX pero ya paso el corte o no es dia habil
  | 'MAYOR_TIEMPO'         // parte o todo viene de otra sucursal
  | 'CONSULTAR'            // se atiende por formulario (Martin)
  | 'SIN_EXISTENCIA';      // la cantidad pedida no se cubre ni sumando sucursales

export interface EntradaEntrega {
  marca: string;
  cantidad: number;
  existenciaLocal: number;   // DIBSA CDMX, o inventario propio en ISB
  existenciaTotal: number;   // suma de todas las sucursales
  ahora?: Date;
}

// Hora y dia de la semana en Mexico, sin depender de la zona del servidor.
export function horaLocal(fecha: Date, zona = ZONA_HORARIA) {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: zona, weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  }).formatToParts(fecha);
  const v = (t: string) => partes.find((p) => p.type === t)!.value;
  const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(v('weekday'));
  return { dia, hora: Number(v('hour')), minuto: Number(v('minute')) };
}

export const esDiaHabil = (dia: number) => dia >= 1 && dia <= 5;

export function avisoDeEntrega(e: EntradaEntrega): AvisoEntrega {
  if (!Number.isInteger(e.cantidad) || e.cantidad < 1) throw new Error('Cantidad no valida');
  if (MARCAS_SOLO_CONSULTA.has(normalizarMarca(e.marca))) return 'CONSULTAR';
  if (e.cantidad > e.existenciaTotal) return 'SIN_EXISTENCIA';
  if (e.cantidad > e.existenciaLocal) return 'MAYOR_TIEMPO';
  const { dia, hora } = horaLocal(e.ahora ?? new Date());
  return esDiaHabil(dia) && hora < HORA_CORTE_ENVIO ? 'ENVIA_HOY' : 'ENVIA_SIGUIENTE_DIA';
}

export const TEXTO_AVISO: Record<AvisoEntrega, string> = {
  ENVIA_HOY: 'Entrega inmediata: se envía hoy mismo. El tiempo restante es el de la paquetería.',
  ENVIA_SIGUIENTE_DIA: 'Entrega inmediata: se envía el siguiente día hábil.',
  MAYOR_TIEMPO: 'Mayor tiempo de entrega: parte de este material viene de otra sucursal.',
  CONSULTAR: 'Consultar tiempo de entrega.',
  SIN_EXISTENCIA: 'No hay existencia suficiente para esa cantidad.',
};

export type AvisoEnvio = 'ENVIO_GRATIS' | 'ENVIO_A_COTIZAR' | 'PESO_POR_CONFIRMAR';

// Peso "por confirmar": pieza grande sin peso conocido. Su envio se cotiza.
export const PESO_POR_CONFIRMAR_KG = -1;

export function avisoDeEnvio(pesoKg: number | null | undefined): AvisoEnvio {
  if (pesoKg == null || pesoKg < 0) return 'PESO_POR_CONFIRMAR';
  return pesoKg <= PESO_MAXIMO_ENVIO_GRATIS_KG ? 'ENVIO_GRATIS' : 'ENVIO_A_COTIZAR';
}

// Cuenta regresiva para el corte de envio (hora de Mexico, lunes a viernes).
export function tiempoParaCorte(ahora: Date): {
  saleHoy: boolean; minutosRestantes: number; siguienteSalida: 'HOY' | 'SIGUIENTE_DIA_HABIL';
} {
  const { dia, hora, minuto } = horaLocal(ahora);
  const minutos = HORA_CORTE_ENVIO * 60 - (hora * 60 + minuto);
  const saleHoy = esDiaHabil(dia) && minutos > 0;
  return {
    saleHoy,
    minutosRestantes: saleHoy ? minutos : 0,
    siguienteSalida: saleHoy ? 'HOY' : 'SIGUIENTE_DIA_HABIL',
  };
}

export interface RenglonEnvio { precio: number; cantidad: number; pesoKg?: number | null }

export interface EnvioDelPedido {
  tipo: 'GRATIS' | 'COBRADO' | 'A_COTIZAR';
  costo: number;             // lo que paga el cliente, IVA incluido ($199 o 0)
  costoSinIva: number;       // el mismo envio sin IVA (171.55 o 0), el que se guarda
  subtotal: number;          // antes de IVA
  faltaParaGratis: number;
  avance: number;            // 0 a 1 hacia el minimo de envio gratis
}

const aCentavos = (n: number) => Math.round(n * 100) / 100;

// Envio gratis desde el minimo; si alguna pieza pesa mas del tope, o su peso
// esta por confirmar (pesoKg < 0), se cotiza aparte. Peso desconocido (null)
// cuenta como ligero.
export function envioDelPedido(renglones: RenglonEnvio[]): EnvioDelPedido {
  const subtotal = aCentavos(renglones.reduce((t, r) => t + r.precio * r.cantidad, 0));
  const avance = Math.min(1, subtotal / MINIMO_ENVIO_GRATIS);
  const pesado = renglones.some((r) => r.pesoKg != null && (r.pesoKg > PESO_MAXIMO_ENVIO_GRATIS_KG || r.pesoKg < 0));
  if (pesado) return { tipo: 'A_COTIZAR', costo: 0, costoSinIva: 0, subtotal, faltaParaGratis: 0, avance };
  if (subtotal >= MINIMO_ENVIO_GRATIS) return { tipo: 'GRATIS', costo: 0, costoSinIva: 0, subtotal, faltaParaGratis: 0, avance };
  const vacio = renglones.length === 0;
  return {
    tipo: 'COBRADO',
    costo: vacio ? 0 : COSTO_ENVIO_CON_IVA,
    costoSinIva: vacio ? 0 : COSTO_ENVIO_SIN_IVA,
    subtotal,
    faltaParaGratis: aCentavos(MINIMO_ENVIO_GRATIS - subtotal),
    avance,
  };
}

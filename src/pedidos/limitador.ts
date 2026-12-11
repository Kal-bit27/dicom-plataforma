// Limite de solicitudes por IP para /api/pedidos, /api/pagos/crear y /api/cotizaciones: evita que
// un solo cliente llene la base de pedidos o abra preferencias de pago sin fin.
//
// Vive en la memoria del proceso. En un servidor sin estado (serverless) cada
// instancia lleva su propia cuenta, asi que este limite es solo una primera
// barrera: tambien hay que configurar el limitador de la plataforma (por
// ejemplo, las reglas de firewall o rate limiting del hosting).

export interface OpcionesLimitador {
  maximo: number;          // solicitudes permitidas por ventana
  ventanaMs: number;
  ahora?: () => number;    // ms; para las pruebas
  maximoClaves?: number;   // tope de IPs recordadas (memoria acotada)
}

export type ResultadoLimite = { permitido: true } | { permitido: false; reintentarEnSeg: number };

export class LimitadorPorIp {
  private readonly maximo: number;
  private readonly ventanaMs: number;
  private readonly ahora: () => number;
  private readonly maximoClaves: number;
  // IP -> momentos (ms) de sus solicitudes dentro de la ventana, del mas viejo al mas nuevo.
  private readonly solicitudes = new Map<string, number[]>();

  constructor({ maximo, ventanaMs, ahora = Date.now, maximoClaves = 10_000 }: OpcionesLimitador) {
    this.maximo = maximo;
    this.ventanaMs = ventanaMs;
    this.ahora = ahora;
    this.maximoClaves = maximoClaves;
  }

  get claves(): number { return this.solicitudes.size; }

  // Cuenta la solicitud si cabe en la ventana; si no, dice en cuantos segundos reintentar.
  intentar(clave: string): ResultadoLimite {
    const ahora = this.ahora();
    const desde = ahora - this.ventanaMs;
    const previas = (this.solicitudes.get(clave) ?? []).filter((t) => t > desde);
    if (previas.length >= this.maximo) {
      this.solicitudes.set(clave, previas);
      return { permitido: false, reintentarEnSeg: Math.max(1, Math.ceil((previas[0] + this.ventanaMs - ahora) / 1000)) };
    }
    previas.push(ahora);
    // Al final del Map: las claves quedan ordenadas por su ultima solicitud.
    this.solicitudes.delete(clave);
    this.solicitudes.set(clave, previas);
    if (this.solicitudes.size > this.maximoClaves) this.podar(desde);
    return { permitido: true };
  }

  // Quita las IPs sin solicitudes en la ventana; si aun sobran, las de actividad mas vieja.
  private podar(desde: number): void {
    for (const [k, tiempos] of this.solicitudes) {
      if (tiempos[tiempos.length - 1] <= desde) this.solicitudes.delete(k);
    }
    for (const k of this.solicitudes.keys()) {
      if (this.solicitudes.size <= this.maximoClaves) break;
      this.solicitudes.delete(k);
    }
  }
}

// IP del cliente: el primer valor de x-forwarded-for (lo pone el proxy o la
// plataforma), si no la del socket que pasa el adaptador. Sin ninguna, todas
// esas solicitudes comparten una sola cuenta.
export function ipDelCliente(request: Request, ipSocket?: string | null): string {
  const reenviada = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return reenviada || ipSocket?.trim() || 'desconocida';
}

const DIEZ_MINUTOS_MS = 10 * 60 * 1000;
export const LIMITE_PEDIDOS = { maximo: 10, ventanaMs: DIEZ_MINUTOS_MS };
export const LIMITE_CREAR_PAGO = { maximo: 30, ventanaMs: DIEZ_MINUTOS_MS };
// /api/cotizaciones manda un correo a la direccion que escribe quien llama: tope bajo.
export const LIMITE_COTIZACIONES = { maximo: 5, ventanaMs: DIEZ_MINUTOS_MS };

// Respuesta 429 con Retry-After, o null si la solicitud cabe en el limite.
export function revisarLimite(limitador: LimitadorPorIp, clave: string): Response | null {
  const r = limitador.intentar(clave);
  if (r.permitido) return null;
  return Response.json(
    { error: 'Demasiadas solicitudes. Espere unos minutos e intente de nuevo.' },
    { status: 429, headers: { 'Retry-After': String(r.reintentarEnSeg) } },
  );
}

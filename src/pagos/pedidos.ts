// Pedido tal como lo necesita el cobro. Refleja las columnas de las tablas
// `pedidos` y `pedido_renglones` de db/esquema.sql. La capa de base de datos
// (Supabase) aun no existe: por ahora hay un repositorio en memoria.

export type EstadoPedido = 'PENDIENTE_DE_PAGO' | 'PAGADO' | 'ENVIADO' | 'ENTREGADO' | 'CANCELADO';

// Columna jsonb `direccion_envio`. PROVISIONAL: la forma final la fija el
// formulario de compra.
export interface DireccionEnvio {
  calle: string;              // calle y numero
  colonia?: string;
  ciudad: string;
  estado: string;
  codigo_postal: string;
  referencias?: string;
}

export interface RenglonPedido {
  numero_de_parte: string;
  marca: string;
  cantidad: number;
  precio_unitario: number;    // al cliente, sin IVA
}

export interface Pedido {
  folio: string;
  nombre: string;
  correo: string;
  telefono: string | null;
  direccion_envio: DireccionEnvio;
  estado: EstadoPedido;
  subtotal: number;
  iva: number;
  total: number;              // con IVA: lo que se cobra
  costo_total: number;        // interno
  utilidad: number | null;    // interno
  pago_id: string | null;     // identificador del pago en Mercado Pago
  pago_estado: string | null; // ultimo estado reportado por Mercado Pago
  pago_neto: number | null;   // interno: lo que deposita Mercado Pago tras comisiones
  pagado: Date | null;
  aviso_enviado: Date | null; // cuando se mandaron los correos de pedido pagado
  renglones: RenglonPedido[];
}

export interface DatosPago {
  pagoId: string;
  pagadoEn: Date;
  pagoEstado?: string;
  pagoNeto?: number | null;
}

export interface RepositorioPedidos {
  buscarPorFolio(folio: string): Promise<Pedido | null>;
  // Pasa el pedido de PENDIENTE_DE_PAGO a PAGADO. Devuelve false si el pedido
  // no estaba pendiente (ya pagado o cancelado), para que dos notificaciones
  // simultaneas no manden dos veces los correos. En Supabase debe ser un
  // `update ... where folio = $1 and estado = 'PENDIENTE_DE_PAGO'`.
  marcarPagado(folio: string, datos: DatosPago): Promise<boolean>;
  // Registra que los correos de pedido pagado ya salieron.
  marcarAvisoEnviado(folio: string, fecha: Date): Promise<void>;
}

export class RepositorioEnMemoria implements RepositorioPedidos {
  private pedidos = new Map<string, Pedido>();

  constructor(pedidos: Pedido[] = []) {
    for (const p of pedidos) this.pedidos.set(p.folio, structuredClone(p));
  }

  async buscarPorFolio(folio: string): Promise<Pedido | null> {
    const p = this.pedidos.get(folio);
    return p ? structuredClone(p) : null;
  }

  async marcarPagado(folio: string, datos: DatosPago): Promise<boolean> {
    const p = this.pedidos.get(folio);
    if (!p || p.estado !== 'PENDIENTE_DE_PAGO') return false;
    p.estado = 'PAGADO';
    p.pago_id = datos.pagoId;
    p.pagado = datos.pagadoEn;
    p.pago_estado = datos.pagoEstado ?? p.pago_estado;
    p.pago_neto = datos.pagoNeto ?? p.pago_neto;
    return true;
  }

  async marcarAvisoEnviado(folio: string, fecha: Date): Promise<void> {
    const p = this.pedidos.get(folio);
    if (p) p.aviso_enviado = fecha;
  }
}

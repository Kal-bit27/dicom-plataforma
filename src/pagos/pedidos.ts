// Pedido tal como lo necesita el cobro. Refleja las columnas de las tablas
// `pedidos` y `pedido_renglones` de db/esquema.sql. La capa de base de datos
// (Supabase) aun no existe: por ahora hay un repositorio en memoria.

export type EstadoPedido =
  'PENDIENTE_DE_PAGO' | 'PAGADO' | 'ENVIADO' | 'ENTREGADO' | 'CANCELADO' | 'REEMBOLSADO' | 'CONTRACARGO';

// Estados a los que pasa un pedido cuando Mercado Pago revierte su pago.
export type EstadoReverso = 'REEMBOLSADO' | 'CONTRACARGO' | 'CANCELADO';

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

// Columna jsonb `factura`: datos para el CFDI, solo si el cliente pidio factura.
export interface DatosFactura {
  rfc: string;
  razon_social: string;
  regimen: string | null;     // regimen fiscal (clave del SAT)
  uso_cfdi: string | null;
  codigo_postal: string;      // del domicilio fiscal
}

export interface RenglonPedido {
  numero_de_parte: string;
  marca: string;
  cantidad: number;
  precio_unitario: number;    // al cliente, sin IVA
  costo_unitario?: number;    // interno
}

export interface Pedido {
  folio: string;
  nombre: string;
  correo: string;
  telefono: string | null;
  direccion_envio: DireccionEnvio;
  estado: EstadoPedido;
  creado: Date | null;        // columna `creado`; null = pedido viejo sin fecha (se toma como vencido)
  subtotal: number;           // piezas, sin IVA
  envio: number;              // sin IVA (171.55 = $199 con IVA); 0 si es gratis o si se cotiza aparte
  envio_por_cotizar: boolean; // alguna pieza pesa mas del tope: un asesor confirma el envio
  iva: number;                // total - subtotal - envio (incluye el IVA del envio)
  total: number;              // subtotal x 1.16 + $199 de envio: lo que se cobra; = subtotal + envio + iva
  costo_total: number;        // interno
  utilidad: number | null;    // interno: subtotal - costo_total (el envio no es ganancia)
  factura: DatosFactura | null;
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
  // Guarda un pedido nuevo. Devuelve false si el folio ya existe, para generar
  // otro. En Supabase: `insert ... on conflict (folio) do nothing`.
  crear(pedido: Pedido): Promise<boolean>;
  // Pasa el pedido de PENDIENTE_DE_PAGO a PAGADO. Devuelve false si el pedido
  // no estaba pendiente (ya pagado o cancelado), para que dos notificaciones
  // simultaneas no manden dos veces los correos. En Supabase debe ser un
  // `update ... where folio = $1 and estado = 'PENDIENTE_DE_PAGO'`.
  marcarPagado(folio: string, datos: DatosPago): Promise<boolean>;
  // Registra que los correos de pedido pagado ya salieron.
  marcarAvisoEnviado(folio: string, fecha: Date): Promise<void>;
  // Mercado Pago reembolso, contracargo o cancelo el pago `pagoId`: el pedido
  // pasa a `estado` solo si ese es su pago y aun no estaba en ese estado.
  // Devuelve true si cambio, para avisar una sola vez. En Supabase:
  // `update ... where folio = $1 and pago_id = $2 and estado <> $3`.
  marcarReverso(folio: string, pagoId: string, estado: EstadoReverso, pagoEstado: string): Promise<boolean>;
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

  async crear(pedido: Pedido): Promise<boolean> {
    if (this.pedidos.has(pedido.folio)) return false;
    this.pedidos.set(pedido.folio, structuredClone(pedido));
    return true;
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

  async marcarReverso(folio: string, pagoId: string, estado: EstadoReverso, pagoEstado: string): Promise<boolean> {
    const p = this.pedidos.get(folio);
    if (!p || p.pago_id !== pagoId || p.estado === estado) return false;
    p.estado = estado;
    p.pago_estado = pagoEstado;
    return true;
  }
}

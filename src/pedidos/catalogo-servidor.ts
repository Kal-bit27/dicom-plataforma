// Catalogo que consulta el servidor al crear un pedido: precio de venta, costo,
// existencia, peso y si la pieza solo se cotiza. Se arma con las mismas reglas
// que el exportador de la pagina (src/catalogo/exportar.ts), asi que el
// servidor nunca vende algo que la pagina no muestra con precio, ni a otro precio.

import {
  clasificar, esConceptoDeCobro, medidasDe, pesoAproximadoKg, pesoParaEnvio, precioDeProducto, prepararProductos, tipoCotizacion,
  type Medidas,
} from '../catalogo/exportar.ts';
import type { MedidasEstimadas } from '../catalogo/medidas-iso.ts';
import { PESO_POR_CONFIRMAR_KG } from '../nucleo/entrega.ts';
import { aplicarExistenciaIsb, importarDibsa, type ProductoDibsa } from '../nucleo/importar-dibsa.ts';
import { normalizarMarca } from '../nucleo/precios.ts';

export interface ProductoServidor {
  numeroDeParte: string;
  marca: string;
  precioVenta: number;       // al cliente, sin IVA (0 si solo se cotiza)
  costo: number;             // interno: lo que paga DICOM, sin IVA
  existenciaTotal: number;   // suma de sucursales (ISB: inventario propio)
  existenciaLocal?: number;  // CDMX (ISB: inventario propio); la usa la cotizacion
  pesoKg: number | null;     // null = no se conoce; < 0 = por confirmar (envio por cotizar)
  soloCotizar: boolean;      // tambien sin precio ("precio no disponible en linea")
  otrosNombres?: string[];   // tambien se encuentra por estos (KWVE20G3V1 = KWVE 20-G3-V1)
}

export interface CatalogoServidor {
  buscar(numeroDeParte: string, marca: string): ProductoServidor | null;
}

// El servidor de produccion debe pasar `medidas` y `estimadas` (como
// servidor-prueba.ts). Si falta alguna no se puede saber si una pieza es grande,
// asi que toda pieza sin peso conocido va con peso por confirmar (envio por
// cotizar) en vez de venderse como ligera.
export interface OpcionesCatalogoServidor {
  // Medidas ISO por numero de parte (las mismas que usa el exportador).
  medidas?: (numeroDeParte: string) => Medidas | null;
  familia?: (numeroDeParte: string) => string | null;
  // Tamano aproximado para el peso por confirmar (el mismo que usa el exportador).
  estimadas?: (numeroDeParte: string) => MedidasEstimadas | null;
}

const llave = (numeroDeParte: string, marca: string) =>
  `${normalizarMarca(marca)}|${numeroDeParte.trim().toUpperCase()}`;

export class CatalogoEnMemoria implements CatalogoServidor {
  private porLlave = new Map<string, ProductoServidor>();

  constructor(productos: ProductoServidor[]) {
    for (const p of productos) {
      const k = llave(p.numeroDeParte, p.marca);
      if (!this.porLlave.has(k)) this.porLlave.set(k, p);
    }
    // Los otros nombres despues: nunca tapan el numero de parte de otra pieza.
    for (const p of productos) {
      for (const n of p.otrosNombres ?? []) {
        const k = llave(n, p.marca);
        if (!this.porLlave.has(k)) this.porLlave.set(k, p);
      }
    }
  }

  get tamano(): number { return this.porLlave.size; }

  buscar(numeroDeParte: string, marca: string): ProductoServidor | null {
    return this.porLlave.get(llave(numeroDeParte, marca)) ?? null;
  }
}

// Productos ya importados (y con la existencia de ISB aplicada) -> catalogo.
// Lo que no se publica en la pagina no se puede comprar: no entra.
export function catalogoDesdeProductos(
  productos: ProductoDibsa[], opciones: OpcionesCatalogoServidor = {},
): CatalogoEnMemoria {
  const sinTablas = !opciones.medidas || !opciones.estimadas;
  const piezas = prepararProductos(productos).filter((p) => p.publicar === true && !esConceptoDeCobro(p)).map((p): ProductoServidor => {
    const { grupo } = clasificar(p);
    const cot = tipoCotizacion(p, grupo) !== 0;
    const precio = cot ? null : precioDeProducto(p);
    const kg = pesoParaEnvio(p, grupo, pesoAproximadoKg(medidasDe(p, grupo, opciones), grupo), precio?.precioVenta ?? 0, opciones);
    return {
      numeroDeParte: p.numeroDeParte,
      marca: p.marca,
      precioVenta: precio?.precioVenta ?? 0,
      costo: precio?.costo ?? 0,
      existenciaTotal: p.existenciaTotal,
      existenciaLocal: p.existenciaLocal,
      pesoKg: kg !== 0 ? kg : sinTablas && precio ? PESO_POR_CONFIRMAR_KG : null,
      soloCotizar: cot,
      ...(p.otrosNombres.length ? { otrosNombres: [...p.otrosNombres] } : {}),
    };
  });
  return new CatalogoEnMemoria(piezas);
}

// Archivo de DIBSA (y opcionalmente el de ISB) -> catalogo, igual que
// src/catalogo/exportar-cli.ts.
export function catalogoDesdeCsv(
  textoDibsa: string, textoIsb: string | null = null, opciones: OpcionesCatalogoServidor = {},
): CatalogoEnMemoria {
  let { productos } = importarDibsa(textoDibsa);
  if (textoIsb) productos = aplicarExistenciaIsb(productos, textoIsb).productos;
  return catalogoDesdeProductos(productos, opciones);
}

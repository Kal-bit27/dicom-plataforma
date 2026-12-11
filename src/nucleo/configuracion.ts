// Valores de negocio de DICOM. En la plataforma final viven en la base de datos
// y se editan desde el panel; estos son los valores iniciales.

export const IVA = 0.16;

// Costo = precio publicado por DIBSA x factor de la marca (uso interno).
export const FACTOR_POR_DEFECTO = 1.0;
export const FACTORES_POR_MARCA: Record<string, number> = {
  FAG: 0.7695,
  INA: 0.7695,
  SNR: 0.9,
  NKE: 0.9,
  JNS: 0.9,
  SMITH: 0.9,
  FERSA: 0.9,
  NBI: 0.9,
  NB: 0.9,
  CRI: 0.9,
  TRANSLINK: 0.9,
  TIMKEN: 0.9,
  'MC GILL': 0.95,
  MARTIN: 1.1,
};

// Refacciones automotrices (regla de la duena del 2026-12-11: "en kits de
// distribucion no tengo descuento en nada automotriz, entonces solo dale la
// utilidad; LuK es automotriz, algunos FAG son automotrices"): factor 1, aunque
// la marca sea FAG o INA. Ver src/nucleo/automotriz.ts.
export const FACTOR_AUTOMOTRIZ = 1.0;
export const MARCAS_AUTOMOTRICES = new Set(['LUK', 'RUVILLE']);
// Marcas con una parte automotriz: la que tiene numero de parte de solo cifras
// (6 o mas: kits 530..., tensores 531..., mazas 713... y 10xxxx).
export const MARCAS_CON_LINEA_AUTOMOTRIZ = new Set(['FAG', 'INA']);

// Utilidad sobre el costo, definida por la duena (25 %). Editable desde el panel.
export const UTILIDAD_POR_DEFECTO = 0.25;
export const UTILIDAD_ES_PROVISIONAL = false;
// Utilidad de las refacciones automotrices (regla de la duena del 2026-12-11:
// automotriz al 20 %, sin descuento). Precio = DIBSA x FACTOR_AUTOMOTRIZ x 1.20.
// La usan igual la pagina y el servidor (precioDeProducto en exportar.ts).
export const UTILIDAD_AUTOMOTRIZ = 0.20;

// Marcas cuya existencia sale del inventario propio de DICOM (en CDMX) y no de
// DIBSA. El precio sigue saliendo de DIBSA.
export const MARCAS_INVENTARIO_PROPIO = new Set(['ISB']);
// Archivo de existencias de ISB (su precio viene en USD y no se usa).
export const URL_ARCHIVO_ISB = 'https://italiarodamientos.com/wp-content/stock-i.csv';

// Marcas que no se venden directo: se muestran con "Consultar tiempo de entrega".
export const MARCAS_SOLO_CONSULTA = new Set(['MARTIN']);
// Marcas que nunca se publican ni se venden en el portal (pedido de la duena
// el 2026-12-11: "Chrome Steel que no aparezca en el portal").
export const MARCAS_NO_PUBLICAR = new Set(['CROMSTEEL']);
// De Martin solo se publica lo comun.
export const CATEGORIAS_MARTIN_PERMITIDAS = new Set(['BUJE', 'POLEA', 'CATARINA']);

export const SUCURSAL_LOCAL = 'CDMX';
export const SUCURSALES = [
  'CDMX', 'QUERETARO', 'SLP', 'PUEBLA', 'LEON', 'MONTERREY',
  'TOLUCA', 'GUADALAJARA', 'TORREON', 'SALTILLO', 'VERACRUZ',
] as const;

export const ZONA_HORARIA = 'America/Mexico_City';
export const HORA_CORTE_ENVIO = 14; // pedidos pagados antes de las 2:00 pm salen hoy

// Envio: se cobra, y es gratis cuando el subtotal (antes de IVA) llega al minimo.
// Si el pedido incluye una pieza de mas de 30 kg, el envio se cotiza aparte.
export const MINIMO_ENVIO_GRATIS = 2000; // MXN, subtotal antes de IVA
export const PESO_MAXIMO_ENVIO_GRATIS_KG = 30;
// Confirmado por la duena el 2026-12-11: el cliente paga exactamente $199 de
// envio, con el IVA ya incluido (no 199 + IVA). En el pedido el envio se guarda
// sin IVA (COSTO_ENVIO_SIN_IVA en entrega.ts) para desglosar el IVA.
export const COSTO_ENVIO_CON_IVA = 199; // MXN, IVA incluido

// Actualizacion desde DIBSA: lunes a viernes a las 9:00, 15:00 y 19:00, y el
// sabado a las 9:00 y 13:00 (hora del centro de Mexico).
export const HORAS_SINCRONIZACION = [9, 15, 19];
export const HORAS_SINCRONIZACION_SABADO = [9, 13];
export const URL_ARCHIVO_DIBSA = 'https://dibsamexico.com/wp-content/stock.csv';

// Codigos con "/". false: solo se ignoran los de serie/diametro en mm (60/22,
// 62/28, 320/32). true: se ignora todo codigo de rodamiento con "/" (tambien
// juegos cono/taza como 580/572, medidas en pulgadas como CF1/2 y sufijos C3/W33).
export const IGNORAR_TODO_CODIGO_CON_DIAGONAL = false;

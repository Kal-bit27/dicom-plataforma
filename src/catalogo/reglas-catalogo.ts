// Reglas del catalogo que ve la pagina: grupos, nombres visibles, piezas que
// solo se cotizan y la seleccion de "Lo mas pedido". Son constantes para que
// se puedan revisar y ajustar sin tocar el exportador.

export const GRUPOS = [
  'bolas', 'conicos', 'cilindricos', 'esfericos', 'oscilantes', 'angular', 'agujas', 'axiales',
  'chumacera', 'inserto', 'cadena', 'lineal', 'banda', 'reten', 'rotula', 'manguito', 'soporte',
  'seguidor', 'polea', 'catarina', 'buje', 'cople', 'lubricante', 'accesorio', 'otros',
] as const;
export type Grupo = (typeof GRUPOS)[number];

// Grupos de rodamiento: solo estos buscan medidas ISO y llevan peso aproximado.
// El valor es el factor de relleno para el peso (0.65 bolas, 0.75 rodillos).
export const RELLENO_POR_GRUPO: Partial<Record<Grupo, number>> = {
  bolas: 0.65, angular: 0.65, oscilantes: 0.65,
  conicos: 0.75, cilindricos: 0.75, esfericos: 0.75, agujas: 0.75, axiales: 0.75,
};
export const DENSIDAD_ACERO_KG_MM3 = 7.85e-6;

// Nombre visible cuando la nomenclatura no da un tipo.
export const NOMBRE_POR_GRUPO: Record<Grupo, string> = {
  bolas: 'Rodamiento de bolas',
  conicos: 'Rodamiento de rodillos cónicos',
  cilindricos: 'Rodamiento de rodillos cilíndricos',
  esfericos: 'Rodamiento de rodillos esféricos',
  oscilantes: 'Rodamiento de bolas autoalineable',
  angular: 'Rodamiento de bolas de contacto angular',
  agujas: 'Rodamiento de agujas',
  axiales: 'Rodamiento axial',
  chumacera: 'Chumacera',
  inserto: 'Rodamiento de inserto para chumacera',
  cadena: 'Cadena',
  lineal: 'Componente de movimiento lineal',
  banda: 'Banda',
  reten: 'Retén',
  rotula: 'Rótula',
  manguito: 'Manguito',
  soporte: 'Soporte',
  seguidor: 'Seguidor de leva',
  polea: 'Polea',
  catarina: 'Catarina',
  buje: 'Buje',
  cople: 'Cople',
  lubricante: 'Lubricante',
  accesorio: 'Accesorio',
  otros: 'Otro producto',
};
// Pieza de categoria RODAMIENTO cuyo tipo no se pudo leer del numero de parte.
export const NOMBRE_RODAMIENTO_SIN_TIPO = 'Rodamiento';

// Tipo de la nomenclatura -> grupo. Cubre todos los tipos que salen del archivo real.
export const GRUPO_POR_TIPO: Record<string, Grupo> = {
  'Rodamiento rígido de bolas': 'bolas',
  'Rodamiento rígido de bolas con brida': 'bolas',
  'Rodamiento rígido de bolas de dos hileras': 'bolas',
  'Balas (esferas) sueltas': 'accesorio',
  'Rodamiento de rodillos cónicos': 'conicos',
  'Cono de rodamiento de rodillos cónicos': 'conicos',
  'Taza de rodamiento de rodillos cónicos': 'conicos',
  'Juego de cono y taza': 'conicos',
  'Rodamiento de rodillos cilíndricos': 'cilindricos',
  'Rodamiento de rodillos cilíndricos de dos hileras': 'cilindricos',
  'Rodamiento de rodillos cilíndricos de llenado completo': 'cilindricos',
  'Rodamiento de rodillos esféricos': 'esfericos',
  'Rodamiento de bolas autoalineable': 'oscilantes',
  'Rodamiento de bolas de contacto angular': 'angular',
  'Rodamiento de bolas de contacto angular de dos hileras': 'angular',
  'Rodamiento de bolas de contacto de cuatro puntos': 'angular',
  'Rodamiento de agujas': 'agujas',
  'Rodamiento de agujas combinado': 'agujas',
  'Casquillo de agujas': 'agujas',
  'Casquillo de agujas con fondo cerrado': 'agujas',
  'Corona de agujas': 'agujas',
  'Agujas sueltas': 'agujas',
  'Pista interior para rodamiento de agujas': 'agujas',
  'Rodamiento combinado de agujas y rodillos axiales': 'agujas',
  'Rodamiento axial de bolas': 'axiales',
  'Rodamiento axial de bolas de contacto angular': 'axiales',
  'Rodamiento axial de bolas de contacto angular para husillo': 'axiales',
  'Rodamiento axial de rodillos esféricos': 'axiales',
  'Rodamiento axial de rodillos cilíndricos': 'axiales',
  'Corona axial de agujas': 'axiales',
  'Corona axial de rodillos': 'axiales',
  'Arandela axial': 'axiales',
  'Chumacera': 'chumacera',
  'Chumacera de pedestal': 'chumacera',
  'Chumacera de pedestal UCPA': 'chumacera',
  'Chumacera de brida cuadrada': 'chumacera',
  'Chumacera de brida cuadrada corta': 'chumacera',
  'Chumacera de brida ovalada': 'chumacera',
  'Chumacera de brida UCFB': 'chumacera',
  'Chumacera de brida UCFA': 'chumacera',
  'Chumacera colgante UCHA': 'chumacera',
  'Chumacera tensora': 'chumacera',
  'Rodamiento de inserto para chumacera': 'inserto',
  'Soporte de pie bipartido': 'soporte',
  'Sello de laberinto de hule para soporte SNL': 'accesorio',
  'Cadena': 'cadena',
  'Guía lineal': 'lineal',
  'Flecha lineal': 'lineal',
  'Carro de guía lineal': 'lineal',
  'Rótula radial': 'rotula',
  'Terminal de rótula': 'rotula',
  'Manguito de fijación': 'manguito',
  'Seguidor de leva con perno': 'seguidor',
  'Rodillo seguidor tipo yugo': 'seguidor',
  'Rodillo de apoyo': 'seguidor',
  // Unidad de rueda automotriz: no es un rodamiento de catalogo ISO.
  'Maza de rueda': 'otros',
};

// Reglas que van antes de la marca: OPTIBELT vende bandas, pero sus BUJE...
// son bujes (taper lock y QD), no bandas.
export const REGLAS_ANTES_DE_MARCA: ReglaTexto[] = [
  { re: /^BUJE/, grupo: 'buje', soloNumeroDeParte: true, marcas: ['OPTIBELT'] },
];

// Sin tipo de nomenclatura, la marca decide antes que la descripcion.
export const GRUPO_POR_MARCA: Record<string, Grupo> = {
  OPTIBELT: 'banda', JASON: 'banda', GOODYEAR: 'banda',
  'C/R': 'reten', 'FREUDENBERG-NOK': 'reten',
  'MC GILL': 'seguidor',
};

// Sin tipo ni marca, se busca en la descripcion y el numero de parte (en
// mayusculas, "DESCRIPCION NUMERO"). Gana la primera que coincide; el nombre
// es opcional (si falta se usa NOMBRE_POR_GRUPO).
export const RE_REDUCTOR = /\b(MOTOR)?REDUCTOR/;   // tambien decide "solo cotizar"
export interface ReglaTexto { re: RegExp; grupo: Grupo; nombre?: string; soloNumeroDeParte?: boolean; marcas?: string[] }
const MARCAS_CONICOS_PULGADAS = ['TIMKEN', 'FERSA', 'ISB', 'NKE', 'NBI', 'SNR', 'FAG', 'NSK', 'TRANSLINK', 'JNS', 'PFI', 'NTN', 'KOYO'];
export const REGLAS_POR_TEXTO: ReglaTexto[] = [
  { re: RE_REDUCTOR, grupo: 'otros', nombre: 'Reductor de velocidad' },
  { re: /LINEAL|BALL BUSHING/, grupo: 'lineal' },
  { re: /SEGUIDOR|SEGUIFOR|RODILLO (DE )?LEVAS?|RODILLO GUIA|RODILLO DE APOYO/, grupo: 'seguidor' },
  { re: /\bAXIAL/, grupo: 'axiales' },
  { re: /AGUJAS|^CORONA\b/, grupo: 'agujas' },
  { re: /CANDADO|CAND\d/, grupo: 'cadena', nombre: 'Candado para cadena' },
  { re: /COPLE/, grupo: 'cople' },
  { re: /CHUMACERA/, grupo: 'chumacera' },
  { re: /\bSOPORTE|\bBLOCK\b/, grupo: 'soporte' },
  { re: /MANGUITO/, grupo: 'manguito' },
  { re: /^(AHX?|H)\d{4}X?$/, grupo: 'manguito', nombre: 'Manguito', soloNumeroDeParte: true },
  { re: /POLEA/, grupo: 'polea' },
  { re: /CATARINA|SPROCKET/, grupo: 'catarina' },
  { re: /\bBANDA/, grupo: 'banda' },
  { re: /\bRETEN|\bSELLO\b/, grupo: 'reten' },
  { re: /\bGRASA|LUBRICANTE|ACEITE/, grupo: 'lubricante' },
  { re: /HERRAMIENTA|CALENTADOR|EXTRACTOR|\bLLAVE\b/, grupo: 'accesorio', nombre: 'Herramienta' },
  // Rodamientos que la nomenclatura no tipifica pero cuyo numero de parte es inequivoco.
  { re: /^(213|222|223|230|231|232|233|238|239|240|241)\d{2}[A-Z]/, grupo: 'esfericos', soloNumeroDeParte: true },
  { re: /^(HR)?(302|303|313|320|322|323|329|330|331|332)\d{2}/, grupo: 'conicos', soloNumeroDeParte: true, marcas: MARCAS_CONICOS_PULGADAS },
  { re: /^(LM|HM|JLM|JHM|JM|JL|LL|L|M|H|EE|NP|HH|K)\d{4,6}[A-Z]{0,3}(-\d{5}|\/[A-Z]*\d+[A-Z]*)?$/, grupo: 'conicos', soloNumeroDeParte: true, marcas: MARCAS_CONICOS_PULGADAS },
  { re: /^\d{3,5}[A-Z]{0,2}-\d{5}$/, grupo: 'conicos', soloNumeroDeParte: true, marcas: ['TIMKEN'] },
];

// Categoria del importador -> grupo (ultimo recurso).
export const GRUPO_POR_CATEGORIA: Record<string, Grupo> = {
  RODAMIENTO: 'otros', BANDA: 'banda', RETEN: 'reten', CADENA: 'cadena', CHUMACERA: 'chumacera',
  ACCESORIO: 'accesorio', ROTULA: 'rotula', POLEA: 'polea', CATARINA: 'catarina', BUJE: 'buje',
  COPLE: 'cople', LUBRICANTE: 'lubricante', OTROS: 'otros',
};

// ---------- Solo cotizar (regla de la duena del negocio) ----------
// Estas piezas se muestran sin precio y se atienden con un asesor.
export const GRUPOS_SOLO_COTIZAR = new Set<Grupo>(['catarina', 'polea']);
export const MARCAS_SOLO_COTIZAR = new Set([
  'MARTIN',
  // Reductores y motorreductores
  'SEW EURODRIVE', 'TRANSTECNO', 'WEG', 'FALK', 'SUMITOMO',
]);
export const RE_BUJE_QD_TAPER = /\bQD\b|TAPER/;
// Marcas cuyos bujes son todos taper lock o QD (OPTIBELT: BUJE1210-30, BUJESK-1...).
export const MARCAS_BUJE_QD_TAPER = new Set(['OPTIBELT']);

// ---------- Conceptos que no son piezas ----------
// DIBSA trae renglones de cobro o servicio (ENVIOFLETE, FLETEFLETE,
// ANTICIPODELBIENOSERVICIO, CARGOPORORDENMINIMA, GASTOSMISCELANEOS, servicios
// digitales OPTIME...). No se publican ni se venden. Numero de parte: en la
// clave de busqueda (solo letras y cifras), que empiece con la palabra de cobro.
// Descripcion: la palabra completa.
export const RE_CONCEPTO_NUMERO_DE_PARTE = /^(FLETE|ENVIO|ANTICIPO|CARGOPOR|CARGODE|GASTOS?|MANIOBRA|SERVICIO|COMISION|DESCUENTO)/;
export const RE_CONCEPTO_DESCRIPCION = /\b(FLETES?|ENVIOS?|ANTICIPOS?|CARGOS? (POR|DE)|GASTOS?|MANIOBRAS?|SERVICIOS?|COMISION(ES)?)\b/;

// ---------- Peso por confirmar ----------
// Regla pedida por la duena el 2026-12-11: "aparte del precio fijate en el peso;
// si es un balero muy pequenito que esta caro no importa, agregalo al carrito".
// Una pieza sin peso conocido se exporta con kg = PESO_POR_CONFIRMAR_KG (envio
// por cotizar) solo si por su tamano parece grande; si no, se vende normal.
// (Antes: toda pieza sin peso de $20,000 o mas.) Ver pesoParaEnvio en exportar.ts.

// a. Rodamientos: agujero desde el que se cotiza cuando D y B son aproximados.
//    (Y siempre que el peso estimado pase de PESO_MAXIMO_ENVIO_GRATIS_KG.)
export const AGUJERO_MINIMO_RODAMIENTO_GRANDE_MM = 150;
// b. Chumaceras y soportes: agujero desde el que se cotiza.
export const AGUJERO_MINIMO_CHUMACERA_GRANDE_MM = 110;
export const GRUPOS_CHUMACERA = new Set<Grupo>(['chumacera', 'soporte']);
// c. Ultimo recurso, cuando no se puede leer el tamano (conos y tazas en
//    pulgadas, piezas sin designacion conocida): precio de venta sin IVA.
export const PRECIO_MINIMO_PESO_POR_CONFIRMAR = 60_000;
// d. Grupos ligeros por naturaleza: nunca se cotizan por esta regla, salvo
//    cadena desde PRECIO_MINIMO_CADENA_POR_CONFIRMAR.
export const GRUPOS_LIGEROS = new Set<Grupo>([
  'reten', 'banda', 'lubricante', 'accesorio', 'manguito', 'inserto', 'rotula', 'seguidor', 'lineal',
  'buje', 'cople', 'cadena',
]);
export const PRECIO_MINIMO_CADENA_POR_CONFIRMAR = 60_000;
// e. Piezas largas: guias, flechas y husillos de 3 o 6 m (BAW40X6000,
//    TKVD35G3HJLX6000, RS-2005-4G5X3000, TSWW20/4000) no caben en paqueteria
//    aunque el grupo sea "ligero". Largo en mm al final del numero de parte,
//    despues de X, LX o "-" con alguna cifra antes (RBS-5010 no es un largo),
//    o despues de "/" con solo 1 o 2 cifras antes (3872/3820 y K2580/2520 son
//    juegos de cono y taza). Bandas y cadenas no: se enrollan.
export const LONGITUD_MINIMA_POR_CONFIRMAR_MM = 2500;
export const RE_LONGITUD_MM = /\d.*(?:L?X|-)(\d{4})(?:L?$|-Z)|[A-Z]\d{1,2}\/(\d{4})$/;
export const GRUPOS_SIN_LONGITUD = new Set<Grupo>(['banda', 'cadena']);

// ---------- Chumaceras termoplasticas ----------
export const DATO_CAJA_TERMOPLASTICA = 'Caja termoplástica';
export const DATO_INSERTO_INOXIDABLE = 'Inserto de acero inoxidable';
// Misma lectura que la nomenclatura: caja + P al final de las letras (UCFLP205, UCPP206-20).
export const RE_CHUMACERA_TERMOPLASTICA = /^(SS)?(UC|UK)(P|F|FL|T|FC|PA|FB|FA|HA|PE|FE|FLE|FCE)X?P\d{2,3}/;

// ---------- Lo mas pedido ----------
// [marca, la clave empieza con]; se toma la de mas existencia en CDMX.
export const TOP_PEDIDOS: [string, string][] = [
  ['FAG', '62052RS'], ['SKF', '6203'], ['TIMKEN', 'LM11949'], ['ISB', 'UCP205'],
  ['NKE', '62062RS'], ['FERSA', '6204'], ['SNR', '6305'], ['INA', 'NK25'],
];

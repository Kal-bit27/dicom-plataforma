// Medidas principales (mm) de rodamientos de serie estandar, deducidas del
// numero de parte: d = agujero, D = diametro exterior, B = ancho
// (en conicos el ancho total T, en axiales la altura H; en agujas sin aro
// interior d es el diametro bajo las agujas, Fw).
//
// Las medidas salen del plan de dimensiones ISO 15 / ISO 355 / ISO 104, asi que
// piezas equivalentes de distintas marcas comparten medidas (un 6205-2RS mide
// lo mismo en FAG, SKF o Translink). Un dato equivocado es peor que no dar el
// dato: si la designacion no es inequivoca se devuelve null.

export interface MedidasIso { d: number; D: number; B: number }

type Tabla = Map<number, [number, number]>; // d -> [D, B]

// "d D B, d D B, ..." -> tabla por diametro de agujero.
function tabla(texto: string): Tabla {
  const t: Tabla = new Map();
  for (const fila of texto.split(',')) {
    const [d, D, B] = fila.trim().split(/\s+/).map(Number);
    t.set(d, [D, B]);
  }
  return t;
}

// ---------- Tablas por serie de dimensiones (ISO 15) ----------
// Radiales: la misma serie de dimensiones sirve a varios tipos
// (62 rigido = 72 contacto angular = 12 oscilante = NU2 cilindrico).

const SERIE_10 = tabla(`10 26 8, 12 28 8, 15 32 9, 17 35 10, 20 42 12, 22 44 12, 25 47 12, 28 52 12,
  30 55 13, 32 58 13, 35 62 14, 40 68 15, 45 75 16, 50 80 16, 55 90 18, 60 95 18, 65 100 18,
  70 110 20, 75 115 20, 80 125 22, 85 130 22, 90 140 24, 95 145 24, 100 150 24, 105 160 26,
  110 170 28, 120 180 28, 130 200 33, 140 210 33, 150 225 35, 160 240 38, 170 260 42,
  180 280 46, 190 290 46, 200 310 51, 220 340 56, 240 360 56, 260 400 65, 280 420 65,
  300 460 74, 320 480 74`);

const SERIE_02 = tabla(`10 30 9, 12 32 10, 15 35 11, 17 40 12, 20 47 14, 22 50 14, 25 52 15, 28 58 16,
  30 62 16, 32 65 17, 35 72 17, 40 80 18, 45 85 19, 50 90 20, 55 100 21, 60 110 22, 65 120 23,
  70 125 24, 75 130 25, 80 140 26, 85 150 28, 90 160 30, 95 170 32, 100 180 34, 105 190 36,
  110 200 38, 120 215 40, 130 230 40, 140 250 42, 150 270 45, 160 290 48, 170 310 52,
  180 320 52, 190 340 55, 200 360 58`);

const SERIE_03 = tabla(`10 35 11, 12 37 12, 15 42 13, 17 47 14, 20 52 15, 22 56 16, 25 62 17, 28 68 18,
  30 72 19, 32 75 20, 35 80 21, 40 90 23, 45 100 25, 50 110 27, 55 120 29, 60 130 31, 65 140 33,
  70 150 35, 75 160 37, 80 170 39, 85 180 41, 90 190 43, 95 200 45, 100 215 47, 105 225 49,
  110 240 50, 120 260 55, 130 280 58, 140 300 62, 150 320 65, 160 340 68, 170 360 72,
  180 380 75, 190 400 78, 200 420 80`);

const SERIE_04 = tabla(`17 62 17, 20 72 19, 25 80 21, 30 90 23, 35 100 25, 40 110 27, 45 120 29,
  50 130 31, 55 140 33, 60 150 35, 65 160 37, 70 180 42, 75 190 45, 80 200 48, 85 210 52, 90 225 54`);

const SERIE_22 = tabla(`10 30 14, 12 32 14, 15 35 14, 17 40 16, 20 47 18, 25 52 18, 30 62 20, 35 72 23,
  40 80 23, 45 85 23, 50 90 23, 55 100 25, 60 110 28, 65 120 31, 70 125 31, 75 130 31, 80 140 33,
  85 150 36, 90 160 40, 95 170 43, 100 180 46, 110 200 53, 120 215 58, 130 230 64, 140 250 68,
  150 270 73, 160 290 80, 170 310 86, 180 320 86, 190 340 92, 200 360 98, 220 400 108,
  240 440 120, 260 480 130, 280 500 130`);

const SERIE_23 = tabla(`10 35 17, 12 37 17, 15 42 17, 17 47 19, 20 52 21, 25 62 24, 30 72 27, 35 80 31,
  40 90 33, 45 100 36, 50 110 40, 55 120 43, 60 130 46, 65 140 48, 70 150 51, 75 160 55, 80 170 58,
  85 180 60, 90 190 64, 95 200 67, 100 215 73, 110 240 80, 120 260 86, 130 280 93, 140 300 102,
  150 320 108, 160 340 114, 170 360 120, 180 380 126, 190 400 132, 200 420 138, 220 460 145,
  240 500 155, 260 540 165, 280 580 175`);

const SERIE_18 = tabla(`10 19 5, 12 21 5, 15 24 5, 17 26 5, 20 32 7, 25 37 7, 30 42 7, 35 47 7, 40 52 7,
  45 58 7, 50 65 7, 55 72 9, 60 78 10, 65 85 10, 70 90 10, 75 95 10, 80 100 10, 85 110 13,
  90 115 13, 95 120 13, 100 125 13, 105 130 13, 110 140 16, 120 150 16, 130 165 18, 140 175 18,
  150 190 20, 160 200 20, 170 215 22, 180 225 22, 190 240 24, 200 250 24`);

const SERIE_19 = tabla(`10 22 6, 12 24 6, 15 28 7, 17 30 7, 20 37 9, 25 42 9, 30 47 9, 35 55 10, 40 62 12,
  45 68 12, 50 72 12, 55 80 13, 60 85 13, 65 90 13, 70 100 16, 75 105 16, 80 110 16, 85 120 18,
  90 125 18, 95 130 18, 100 140 20, 105 145 20, 110 150 20, 120 165 22, 130 180 24, 140 190 24,
  150 210 28, 160 220 28, 170 230 28, 180 250 33, 190 260 33, 200 280 38`);

const SERIE_00 = tabla(`12 28 7, 15 32 8, 17 35 8, 20 42 8, 25 47 8, 30 55 9, 35 62 9, 40 68 9, 45 75 10,
  50 80 10, 55 90 11, 60 95 11, 65 100 11, 70 110 13, 75 115 13, 80 125 14, 85 130 14, 90 140 16,
  95 145 16, 100 150 16, 105 160 18, 110 170 19, 120 180 19, 130 200 22, 140 210 22, 150 225 24,
  160 240 25, 170 260 28, 180 280 31, 190 290 31, 200 310 34`);

// Rodillos esfericos de series anchas.
const SERIE_230 = tabla(`100 150 37, 110 170 45, 120 180 46, 130 200 52, 140 210 53, 150 225 56,
  160 240 60, 170 260 67, 180 280 74, 190 290 75, 200 310 82, 220 340 90, 240 360 92,
  260 400 104, 280 420 106, 300 460 118, 320 480 121`);
const SERIE_231 = tabla(`100 165 52, 110 180 56, 120 200 62, 130 210 64, 140 225 68, 150 250 80,
  160 270 86, 170 280 88, 180 300 96, 190 320 104, 200 340 112, 220 370 120, 240 400 128,
  260 440 144, 280 460 146, 300 500 160`);
const SERIE_232 = tabla(`90 160 52.4, 100 180 60.3, 110 200 69.8, 120 215 76, 130 230 80, 140 250 88, 150 270 96,
  160 290 104, 170 310 110, 180 320 112, 190 340 120, 200 360 128, 220 400 144, 240 440 160,
  260 480 174, 280 500 176`);
const SERIE_239 = tabla(`180 250 52, 190 260 52, 200 280 60, 220 300 60, 240 320 60, 260 360 75,
  280 380 75, 300 420 90, 320 440 90, 340 460 90, 360 480 90`);
const SERIE_240 = tabla(`100 150 50, 110 170 60, 120 180 60, 130 200 69, 140 210 69, 150 225 75,
  160 240 80, 170 260 90, 180 280 100, 190 290 100, 200 310 109, 220 340 118, 240 360 118,
  260 400 140, 280 420 140, 300 460 160`);
const SERIE_241 = tabla(`110 180 69, 120 200 80, 130 210 80, 140 225 85, 150 250 100, 160 270 109,
  170 280 109, 180 300 118, 190 320 128, 200 340 140, 220 370 150, 240 400 160`);

// Contacto angular de dos hileras (anchos de origen en pulgadas).
const SERIE_32 = tabla(`10 30 14, 12 32 15.9, 15 35 15.9, 17 40 17.5, 20 47 20.6, 25 52 20.6, 30 62 23.8,
  35 72 27, 40 80 30.2, 45 85 30.2, 50 90 30.2, 55 100 33.3, 60 110 36.5, 65 120 38.1, 70 125 39.7,
  75 130 41.3, 80 140 44.4, 85 150 49.2, 90 160 52.4, 100 180 60.3`);
const SERIE_33 = tabla(`15 42 19, 17 47 22.2, 20 52 22.2, 25 62 25.4, 30 72 30.2, 35 80 34.9, 40 90 36.5,
  45 100 39.7, 50 110 44.4, 55 120 49.2, 60 130 54, 65 140 58.7, 70 150 63.5, 75 160 68.3,
  80 170 68.3, 85 180 73, 90 190 73`);

// Rodillos conicos metricos (ISO 355): B = ancho total T.
const SERIE_302 = tabla(`15 35 11.75, 17 40 13.25, 20 47 15.25, 25 52 16.25, 30 62 17.25, 35 72 18.25,
  40 80 19.75, 45 85 20.75, 50 90 21.75, 55 100 22.75, 60 110 23.75, 65 120 24.75, 70 125 26.25,
  75 130 27.25, 80 140 28.25, 85 150 30.5, 90 160 32.5, 95 170 34.5, 100 180 37, 105 190 39,
  110 200 41, 120 215 43.5, 130 230 43.75, 140 250 45.75, 150 270 49, 160 290 52, 170 310 57,
  180 320 57, 190 340 60, 200 360 64`);
const SERIE_303 = tabla(`15 42 14.25, 17 47 15.25, 20 52 16.25, 25 62 18.25, 30 72 20.75, 35 80 22.75,
  40 90 25.25, 45 100 27.25, 50 110 29.25, 55 120 31.5, 60 130 33.5, 65 140 36, 70 150 38,
  75 160 40, 80 170 42.5, 85 180 44.5, 90 190 46.5, 95 200 49.5, 100 215 51.5, 110 240 54.5,
  120 260 59.5, 130 280 63.75, 140 300 67.75, 150 320 72`);
const SERIE_313 = tabla(`25 62 18.25, 30 72 20.75, 35 80 22.75, 40 90 25.25, 45 100 27.25, 50 110 29.25,
  55 120 31.5, 60 130 33.5, 65 140 36, 70 150 38, 75 160 40, 80 170 42.5, 85 180 44.5,
  90 190 46.5, 95 200 49.5, 100 215 56.5, 110 240 63, 120 260 68, 130 280 72`);
const SERIE_320 = tabla(`20 42 15, 25 47 15, 30 55 17, 35 62 18, 40 68 19, 45 75 20, 50 80 20, 55 90 23,
  60 95 23, 65 100 23, 70 110 25, 75 115 25, 80 125 29, 85 130 29, 90 140 32, 95 145 32,
  100 150 32, 105 160 35, 110 170 38, 120 180 38, 130 200 45, 140 210 45, 150 225 48,
  160 240 51, 170 260 57, 180 280 64, 190 290 64, 200 310 70, 220 340 76, 240 360 76,
  260 400 87, 280 420 87, 300 460 100, 320 480 100`);
const SERIE_322 = tabla(`17 40 17.25, 20 47 19.25, 25 52 19.25, 30 62 21.25, 35 72 24.25, 40 80 24.75,
  45 85 24.75, 50 90 24.75, 55 100 26.75, 60 110 29.75, 65 120 32.75, 70 125 33.25, 75 130 33.25,
  80 140 35.25, 85 150 38.5, 90 160 42.5, 95 170 45.5, 100 180 49, 105 190 53, 110 200 56,
  120 215 61.5, 130 230 67.75, 140 250 71.75, 150 270 77, 160 290 84, 170 310 91, 180 320 91,
  190 340 97, 200 360 104`);
const SERIE_323 = tabla(`17 47 20.25, 20 52 22.25, 25 62 25.25, 30 72 28.75, 35 80 32.75, 40 90 35.25,
  45 100 38.25, 50 110 42.25, 55 120 45.5, 60 130 48.5, 65 140 51, 70 150 54, 75 160 58,
  80 170 61.5, 85 180 63.5, 90 190 67.5, 95 200 71.5, 100 215 77.5, 110 240 84.5, 120 260 90.5,
  130 280 98.75, 140 300 107.75, 150 320 114`);
const SERIE_329 = tabla(`20 37 12, 25 42 12, 30 47 12, 35 55 14, 40 62 15, 45 68 15, 50 72 15, 55 80 17,
  60 85 17, 65 90 17, 70 100 20, 75 105 20, 80 110 20, 85 120 23, 90 125 23, 95 130 23,
  100 140 25, 105 145 25, 110 150 25, 120 165 29, 130 180 32, 140 190 32, 150 210 38,
  160 220 38, 170 230 38, 180 250 45, 190 260 45, 200 280 51`);
const SERIE_330 = tabla(`25 47 17, 30 55 20, 35 62 21, 40 68 22, 45 75 24, 50 80 24, 55 90 27, 60 95 27,
  65 100 27, 70 110 31, 75 115 31, 80 125 36, 85 130 36, 90 140 39, 95 145 39, 100 150 39,
  105 160 43, 110 170 47, 120 180 48, 130 200 55, 140 210 56, 150 225 59`);
const SERIE_331 = tabla(`40 75 26, 45 80 26, 50 85 26, 55 95 30, 60 100 30, 65 110 34, 70 120 37,
  75 125 37, 80 130 37, 85 140 41, 90 150 45, 95 160 49, 100 165 52, 105 175 56, 110 180 56,
  120 200 62`);
const SERIE_332 = tabla(`25 52 22, 30 62 25, 35 72 28, 40 80 32, 45 85 32, 50 90 32, 55 100 35, 60 110 38,
  65 120 41, 70 125 41, 75 130 41, 80 140 46, 85 150 49, 90 160 55, 95 170 58, 100 180 63,
  105 190 68, 110 200 70`);

// Axiales de bolas de simple efecto (ISO 104): B = altura H.
const SERIE_511 = tabla(`10 24 9, 12 26 9, 15 28 9, 17 30 9, 20 35 10, 25 42 11, 30 47 11, 35 52 12,
  40 60 13, 45 65 14, 50 70 14, 55 78 16, 60 85 17, 65 90 18, 70 95 18, 75 100 19, 80 105 19,
  85 110 19, 90 120 22, 100 135 25, 110 145 25, 120 155 25, 130 170 30, 140 180 31, 150 190 31,
  160 200 31, 170 215 34, 180 225 34, 190 240 37, 200 250 37`);
const SERIE_512 = tabla(`10 26 11, 12 28 11, 15 32 12, 17 35 12, 20 40 14, 25 47 15, 30 52 16, 35 62 18,
  40 68 19, 45 73 20, 50 78 22, 55 90 25, 60 95 26, 65 100 27, 70 105 27, 75 110 27, 80 115 28,
  85 125 31, 90 135 35, 100 150 38, 110 160 38, 120 170 39, 130 190 45, 140 200 46, 150 215 50,
  160 225 51, 170 240 55, 180 250 56, 190 270 62, 200 280 62`);
const SERIE_513 = tabla(`25 52 18, 30 60 21, 35 68 24, 40 78 26, 45 85 28, 50 95 31, 55 105 35, 60 110 35,
  65 115 36, 70 125 40, 75 135 44, 80 140 44, 85 150 49, 90 155 50, 100 170 55, 110 190 63,
  120 210 70, 130 225 75, 140 240 80, 150 250 80`);
const SERIE_514 = tabla(`25 60 24, 30 70 28, 35 80 32, 40 90 36, 45 100 39, 50 110 43, 55 120 48, 60 130 51,
  65 140 56, 70 150 60, 75 160 65, 80 170 68, 85 180 72, 90 190 77, 100 210 85`);

// Miniatura de 3 cifras (608 = 8 x 22 x 7): el agujero es la ultima cifra.
const MINIATURA = tabla(`604 12 4, 605 14 5, 606 17 6, 607 19 6, 608 22 7, 609 24 7,
  623 10 4, 624 13 5, 625 16 5, 626 19 6, 627 22 7, 628 24 8, 629 26 8,
  634 16 5, 635 19 6, 636 22 7, 637 26 9, 638 28 9, 639 30 10`);

// Agujas con aro interior (NA48, NA49, NA69): d -> [D, B].
const SERIE_NA48 = tabla(`110 140 30, 120 150 30, 130 165 35, 140 175 35, 150 190 40, 160 200 40`);
const SERIE_NA49 = tabla(`10 22 13, 12 24 13, 15 28 13, 17 30 13, 20 37 17, 25 42 17, 30 47 17, 35 55 20,
  40 62 22, 45 68 22, 50 72 22, 55 80 25, 60 85 25, 65 90 25, 70 100 30, 75 105 30, 80 110 30,
  85 120 35, 90 125 35, 95 130 35, 100 140 40, 110 150 40, 120 165 45, 130 180 50, 140 190 50`);
const SERIE_NA69 = tabla(`12 24 22, 15 28 23, 17 30 23, 20 37 30, 25 42 30, 30 47 30, 35 55 36, 40 62 40,
  45 68 40, 50 72 40, 55 80 45, 60 85 45, 65 90 45, 70 100 54, 75 105 54, 80 110 54, 85 120 63,
  90 125 63, 95 130 63`);
// RNA49 (sin aro interior): codigo de agujero -> [Fw, D, B]; Fw es el de la NA49 equivalente.
const FW_RNA49: Record<number, number> = {
  10: 14, 12: 16, 15: 20, 17: 22, 20: 25, 25: 30, 30: 35, 35: 42, 40: 48, 45: 52, 50: 58, 55: 63,
  60: 68, 65: 72, 70: 80, 75: 85, 80: 90, 85: 100, 90: 105, 95: 110, 100: 115,
};

// NK Fw/B: el exterior depende solo de Fw.
const EXTERIOR_NK: Record<number, number> = {
  5: 10, 6: 12, 7: 14, 8: 15, 9: 16, 10: 17, 12: 19, 14: 22, 15: 23, 16: 24, 17: 25, 18: 26,
  19: 27, 20: 28, 21: 29, 22: 30, 24: 32, 25: 33, 26: 34, 28: 37, 29: 38, 30: 40, 32: 42,
  35: 45, 37: 47, 38: 48, 40: 50, 42: 52, 43: 53, 45: 55, 47: 57, 50: 62, 55: 68, 60: 72,
  65: 78, 68: 82, 70: 85, 73: 90, 75: 92, 80: 95, 85: 105, 90: 110, 95: 115, 100: 120,
};
// NKI d/B: el exterior depende solo de d.
const EXTERIOR_NKI: Record<number, number> = {
  5: 15, 6: 16, 7: 17, 9: 19, 10: 22, 12: 24, 15: 27, 17: 29, 20: 32, 22: 34, 25: 38, 28: 42,
  30: 45, 32: 47, 35: 50, 38: 53, 40: 55, 42: 57, 45: 62, 50: 68, 55: 72, 60: 82, 65: 90,
  70: 95, 75: 105, 80: 110, 85: 115, 90: 120, 95: 125, 100: 130,
};
// Casquillos HK/BK: Fw -> exterior (Fw 12 se resuelve aparte).
const EXTERIOR_HK: Record<number, number> = {
  4: 8, 5: 9, 6: 10, 7: 11, 8: 12, 9: 13, 10: 14, 13: 19, 14: 20, 15: 21, 16: 22, 17: 23,
  18: 24, 20: 26, 22: 28, 25: 32, 28: 35, 30: 37, 32: 39, 35: 42, 38: 45, 40: 47, 45: 52, 50: 58,
  55: 63, 60: 68,
};

// ---------- Familias ----------

// Familia de rodamiento que reconoce la designacion. El exportador la compara
// con el grupo de la pieza: si no coinciden, las medidas no se usan.
export type FamiliaIso = 'rigido' | 'angular' | 'angular2' | 'oscilante' | 'oscilanteSellable'
  | 'esferico' | 'conico' | 'axial' | 'cilindrico' | 'agujas';
type Familia = FamiliaIso;

// `proporcion` [D/d, B/d] solo sirve para estimar el tamano de series sin tabla
// (medidasEstimadas); medidasIso nunca la usa.
interface Serie { tabla?: Tabla; proporcion?: [number, number]; familia: Familia; dMax?: number }
const serie = (t: Tabla, familia: Familia, dMax?: number): Serie => ({ tabla: t, familia, dMax });

// Series de 2 cifras (designacion de 4 cifras: serie + codigo de agujero).
const SERIES_2: Record<string, Serie> = {
  '60': serie(SERIE_10, 'rigido'), '62': serie(SERIE_02, 'rigido'),
  '63': serie(SERIE_03, 'rigido'), '64': serie(SERIE_04, 'rigido'),
  '70': serie(SERIE_10, 'angular'), '72': serie(SERIE_02, 'angular'), '73': serie(SERIE_03, 'angular'),
  '32': serie(SERIE_32, 'angular2'), '33': serie(SERIE_33, 'angular2'),
  '12': serie(SERIE_02, 'oscilante', 110), '13': serie(SERIE_03, 'oscilante', 110),
  '22': serie(SERIE_22, 'oscilanteSellable', 110), '23': serie(SERIE_23, 'oscilanteSellable', 110),
};
// Series de 3 cifras (designacion de 5 cifras).
const SERIES_3: Record<string, Serie> = {
  '618': serie(SERIE_18, 'rigido'), '619': serie(SERIE_19, 'rigido'), '160': serie(SERIE_00, 'rigido'),
  '622': serie(SERIE_22, 'rigido', 60), '623': serie(SERIE_23, 'rigido', 60),
  '213': serie(SERIE_03, 'esferico'), '222': serie(SERIE_22, 'esferico'), '223': serie(SERIE_23, 'esferico'),
  '230': serie(SERIE_230, 'esferico'), '231': serie(SERIE_231, 'esferico'), '232': serie(SERIE_232, 'esferico'),
  '239': serie(SERIE_239, 'esferico'), '240': serie(SERIE_240, 'esferico'), '241': serie(SERIE_241, 'esferico'),
  '302': serie(SERIE_302, 'conico'), '303': serie(SERIE_303, 'conico'), '313': serie(SERIE_313, 'conico'),
  '320': serie(SERIE_320, 'conico'), '322': serie(SERIE_322, 'conico'), '323': serie(SERIE_323, 'conico'),
  '329': serie(SERIE_329, 'conico'), '330': serie(SERIE_330, 'conico'), '331': serie(SERIE_331, 'conico'),
  '332': serie(SERIE_332, 'conico'),
  '511': serie(SERIE_511, 'axial'), '512': serie(SERIE_512, 'axial'),
  '513': serie(SERIE_513, 'axial'), '514': serie(SERIE_514, 'axial'),
};
// Cilindricos (NU, NJ, NUP, N, NF): serie de la designacion -> serie de dimensiones.
const SERIES_CILINDRICO: Record<string, Tabla> = {
  '10': SERIE_10, '2': SERIE_02, '3': SERIE_03, '4': SERIE_04, '22': SERIE_22, '23': SERIE_23,
};

// Familias que pueden llevar sellos o tapas sin cambiar de medidas.
const SELLABLE = new Set<Familia>(['rigido', 'angular', 'angular2', 'oscilanteSellable']);
// Sello o tapa en cualquier parte de los sufijos (2RS, 2Z, ZZ, LLU, DDU, 2CS...).
const RE_SELLO = /2RS|2HRS|2RZ|2Z|ZZ|2CS|LLU|LLB|DDU|^RS|^Z|^HRS|^RZ/;
// "2" + sello pegado a la designacion: 62052RS = 6205 + 2RS.
// ("ZZ" no: "6002ZZ" es 6002 + ZZ; "2ZZ" no es un sello.)
const RE_SELLO_DOBLE = /^(RS|HRS|RZ|ZR|Z(?!Z)|BRS|CS)/;

// Codigo de agujero: 00-03 = 10, 12, 15, 17 mm; 04 en adelante x5.
function agujeroPorCodigo(codigo: string): number {
  const n = Number(codigo);
  return n < 4 ? [10, 12, 15, 17][n] : n * 5;
}

function buscar(s: Serie | undefined, d: number): [number, number] | undefined {
  if (!s || (s.dMax !== undefined && d > s.dMax)) return undefined;
  return s.tabla?.get(d);
}

// Modo de lectura: 'exacto' (medidasIso: solo lo que esta en las tablas) o
// 'estimado' (medidasEstimadas: tambien series sin tabla y agujeros fuera de
// ella, con D y B aproximados).
type Modo = 'exacto' | 'estimado';
interface Lectura { medidas: MedidasIso; familia: Familia; exactas: boolean }

// D y B de la serie para el agujero d: de la tabla si esta; si no (solo al
// estimar), de la fila de agujero mas cercano escalada a d, o de la proporcion
// de la serie.
function filaDe(s: Serie | undefined, d: number, modo: Modo): { fila: [number, number]; exactas: boolean } | undefined {
  if (!s || (s.dMax !== undefined && d > s.dMax)) return undefined;
  const exacta = s.tabla?.get(d);
  if (exacta) return { fila: exacta, exactas: true };
  if (modo === 'exacto') return undefined;
  if (s.tabla) {
    if (s.familia === 'conico' && !EXTRAPOLABLE_CONICO.has(s.tabla)) return undefined;
    let cercano = 0;
    for (const k of s.tabla.keys()) if (!cercano || Math.abs(k - d) < Math.abs(cercano - d)) cercano = k;
    const [D, B] = s.tabla.get(cercano)!;
    return { fila: [D / cercano * d, B / cercano * d], exactas: false };
  }
  return s.proporcion ? { fila: [s.proporcion[0] * d, s.proporcion[1] * d], exactas: false } : undefined;
}

// Lo que sigue a la designacion base debe empezar con letra, "/" o "2" + sello
// (o no haber nada).
const sufijoValido = (resto: string) => resto === '' || /^[A-Z/]/.test(resto) || /^2(RS|HRS|RZ|ZR|Z|BRS|CS)/.test(resto);

// Series de la designacion por numero de cifras (2: designacion de 4 cifras...).
function seriesPorCifras(modo: Modo): Record<number, Record<string, Serie>> {
  return modo === 'exacto' ? { 2: SERIES_2, 3: SERIES_3 } : { 2: SERIES_2, 3: SERIES_3_ESTIMACION, 4: SERIES_4_ESTIMACION };
}

// Designacion numerica (cifras + sufijo) -> medidas, o undefined si no es valida.
function leerNumerica(cifras: string, resto: string, modo: Modo = 'exacto'): Lectura | undefined {
  if (!sufijoValido(resto)) return undefined;
  if (cifras.length === 3) {
    const f = MINIATURA.get(Number(cifras));
    if (!f) return undefined;
    return { medidas: { d: Number(cifras[2]), D: f[0], B: f[1] }, familia: 'rigido', exactas: true };
  }
  const largoSerie = cifras.length - 2;
  const s = seriesPorCifras(modo)[largoSerie]?.[cifras.slice(0, largoSerie)];
  const d = agujeroPorCodigo(cifras.slice(largoSerie));
  const leida = filaDe(s, d, modo);
  if (!s || !leida) return undefined;
  if (!SELLABLE.has(s.familia) && RE_SELLO.test(resto)) return undefined;
  return { medidas: { d, D: leida.fila[0], B: leida.fila[1] }, familia: s.familia, exactas: leida.exactas };
}

// Prefijos que no cambian las medidas, y la familia a la que se permiten:
// SS/S/W acero inoxidable, HC hibrido, B/HCB/HCS/HSS husillo FAG, HR/4T conicos NSK/NTN.
const PREFIJOS: [RegExp, Familia[]][] = [
  [/^SS(?=\d)/, ['rigido']],
  [/^S(?=6)/, ['rigido']],
  [/^W(?=6)/, ['rigido']],
  [/^(HCB|HCS|HSS|B)(?=7[0-3])/, ['angular']],
  [/^HC(?=[67])/, ['rigido', 'angular']],
  [/^(HR|4T)(?=3)/, ['conico']],
];

function medidasNumericas(c: string, modo: Modo = 'exacto'): Lectura | null {
  const m = /^(\d+)(.*)$/.exec(c);
  if (!m) return null;
  const [, cifras, resto] = m;

  // "63/28", "62/22-2RS": serie + agujero en mm despues de la diagonal.
  const diagonal = /^\/(\d+)(.*)$/.exec(resto);
  if (diagonal && (cifras.length === 2 || cifras.length === 3)) {
    const s = seriesPorCifras(modo)[cifras.length]?.[cifras];
    if (!s) return null;
    const lecturas: [string, string][] = [[diagonal[1], diagonal[2]]];
    if (diagonal[1].endsWith('2') && RE_SELLO_DOBLE.test(diagonal[2])) lecturas.unshift([diagonal[1].slice(0, -1), '2' + diagonal[2]]);
    for (const [num, suf] of lecturas) {
      const leida = filaDe(s, Number(num), modo);
      if (!leida || !sufijoValido(suf)) continue;
      if (!SELLABLE.has(s.familia) && RE_SELLO.test(suf)) continue;
      return { medidas: { d: Number(num), D: leida.fila[0], B: leida.fila[1] }, familia: s.familia, exactas: leida.exactas };
    }
    return null;
  }

  // "62052RS" se lee como 6205 + 2RS. Si esa lectura no es valida, no se toma
  // la de un solo sello (62052 + RS): "16012RS" es la 1601-2RS en pulgadas, no
  // una 16012-RS de la serie 160, y "6332Z" es la miniatura 633-2Z, no una 6332-Z.
  if (cifras.endsWith('2') && RE_SELLO_DOBLE.test(resto)) {
    const conSello = leerNumerica(cifras.slice(0, -1), '2' + resto, modo);
    return conSello && SELLABLE.has(conSello.familia) ? conSello : null;
  }
  return leerNumerica(cifras, resto, modo) ?? null;
}

function medidasCilindrico(c: string): MedidasIso | null {
  const m = /^(NUP|NU|NJ|NF|N)(\d{3,4})(.*)$/.exec(c);
  if (!m || !sufijoValido(m[3]) || RE_SELLO.test(m[3])) return null;
  const cifras = m[2];
  const t = SERIES_CILINDRICO[cifras.slice(0, cifras.length - 2)];
  const d = agujeroPorCodigo(cifras.slice(-2));
  const fila = t?.get(d);
  return fila ? { d, D: fila[0], B: fila[1] } : null;
}

// Agujas con sellos: el ancho cambia (NA4905-2RSR mide 18, no 17). ZW (jaula doble) no es sello.
const RE_SELLO_AGUJAS = /RS|UU|LL|DD|2Z|ZZ/;

function medidasAgujas(c: string): MedidasIso | null {
  let m = /^(R?)NA(48|49|69)(\d\d)(.*)$/.exec(c);
  if (m) {
    const [, sinAro, serieNa, codigo, resto] = m;
    if (!sufijoValido(resto) || RE_SELLO_AGUJAS.test(resto)) return null;
    const d = agujeroPorCodigo(codigo);
    const t = { '48': SERIE_NA48, '49': SERIE_NA49, '69': SERIE_NA69 }[serieNa]!;
    const fila = t.get(d);
    if (!fila) return null;
    if (!sinAro) return { d, D: fila[0], B: fila[1] };
    const fw = serieNa === '49' ? FW_RNA49[d] : undefined;
    return fw ? { d: fw, D: fila[0], B: fila[1] } : null;
  }
  // NKI d/B y NK Fw/B: el exterior sale de la tabla.
  m = /^(NKI|NK)(\d{1,3})\/(\d{1,2})(.*)$/.exec(c);
  if (m) {
    const [, tipo, a, b, resto] = m;
    if (!sufijoValido(resto) || RE_SELLO_AGUJAS.test(resto)) return null;
    const D = (tipo === 'NK' ? EXTERIOR_NK : EXTERIOR_NKI)[Number(a)];
    return D ? { d: Number(a), D, B: Number(b) } : null;
  }
  // Casquillos HK/BK: Fw (2 cifras) + ancho (2 cifras).
  m = /^(HK|BK)(\d\d)(\d\d)(.*)$/.exec(c);
  if (m) {
    const [, , fw, b, resto] = m;
    if (!sufijoValido(resto)) return null;
    // Fw 12 tiene dos exteriores: HK1210 = 16 mm, HK1212 = 18 mm (verificado en medias).
    const D = fw === '12' ? ({ '10': 16, '12': 18 } as Record<string, number>)[b] : EXTERIOR_HK[Number(fw)];
    return D ? { d: Number(fw), D, B: Number(b) } : null;
  }
  return null;
}

// Designacion -> medidas y familia, o null si no es inequivoca.
function leerIso(numeroDeParte: string): Lectura | null {
  const c = numeroDeParte.toUpperCase().replace(/[\s.\-]/g, '');
  if (!c) return null;
  if (/^\d/.test(c)) return medidasNumericas(c);
  const conFamilia = (medidas: MedidasIso | null, familia: Familia) => (medidas ? { medidas, familia, exactas: true } : null);
  if (/^(NUP|NU|NJ|NF|N)\d/.test(c)) return conFamilia(medidasCilindrico(c), 'cilindrico');
  if (/^(R?NA|NKI|NK|HK|BK)\d/.test(c)) return conFamilia(medidasAgujas(c), 'agujas');
  for (const [re, familias] of PREFIJOS) {
    const p = re.exec(c);
    if (!p) continue;
    const r = medidasNumericas(c.slice(p[0].length));
    return r && familias.includes(r.familia) ? r : null;
  }
  return null;
}

export function medidasIso(numeroDeParte: string): MedidasIso | null {
  return leerIso(numeroDeParte)?.medidas ?? null;
}

// Familia de la designacion que da las medidas de medidasIso (null si no las da).
export function familiaIso(numeroDeParte: string): FamiliaIso | null {
  return leerIso(numeroDeParte)?.familia ?? null;
}

// ---------- Tamano aproximado (para el envio) ----------
// Regla de la duena (2026-12-11): una pieza sin peso conocido se cotiza solo si
// es grande, no por ser cara. Para eso basta un tamano aproximado: se lee el
// agujero tambien de series que no estan en las tablas, y D y B salen de la
// tabla de la serie (fila de agujero mas cercano, escalada) o de proporciones
// tipicas de la serie. Las precauciones contra falsos positivos son las mismas
// de medidasIso (sufijo valido, sellos pegados, miniaturas, series en pulgadas).

const proporcion = (D: number, B: number, familia: Familia): Serie => ({ proporcion: [D, B], familia });

// Conicos: solo las series metricas cuyos numeros no chocan con conos y tazas en
// pulgadas (33275, 33462...) se estiman fuera de la tabla.
const EXTRAPOLABLE_CONICO = new Set<Tabla>([SERIE_302, SERIE_303, SERIE_313, SERIE_320, SERIE_322, SERIE_323]);

// Proporciones [D/d, B/d] de la fila mas grande del catalogo de cada serie
// (29240: 200 x 280 x 48; 81140: 200 x 250 x 37; NN3052: 260 x 400 x 104...).
const SERIES_3_ESTIMACION: Record<string, Serie> = {
  ...SERIES_3,
  '718': serie(SERIE_18, 'angular'), '719': serie(SERIE_19, 'angular'),
  '233': proporcion(2.1, 0.75, 'esferico'),
  '292': proporcion(1.4, 0.24, 'axial'), '293': proporcion(1.7, 0.43, 'axial'), '294': proporcion(2.0, 0.61, 'axial'),
  '811': proporcion(1.25, 0.19, 'axial'), '812': proporcion(1.35, 0.31, 'axial'),
  '874': proporcion(2.1, 0.67, 'axial'), '893': proporcion(1.7, 0.55, 'axial'), '894': proporcion(2.1, 0.67, 'axial'),
};
const SERIES_4_ESTIMACION: Record<string, Serie> = {
  '2344': proporcion(1.55, 0.65, 'axial'),   // 234422: 110 x 170 x 72
};

// Cilindricos: serie de la designacion (NU10.., NN30.., NNU49.., N19..) -> serie.
const SERIES_CILINDRICO_ESTIMACION: Record<string, Serie> = {
  '10': serie(SERIE_10, 'cilindrico'), '2': serie(SERIE_02, 'cilindrico'), '3': serie(SERIE_03, 'cilindrico'),
  '4': serie(SERIE_04, 'cilindrico'), '22': serie(SERIE_22, 'cilindrico'), '23': serie(SERIE_23, 'cilindrico'),
  '18': serie(SERIE_18, 'cilindrico'), '19': serie(SERIE_19, 'cilindrico'),
  '29': proporcion(1.39, 0.23, 'cilindrico'), '30': proporcion(1.54, 0.4, 'cilindrico'),
  '48': proporcion(1.25, 0.25, 'cilindrico'), '49': proporcion(1.39, 0.38, 'cilindrico'),
  '50': proporcion(1.56, 0.76, 'cilindrico'),
};
// Agujas con aro interior fuera de la tabla (NA4836: 180 x 225 x 45).
const SERIES_AGUJAS_ESTIMACION: Record<string, Serie> = {
  '48': { tabla: SERIE_NA48, familia: 'agujas' }, '49': { tabla: SERIE_NA49, familia: 'agujas' },
  '69': { tabla: SERIE_NA69, familia: 'agujas' },
};
// Serie de Timken para husillo (2MM9118, 3MM9320, 2MM213) -> serie de dimensiones.
const SERIES_MM: Record<string, Tabla> = { '91': SERIE_10, '93': SERIE_19, '2': SERIE_02, '3': SERIE_03 };

// Prefijos que no cambian el tamano y solo se aceptan al estimar.
const PREFIJOS_ESTIMACION: [RegExp, Familia[]][] = [
  ...PREFIJOS,
  [/^(XCB|XCS)(?=7)/, ['angular']],
  [/^SB(?=2[234])/, ['esferico']],     // McGill SB22220
];

const conSerie = (s: Serie | undefined, d: number, familia: Familia): Lectura | null => {
  const leida = filaDe(s, d, 'estimado');
  return leida ? { medidas: { d, D: leida.fila[0], B: leida.fila[1] }, familia, exactas: leida.exactas } : null;
};
const aproximada = (d: number, D: number, B: number, familia: Familia): Lectura =>
  ({ medidas: { d, D, B }, familia, exactas: false });

// "d" y "D" pegados (ZARN65125 = 65 x 125, ZKLF30802Z = 30 x 80 + 2Z): se toma
// el exterior que deja un sufijo valido y queda entre 1.2 y 4 veces el agujero.
function agujeroYExterior(cifras: string, resto: string): [number, number] | null {
  const d = Number(cifras.slice(0, 2));
  for (const largo of [3, 2]) {
    const D = Number(cifras.slice(2, 2 + largo));
    const suf = cifras.slice(2 + largo) + resto;
    if (cifras.length >= 2 + largo && D >= 1.2 * d && D <= 4 * d && (suf === '' || /^[A-Z]/.test(suf) || /^2(RS|Z)/.test(suf))) return [d, D];
  }
  return null;
}

function leerEstimado(numeroDeParte: string): Lectura | null {
  const c = numeroDeParte.toUpperCase().replace(/[\s.\-]/g, '');
  if (!c) return null;
  // Timken para husillo antes que las numericas: 2MM9118 no es una designacion de 4 cifras.
  let m = /^\d?MMC?V?(91|93|2|3)(\d\d)(?!\d)(.*)$/.exec(c);
  if (m) return sufijoValido(m[3]) ? conSerie(serie(SERIES_MM[m[1]], 'angular'), agujeroPorCodigo(m[2]), 'angular') : null;
  if (/^\d/.test(c)) return medidasNumericas(c, 'estimado');
  m = /^(NNU|NNCF|NNCL|NNC|NN|NCF|NJG|NUP|NU|NJ|NF|N)(\d{3,4})(.*)$/.exec(c);
  if (m) {
    if (!sufijoValido(m[3]) || RE_SELLO.test(m[3])) return null;
    const cifras = m[2];
    return conSerie(SERIES_CILINDRICO_ESTIMACION[cifras.slice(0, -2)], agujeroPorCodigo(cifras.slice(-2)), 'cilindrico');
  }
  // INA SL: SL18 29 48 = serie 29, agujero 48 x 5; SL04 130 PP = agujero 130 mm; SL05 032 E = 32 x 5.
  m = /^SL(01|02|04|05|18|19)(\d\d)(\d\d)(?!\d)(.*)$/.exec(c);
  if (m && SERIES_CILINDRICO_ESTIMACION[m[2]] && sufijoValido(m[4])) {
    return conSerie(SERIES_CILINDRICO_ESTIMACION[m[2]], agujeroPorCodigo(m[3]), 'cilindrico');
  }
  m = /^SL0([45])(\d{3})(.*)$/.exec(c);
  if (m && sufijoValido(m[3])) {
    const d = m[1] === '5' ? Number(m[2]) * 5 : Number(m[2]);
    return aproximada(d, 1.56 * d, 0.76 * d, 'cilindrico');   // de dos hileras, como la serie 50
  }
  m = /^R?NA(48|49|69)(\d\d)(.*)$/.exec(c);
  if (m) {
    if (!sufijoValido(m[3])) return null;
    return conSerie(SERIES_AGUJAS_ESTIMACION[m[1]], agujeroPorCodigo(m[2]), 'agujas');
  }
  // Corona de agujas K Fw x D x B: medidas completas en el numero.
  m = /^K(\d{1,3})X(\d{1,3})X(\d{1,3})(.*)$/.exec(c);
  if (m && sufijoValido(m[4]) && Number(m[2]) > Number(m[1])) {
    return { medidas: { d: Number(m[1]), D: Number(m[2]), B: Number(m[3]) }, familia: 'agujas', exactas: true };
  }
  m = /^NKI(\d{2,3})\/(\d{1,2})(.*)$/.exec(c);
  if (m && sufijoValido(m[3])) return aproximada(Number(m[1]), 1.3 * Number(m[1]), Number(m[2]), 'agujas');
  // Combinados de agujas y axiales (ZARN, ZARF) y axiales para husillo (ZKLN, ZKLF):
  // agujero y exterior en el numero; la altura se toma igual a D - d (de mas).
  m = /^(ZAR|ZKL)[NF](\d{4,5})(.*)$/.exec(c);
  if (m) {
    const dD = agujeroYExterior(m[2], m[3]);
    return dD ? aproximada(dD[0], dD[1], dD[1] - dD[0], m[1] === 'ZAR' ? 'agujas' : 'axial') : null;
  }
  m = /^QJ([23])(\d\d)(?!\d)(.*)$/.exec(c);
  if (m && sufijoValido(m[3])) return conSerie(serie(m[1] === '2' ? SERIE_02 : SERIE_03, 'angular'), agujeroPorCodigo(m[2]), 'angular');
  for (const [re, familias] of PREFIJOS_ESTIMACION) {
    const p = re.exec(c);
    if (!p) continue;
    const r = medidasNumericas(c.slice(p[0].length), 'estimado');
    return r && familias.includes(r.familia) ? r : null;
  }
  return null;
}

export interface MedidasEstimadas extends MedidasIso {
  familia: FamiliaIso;
  exactas: boolean;   // true: D y B de las tablas (o del numero); false: aproximados
}

// Tamano de la pieza para decidir el envio: las medidas de medidasIso si las
// hay (exactas), si no un aproximado. null si no se puede leer el agujero.
export function medidasEstimadas(numeroDeParte: string): MedidasEstimadas | null {
  const r = leerIso(numeroDeParte) ?? leerEstimado(numeroDeParte);
  return r ? { ...r.medidas, familia: r.familia, exactas: r.exactas } : null;
}

// Agujero (mm) que se lee de la designacion, o null.
export function agujeroDe(numeroDeParte: string): number | null {
  return medidasEstimadas(numeroDeParte)?.d ?? null;
}

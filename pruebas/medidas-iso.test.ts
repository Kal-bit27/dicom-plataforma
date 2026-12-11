import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agujeroDe, familiaIso, medidasEstimadas, medidasIso } from '../src/catalogo/medidas-iso.ts';

const m = (d: number, D: number, B: number) => ({ d, D, B });

// Muestra verificada el 2026-12-11 contra el catalogo oficial de Schaeffler: ficha de
// cada producto en medias.schaeffler.es, seccion "Medidas principales".
// [designacion de Schaeffler, d, D, B, fuente] con B = T en conicos, H (T) en axiales,
// y d = Fw, B = C en agujas sin aro interior. Fuente: id de la ficha,
// https://medias.schaeffler.es/es/.../p/<id>. Se quita el codigo de version ">N" de Schaeffler.
const VERIFICADOS: [string, number, number, number, number][] = [
  ['608-HLN', 8, 22, 7, 1768144], ['609-HLN', 9, 24, 7, 1851404], ['626-Z-HLN', 6, 19, 6, 355124], ['635', 5, 19, 6, 2639294],
  ['1200-TVH', 10, 30, 9, 365819], ['1207-TVH', 35, 72, 17, 365841], ['1215-TVH', 75, 130, 25, 365865], ['1222-M', 110, 200, 38, 365806],
  ['1308-TVH', 40, 90, 23, 365960], ['1316-M', 80, 170, 39, 365931], ['2202-TVH', 15, 35, 14, 366104], ['2209-TVH', 45, 85, 23, 366125],
  ['2218-TVH', 90, 160, 40, 366147], ['2310-M', 50, 110, 40, 366240], ['2318-M', 90, 190, 64, 366259], ['3200-BB-TVH', 10, 30, 14, 360758],
  ['3204-BD-XL', 20, 47, 20.6, 360498], ['3210-BD-XL', 50, 90, 30.2, 360517], ['3216-B-TVH', 80, 140, 44.4, 360777], ['3302-BD-XL-TVH', 15, 42, 19, 360978],
  ['3306-BD-XL', 30, 72, 30.2, 360842], ['6000-C>V', 10, 26, 8, 1851115], ['6005-C>V', 25, 47, 12, 1638144], ['6012', 60, 95, 18, 349298],
  ['6020', 100, 150, 24, 349343], ['6030', 150, 225, 35, 349378], ['6044-M', 220, 340, 56, 349834], ['6200-C>V', 10, 30, 9, 1885490],
  ['6203-C>V', 17, 40, 12, 1894702], ['6208', 40, 80, 18, 350813], ['6215', 75, 130, 25, 350842], ['6222', 110, 200, 38, 350880],
  ['6232-M', 160, 290, 48, 351599], ['6300-H-2Z>N', 10, 35, 11, 2620221], ['6304-C>V', 20, 52, 15, 1640254], ['6310', 50, 110, 27, 351806],
  ['6318', 90, 190, 43, 351846], ['6328-M', 140, 300, 62, 352249], ['6403', 17, 62, 17, 356101], ['6408', 40, 110, 27, 352398],
  ['6414', 70, 180, 42, 352418], ['7004-B-XL-TVP', 20, 42, 12, 359029], ['7205-B-XL-MP', 25, 52, 15, 359461], ['7212-B-XL-MP', 60, 110, 22, 359494],
  ['7220-B-XL-MP', 100, 180, 34, 359534], ['7306-B-XL-MP', 30, 72, 19, 359905], ['7315-B-XL-JP', 75, 160, 37, 359871], ['16002-A', 15, 32, 8, 352596],
  ['16008-A', 40, 68, 9, 352645], ['16016', 80, 125, 14, 349082], ['16030', 150, 225, 24, 349121], ['21308-E1-XL', 40, 90, 23, 387759],
  ['21320-E1-XL-TVPB', 100, 215, 47, 386700], ['22208-E1-XL', 40, 80, 23, 387862], ['22216-E1-XL', 80, 140, 33, 387904], ['22230-E1-XL', 150, 270, 73, 387946],
  ['22240-BE-XL', 200, 360, 98, 386939], ['22310-E1-XL', 50, 110, 40, 388108], ['22324-E1-XL', 120, 260, 86, 388162], ['22348-BEA-XL-MB1', 240, 500, 155, 389167],
  ['23024-CP-M-C4', 120, 180, 46, 2881410], ['23040-E1A-XL-M', 200, 310, 82, 388920], ['23122-E1A-XL-M', 110, 180, 56, 388974], ['23136-E1A-XL-M', 180, 300, 96, 389001],
  ['23218-E1A-XL-M', 90, 160, 52.4, 389057], ['23230-E1A-XL-M', 150, 270, 96, 389088], ['23940-S-MB', 200, 280, 60, 390126], ['23960-B-MB', 300, 420, 90, 389950],
  ['24024-BE-XL', 120, 180, 60, 387231], ['24040-BE-XL', 200, 310, 109, 387269], ['24122-BE-XL', 110, 180, 69, 387437], ['24136-BE-XL', 180, 300, 118, 387469],
  ['30203-A', 17, 40, 13.25, 383364], ['30210-A', 50, 90, 21.75, 384033], ['30222-A', 110, 200, 41, 383388], ['30236-XL', 180, 320, 57, 383416],
  ['30304-A', 20, 52, 16.25, 383430], ['30312-A', 60, 130, 33.5, 383442], ['30324-A', 120, 260, 59.5, 383460], ['31306-A', 30, 72, 20.75, 383484],
  ['31316', 80, 170, 42.5, 384125], ['31322-X', 110, 240, 63, 384137], ['32005-X', 25, 47, 15, 384159], ['32012-X', 60, 95, 23, 384192],
  ['32024-X', 120, 180, 38, 384235], ['32044-X', 220, 340, 76, 384266], ['32206-A', 30, 62, 21.25, 384292], ['32214-A', 70, 125, 33.25, 383606],
  ['32224-H', 120, 215, 61.5, 2618904], ['32305-A', 25, 62, 25.25, 383674], ['32314-A', 70, 150, 54, 383690], ['32326-A', 130, 280, 98.75, 384399],
  ['32910', 50, 72, 15, 1490006], ['32924', 120, 165, 29, 383748], ['33010', 50, 80, 24, 383784], ['33022', 110, 170, 47, 383808],
  ['33110', 50, 85, 26, 383818], ['33118', 90, 150, 45, 383834], ['33208', 40, 80, 32, 383844], ['33216', 80, 140, 46, 383856],
  ['51100', 10, 24, 9, 394398], ['51110', 50, 70, 14, 394419], ['51124', 120, 155, 25, 394442], ['51203', 17, 35, 12, 394526],
  ['51213', 65, 100, 27, 394549], ['51236', 180, 250, 56, 394584], ['51306', 30, 60, 21, 394613], ['51318', 90, 155, 50, 394640],
  ['51408', 40, 90, 36, 394674], ['51416', 80, 170, 68, 394690], ['61804', 20, 32, 7, 2160272], ['61812', 60, 78, 10, 2873435],
  ['61826', 130, 165, 18, 1887147], ['61840', 200, 250, 24, 350153], ['61900', 10, 22, 6, 2563378], ['61907', 35, 55, 10, 350569],
  ['61915', 75, 105, 16, 350591], ['61930', 150, 210, 28, 350733], ['6220-2Z', 100, 180, 34, 351016], ['62206-A-2RSR', 30, 62, 20, 355009],
  ['62210', 50, 90, 23, 355025], ['62302-A-2RSR', 15, 42, 17, 355047], ['62305-A-2RSR', 25, 62, 24, 355053], ['62310', 50, 110, 40, 351796],
  ['2205-2RS-TVH', 25, 52, 18, 365993], ['NU1010', 50, 80, 16, 369264], ['NU1020-XL-M1', 100, 150, 24, 369298], ['NU205-E-XL-M1', 25, 52, 15, 367952],
  ['NU212-E-XL-M1', 60, 110, 22, 367977], ['NU224-E-XL-M1', 120, 215, 40, 368108], ['NU306-E-XL-M1', 30, 72, 19, 368220], ['NU315-E-XL-M1', 75, 160, 37, 368254],
  ['NU406', 30, 90, 23, 369356], ['NU412', 60, 150, 35, 369378], ['NU2205-E-XL-M1', 25, 52, 18, 368010], ['NU2215-E-XL-M1', 75, 130, 31, 368050],
  ['NU2306-E-XL-M1', 30, 72, 27, 368127], ['NU2320-E-XL-M1', 100, 215, 73, 368179], ['NJ2210-E-XL-M1', 50, 90, 23, 371255], ['N310-E-XL-M1', 50, 110, 27, 367696],
  ['NA4900-XL', 10, 22, 13, 393256], ['NA4908-XL', 40, 62, 22, 393260], ['NA4920-XL', 100, 140, 40, 382421], ['NA4824-XL', 120, 150, 30, 393230],
  ['NA6905-XL', 25, 42, 30, 382429], ['NA6912-ZW-XL', 60, 85, 45, 382764], ['RNA4905-XL', 30, 42, 17, 393482], ['RNA4915', 85, 105, 30, 393502],
  ['NK10/16', 10, 17, 16, 382841], ['NK20/16-XL', 20, 28, 16, 382927], ['NK40/20-F-XL', 40, 50, 20, 383128], ['NK60/25-F-XL', 60, 72, 25, 382837],
  ['NK43/20', 43, 53, 20, 382974], ['NKI10/16', 10, 22, 16, 393322], ['NKI25/20-F-XL', 25, 38, 20, 382678], ['NKI45/25', 45, 62, 25, 382437],
  ['NKI60/25', 60, 82, 25, 382525], ['NKI85/26-XL', 85, 115, 26, 393330], ['HK0608', 6, 10, 8, 381596], ['HK1210', 12, 16, 10, 381662],
  ['HK2016', 20, 26, 16, 381710], ['HK4012', 40, 47, 12, 381766], ['BK1210', 12, 16, 10, 382275], ['629-C>V', 9, 26, 8, 1850992],
  ['634', 4, 16, 5, 2587639], ['1210-TVH', 50, 90, 20, 365850], ['1310-TVH', 50, 110, 27, 365966], ['2210-TVH', 50, 90, 23, 366128],
  ['2312-M', 60, 130, 46, 1686633], ['6032', 160, 240, 38, 349384], ['6320', 100, 215, 47, 351854], ['22252-BEA-XL-MB1', 260, 480, 130, 390602],
  ['23128-E1A-XL-M', 140, 225, 68, 391619], ['24140-BE-XL', 200, 340, 140, 387479], ['30215-A', 75, 130, 27.25, 383374], ['32230-XL', 150, 270, 77, 383640],
  ['33217', 85, 150, 49, 383858], ['HK3520', 35, 42, 20, 381762], ['HK2518', 25, 32, 18, 381816], ['BK0509', 5, 9, 9, 382245],
  ['BK0810', 8, 12, 10, 1169276], ['BK1010', 10, 14, 10, 382266], ['BK1012', 10, 14, 12, 382269], ['BK1414', 14, 20, 14, 382341],
  ['BK2016', 20, 26, 16, 382346], ['BK2018', 20, 26, 18, 382327], ['BK2518', 25, 32, 18, 382329], ['BK2520', 25, 32, 20, 382300],
  ['BK3020', 30, 37, 20, 382308], ['BK1512', 15, 21, 12, 382284], ['HK1212', 12, 18, 12, 381668], ['BK0609', 6, 10, 9, 1169267],
  ['BK0808', 8, 12, 8, 382255], ['BK0910', 9, 13, 10, 382261], ['BK0912', 9, 13, 12, 382263], ['BK1015', 10, 14, 15, 382272],
  ['BK3012', 30, 37, 12, 382304], ['BK3016', 30, 37, 16, 382306], ['HK3016', 30, 37, 16, 381745], ['BK1614', 16, 22, 14, 382325],
  ['BK3038-ZW', 30, 37, 38, 382369], ['BK0408', 4, 8, 8, 382243], ['BK3026', 30, 37, 26, 382310], ['HK2020', 20, 26, 20, 381712],
  ['HK2518-RS', 25, 32, 18, 381816], ['HK2016-2RS', 20, 26, 16, 381489], ['NK5/10', 5, 10, 10, 382861], ['NK6/12', 6, 12, 12, 382871],
  ['NK7/10', 7, 14, 10, 382875], ['NK8/16', 8, 15, 16, 382881], ['NK9/16', 9, 16, 16, 382885], ['NK10/12-TV-XL', 10, 17, 12, 382839],
  ['NK12/16-XL', 12, 19, 16, 382901], ['NK14/20', 14, 22, 20, 382905], ['NK15/16', 15, 23, 16, 382907], ['NK16/16', 16, 24, 16, 382911],
  ['NK17/20', 17, 25, 20, 382917], ['NK18/16', 18, 26, 16, 382919], ['NK19/20', 19, 27, 20, 382925], ['NK20/20', 20, 28, 20, 382929],
  ['NK21/20', 21, 29, 20, 382933], ['NK22/16', 22, 30, 16, 382935], ['NK24/16-XL', 24, 32, 16, 382939], ['NK26/20-XL', 26, 34, 20, 382950],
  ['NK28/30', 28, 37, 30, 382954], ['NK30/20-F-XL', 30, 40, 20, 383109], ['NK32/20-F-XL', 32, 42, 20, 382833], ['NK35/30-F-XL', 35, 45, 30, 383120],
  ['NK37/30', 37, 47, 30, 382962], ['NK38/30', 38, 48, 30, 382966], ['NK40/30', 40, 50, 30, 382968], ['NK42/20', 42, 52, 20, 382970],
  ['NK45/30-F-XL', 45, 55, 30, 382835], ['NK47/30', 47, 57, 30, 382980], ['NK50/25-F-XL', 50, 62, 25, 383144], ['NK55/25-XL', 55, 68, 25, 382982],
  ['NK65/35-XL', 65, 78, 35, 382990], ['NK68/25', 68, 82, 25, 382992], ['NK70/25', 70, 85, 25, 382996], ['NK73/25', 73, 90, 25, 383000],
  ['NK75/25-XL', 75, 92, 25, 383004], ['NK80/35', 80, 95, 35, 383011], ['NK85/35', 85, 105, 35, 383016], ['NK90/25', 90, 110, 25, 383018],
  ['NK95/26', 95, 115, 26, 383022], ['NK100/26', 100, 120, 26, 382887], ['NKI5/12', 5, 15, 12, 382465], ['NKI6/12', 6, 16, 12, 382471],
  ['NKI7/16', 7, 17, 16, 382477], ['NKI9/12-XL', 9, 19, 12, 382547], ['NKI12/20', 12, 24, 20, 382489], ['NKI15/16-XL', 15, 27, 16, 382491],
  ['NKI17/16-XL', 17, 29, 16, 393324], ['NKI20/20-XL', 20, 32, 20, 382499], ['NKI22/16-XL', 22, 34, 16, 382501], ['NKI28/20-TV-XL', 28, 42, 20, 382449],
  ['NKI30/30-F-XL', 30, 45, 30, 382441], ['NKI32/20-XL', 32, 47, 20, 393326], ['NKI35/30-XL', 35, 50, 30, 382511], ['NKI38/20', 38, 53, 20, 393328],
  ['NKI40/20-F-XL', 40, 55, 20, 382700], ['NKI42/30-XL', 42, 57, 30, 382517], ['NKI50/25-XL', 50, 68, 25, 382519], ['NKI55/25-F-XL', 55, 72, 25, 382443],
  ['NKI65/35-XL', 65, 90, 35, 382531], ['NKI70/25', 70, 95, 25, 382533], ['NKI75/25', 75, 105, 25, 382537], ['NKI80/35-XL', 80, 110, 35, 382543],
  ['NKI90/26-XL', 90, 120, 26, 382551], ['NKI95/26-XL', 95, 125, 26, 393332], ['NKI100/40-XL', 100, 130, 40, 382485], ['B7005-C-T-P4S-UL', 25, 47, 12, 361412],
  ['HCS7011', 55, 90, 18, 364922], ['HSS7018-E-T-P4S-UL', 90, 140, 24, 364317], ['B7208-C-T-P4S-UL', 40, 80, 18, 362088], ['HC7004-E-T-P4S-UL', 20, 42, 12, 364648],
  ['S6205', 25, 52, 15, 3957057], ['NA6909-ZW-XL', 45, 68, 40, 382758], ['NA6917-ZW-XL', 85, 120, 63, 382774], ['61805-2RSR>N', 25, 37, 7, 2427608],
  ['61905-2RSR>N', 25, 42, 9, 2432003], ['2206-2RS-TVH', 30, 62, 20, 365996], ['7226-B-XL-MP', 130, 230, 40, 359551], ['3209-BD-XL', 45, 85, 30.2, 360514],
  ['NU1014-XL-M1', 70, 110, 20, 369276], ['N1011-D-K-TVP-SP-XL', 55, 90, 18, 367308], ['NUP2308-E-XL-TVP2', 40, 90, 33, 373885], ['NJ318-E-XL-M1', 90, 190, 43, 371485],
  ['32011-X', 55, 90, 23, 384188], ['NA4830-XL', 150, 190, 40, 382385],
];

test('muestra verificada contra medias.schaeffler.es', () => {
  assert.ok(VERIFICADOS.length >= 40);
  for (const [np, d, D, B] of VERIFICADOS) assert.deepEqual(medidasIso(np), m(d, D, B), np);
});

test('agujas con sellos: el ancho cambia, no se adivina (verificado en medias)', () => {
  // NA4905-2RSR-XL mide 25 x 42 x 18 (abierto 17); NA4909-2RSR 45 x 68 x 23 (abierto 22)
  assert.equal(medidasIso('NA4905-2RSR'), null);
  assert.equal(medidasIso('NA49092RSR'), null);
  assert.deepEqual(medidasIso('NA4905'), m(25, 42, 17));
  // casquillos: Fw 12 tiene dos exteriores segun el ancho
  assert.deepEqual(medidasIso('HK1210'), m(12, 16, 10));
  assert.deepEqual(medidasIso('HK1212'), m(12, 18, 12));
  assert.equal(medidasIso('HK1216'), null);
});

test('numeros de parte como vienen de DIBSA', () => {
  assert.deepEqual(medidasIso('62052RSR'), m(25, 52, 15));
  assert.deepEqual(medidasIso('6205-2RS1/C3'), m(25, 52, 15));
  assert.deepEqual(medidasIso('6205 2rs'), m(25, 52, 15));
  assert.deepEqual(medidasIso('22214E1C3'), m(70, 125, 31));
  assert.deepEqual(medidasIso('NU212ETVP2C3'), m(60, 110, 22));
  assert.deepEqual(medidasIso('32044X'), m(220, 340, 76));
  assert.deepEqual(medidasIso('7205BTVP'), m(25, 52, 15));
  assert.deepEqual(medidasIso('51105'), m(25, 42, 11));
  assert.deepEqual(medidasIso('NJ2210-E-TVP2'), m(50, 90, 23));
  assert.deepEqual(medidasIso('3205B2RSRTVH'), m(25, 52, 20.6));
  assert.deepEqual(medidasIso('1206K'), m(30, 62, 16));
  assert.deepEqual(medidasIso('NA4905'), m(25, 42, 17));
  assert.deepEqual(medidasIso('HK2520'), m(25, 32, 20));
  assert.deepEqual(medidasIso('NK25/20'), m(25, 33, 20));
  assert.deepEqual(medidasIso('30205A'), m(25, 52, 16.25));
  assert.deepEqual(medidasIso('2204-2RS-TVH'), m(20, 47, 18));
  assert.deepEqual(medidasIso('2204'), m(20, 47, 18));
});

test('colisiones: se decide por largo y prefijo', () => {
  assert.deepEqual(medidasIso('32205'), m(25, 52, 19.25));  // conico 322
  assert.deepEqual(medidasIso('3205'), m(25, 52, 20.6));    // contacto angular dos hileras 32
  assert.deepEqual(medidasIso('2205'), m(25, 52, 18));      // oscilante de bolas 22
  assert.deepEqual(medidasIso('22205'), m(25, 52, 18));     // esferico 222
  assert.deepEqual(medidasIso('NU2205'), m(25, 52, 18));    // cilindrico serie 22
  assert.deepEqual(medidasIso('NU205'), m(25, 52, 15));     // cilindrico serie 2
  assert.deepEqual(medidasIso('6205'), m(25, 52, 15));      // rigido 62
  assert.deepEqual(medidasIso('62205'), m(25, 52, 18));     // rigido 622
  assert.deepEqual(medidasIso('7205'), m(25, 52, 15));      // contacto angular 72
  assert.deepEqual(medidasIso('6305'), m(25, 62, 17));
  assert.deepEqual(medidasIso('62305'), m(25, 62, 24));     // rigido 623
});

test('colisiones con el "2" del sello doble', () => {
  // 5 cifras + RS/Z: el ultimo 2 es del sello si la lectura de 4 cifras es valida
  assert.deepEqual(medidasIso('23022RSTVH'), m(15, 42, 17));     // 2302-2RS, no esferico 23022
  assert.deepEqual(medidasIso('23022E1AMC3'), m(110, 170, 45));  // esferico 23022
  assert.deepEqual(medidasIso('32012RSTN'), m(12, 32, 15.9));    // 3201-2RS, no conico 32012
  assert.deepEqual(medidasIso('32012X'), m(60, 95, 23));         // conico 32012
  assert.deepEqual(medidasIso('22032RSETN9'), m(17, 40, 16));    // 2203-2RS
  assert.deepEqual(medidasIso('622022RS'), m(15, 35, 14));       // 62202-2RS
  assert.deepEqual(medidasIso('60002RSRCO7'), m(10, 26, 8));
  assert.deepEqual(medidasIso('618092RSRY'), m(45, 58, 7));
  // miniaturas: 608-2Z (no 6082), 609-2RS (no 6092)
  assert.deepEqual(medidasIso('6082Z'), m(8, 22, 7));
  assert.deepEqual(medidasIso('6092RS'), m(9, 24, 7));
  assert.deepEqual(medidasIso('608ZZ'), m(8, 22, 7));
  // conicos, esfericos y axiales no llevan sellos: no se adivina
  assert.equal(medidasIso('33012Z'), null);
  assert.equal(medidasIso('222052CS'), null);
});

test('"2" + sello sin lectura valida de sello doble: no se toma la de un solo sello', () => {
  // Serie 1601/1602/1603 en pulgadas con sello doble, no la serie 160 con un sello.
  for (const np of ['16012RS', '16022RS', '16022Z', '16032RS', '16032Z']) assert.equal(medidasIso(np), null, np);
  // Miniatura 633-2Z (INA a $370), no la 6332-Z de 160 x 340 x 68.
  assert.equal(medidasIso('6332Z'), null);
  // "ZZ" no se parte: 6002 + ZZ.
  assert.deepEqual(medidasIso('SS-6002ZZ'), m(15, 32, 9));
  assert.deepEqual(medidasIso('6002ZZ'), m(15, 32, 9));
  // Con lectura valida de sello doble no cambia nada.
  assert.equal(medidasIso('16002Z'), null);                       // ambiguo: 1600-2Z o 16002-Z
  assert.deepEqual(medidasIso('160022Z'), m(15, 32, 8));          // 16002-2Z
});

test('familia de la designacion que da las medidas', () => {
  assert.equal(familiaIso('62052RS'), 'rigido');
  assert.equal(familiaIso('7205B'), 'angular');
  assert.equal(familiaIso('3205'), 'angular2');
  assert.equal(familiaIso('1220'), 'oscilante');
  assert.equal(familiaIso('2205-2RS'), 'oscilanteSellable');
  assert.equal(familiaIso('23256'), 'esferico');
  assert.equal(familiaIso('30205'), 'conico');
  assert.equal(familiaIso('HR32205J'), 'conico');
  assert.equal(familiaIso('51205'), 'axial');
  assert.equal(familiaIso('NU205'), 'cilindrico');
  assert.equal(familiaIso('NK25/16'), 'agujas');
  assert.equal(familiaIso('UCP205'), null);
  assert.equal(familiaIso('16022RS'), null);
});

test('agujero en mm despues de la diagonal', () => {
  assert.deepEqual(medidasIso('63/28C3'), m(28, 68, 18));
  assert.deepEqual(medidasIso('62/22-2RS'), m(22, 50, 14));
  assert.deepEqual(medidasIso('60/32'), m(32, 58, 13));
});

test('prefijos que no cambian las medidas', () => {
  assert.deepEqual(medidasIso('SS-6205-2RS'), m(25, 52, 15));   // inoxidable
  assert.deepEqual(medidasIso('S6205-2RSR'), m(25, 52, 15));
  assert.deepEqual(medidasIso('B7205-C-T-P4S'), m(25, 52, 15)); // husillo
  assert.deepEqual(medidasIso('HCB7205'), m(25, 52, 15));
  assert.deepEqual(medidasIso('HR32205J'), m(25, 52, 19.25));   // conico NSK
  assert.equal(medidasIso('F6205'), null);                      // con brida: otro exterior
  assert.equal(medidasIso('HR6205'), null);
  assert.equal(medidasIso('B6205'), null);
});

test('sin falsos positivos', () => {
  for (const np of ['UCP205', 'UCF210-32', 'H309', 'SNL511', 'A68', '40X62X10', 'CF12', '08B1', 'LM11949',
    'HM212049', 'LM11949/10', '2788/2720', '25580-20024', '713644660', '5205', '52205', '4205A', '20207TVP',
    'NN3010', 'NUTR45100', 'NKIS60', 'QJ224', 'B71914', '6082', '12062RS', '']) {
    assert.equal(medidasIso(np), null, np);
  }
});

// ---------- Tamano aproximado para el envio ----------

test('agujeroDe: lee el agujero tambien de series sin tabla y fuera de ella', () => {
  const casos: [string, number][] = [
    ['6205-2RS', 25], ['62052RS', 25], ['B7005', 25], ['HCB71908-E-T-P4S', 40], ['23196CAMKE4', 480],
    ['NU1088M1AC3', 440], ['NNU4934SKMSP', 170], ['N1924KM1SP', 120], ['SL182948', 240], ['SL045024PP', 120],
    ['SL04170PPC3', 170], ['SL041302Z', 130], ['2MM9118WICRDUL', 90], ['2MM213WIDUL', 65], ['3MM9320WIDUL', 100],
    ['QJ236N2MPA', 180], ['3322M', 110], ['SB22220W33SS', 100], ['29256E1MB', 280], ['81184M', 420],
    ['89426M', 130], ['234422MSP', 110], ['51160MP', 300], ['16056M', 280], ['71848MPP5UL', 240],
    ['230/500', 500], ['NA4860XL', 300], ['K220X230X42', 220], ['ZARN65125TVA', 65], ['ZKLN30622Z2AP', 30],
    ['ZKLN901502Z', 90], ['ZKLF601452RS', 60], ['30244', 220], ['31328X', 140],
  ];
  for (const [np, d] of casos) assert.equal(agujeroDe(np), d, np);
});

test('agujeroDe: las mismas precauciones que medidasIso (pulgadas, sellos pegados, miniaturas)', () => {
  // 1601-2RS en pulgadas; 633-2Z miniatura; conos y tazas en pulgadas (33275, 4368, 93825);
  // 222S515 bipartido en pulgadas; 2MM sin serie conocida; sufijo que no es de rodamiento.
  for (const np of ['16012RS', '6332Z', '33275', '33462', '4368', '93825', '8520', '222S515', 'MM135EX',
    '72225C-907A2', '6205-12', 'UCP205', 'SL11916', 'NCF29']) {
    assert.equal(agujeroDe(np), null, np);
  }
});

test('medidasEstimadas: exactas con tablas, aproximadas fuera de ellas', () => {
  assert.deepEqual(medidasEstimadas('6205'), { d: 25, D: 52, B: 15, familia: 'rigido', exactas: true });
  assert.deepEqual(medidasEstimadas('HCB71908'), { d: 40, D: 62, B: 12, familia: 'angular', exactas: true });
  assert.deepEqual(medidasEstimadas('K220X230X42'), { d: 220, D: 230, B: 42, familia: 'agujas', exactas: true });
  const grande = medidasEstimadas('23196')!;
  assert.equal(grande.exactas, false);
  assert.equal(grande.familia, 'esferico');
  assert.ok(grande.D > 700 && grande.B > 200, JSON.stringify(grande));   // real: 480 x 790 x 248
  // medidasIso no cambia: sigue sin dar medidas que no estan en las tablas.
  assert.equal(medidasIso('23196'), null);
  assert.equal(medidasIso('HCB71908'), null);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SUCURSALES } from '../src/nucleo/configuracion.ts';
import { aplicarExistenciaIsb, importarDibsa } from '../src/nucleo/importar-dibsa.ts';

// Limites de cordura del importador: un archivo de terceros con errores (o
// alterado) publico 6208-2RS a $0.01 con 100,000,049 piezas.
const ENCABEZADO = ['ID_PRODUCTO', 'MARCA', 'DESCRIPCION', 'PRECIO_UNITARIO', ...SUCURSALES];
const renglon = (parte: string, precio: string, cdmx = '5', marca = 'SKF') =>
  [`"${parte}"`, `"${marca}"`, '"RODAMIENTO RIGIDO DE BOLAS"', precio, ...SUCURSALES.map((s) => (s === 'CDMX' ? cdmx : '1'))].join(',');
const csv = (...renglones: string[]) => [ENCABEZADO.map((c) => `"${c}"`).join(','), ...renglones].join('\n') + '\n';
const partes = (r: ReturnType<typeof importarDibsa>) => r.productos.map((p) => p.numeroDeParte);

test('importador: descarta el renglon con precio menor al minimo ($1)', () => {
  const r = importarDibsa(csv(renglon('6208-2RS', '0.01'), renglon('6209-2RS', '0.99'), renglon('BALAS1/8', '1.00'), renglon('6210-2RS', '120')));
  assert.deepEqual(partes(r), ['BALAS1/8', '6210-2RS']);
  assert.deepEqual(r.descartados.map((d) => [d.renglon, d.numeroDeParte]), [[2, '6208-2RS'], [3, '6209-2RS']]);
  assert.match(r.descartados[0].motivo, /Precio menor/);
});

test('importador: existencia por sucursal arriba del maximo descarta el renglon, no lo recorta', () => {
  const r = importarDibsa(csv(renglon('6208-2RS', '100', '99999999'), renglon('6209-2RS', '100', '100000')));
  assert.deepEqual(partes(r), ['6209-2RS']);
  assert.equal(r.productos[0].existenciaLocal, 100_000);
  assert.deepEqual(r.descartados.map((d) => d.numeroDeParte), ['6208-2RS']);
  assert.match(r.descartados[0].motivo, /Existencia mayor/);
});

test('importador: un renglon alterado repetido no cambia la pieza buena', () => {
  const r = importarDibsa(csv(renglon('6208-2RS', '100', '7'), renglon('6208-2RS', '0.01', '99999999')));
  assert.equal(r.productos.length, 1);
  assert.equal(r.productos[0].precioDibsa, 100);
  assert.equal(r.productos[0].existenciaLocal, 7);
});

test('importador: los limites se pueden configurar', () => {
  const texto = csv(renglon('BALAS1/8', '3.40'), renglon('6210-2RS', '120', '600'));
  assert.deepEqual(partes(importarDibsa(texto)), ['BALAS1/8', '6210-2RS']);
  assert.deepEqual(partes(importarDibsa(texto, { precioMinimo: 5, existenciaMaxima: 500 })), []);
});

test('existencia de ISB arriba del maximo cuenta como 0', () => {
  const { productos } = importarDibsa(csv(renglon('6205-2RS', '47.88', '0', 'ISB'), renglon('6206-2RS', '50', '0', 'ISB')));
  const isb = '"ID_PRODUCTO","MARCA","EXISTENCIA"\n"6205-2RS","ISB","99,999,999.00"\n"6206-2RS","ISB","   1,723.00"\n';
  const r = aplicarExistenciaIsb(productos, isb);
  const p = (n: string) => r.productos.find((x) => x.numeroDeParte === n)!;
  assert.equal(p('6205-2RS').existenciaTotal, 0);
  assert.equal(p('6206-2RS').existenciaTotal, 1723);
});

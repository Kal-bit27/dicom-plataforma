import test from 'node:test';
import assert from 'node:assert/strict';
import { medidasDeTabla } from '../src/catalogo/medidas-tabla.ts';

test('medidasDeTabla: medidas de Schaeffler por clave, solo FAG/INA', () => {
  assert.deepEqual(medidasDeTabla('FAG', '6000-C-2HRS-L038-C3'), { d: 10, D: 26, B: 8, kg: 0.018 });
  assert.deepEqual(medidasDeTabla('FAG', '6000c2hrsl038c3'), { d: 10, D: 26, B: 8, kg: 0.018 });
  assert.equal(medidasDeTabla('SKF', '6000-C-2HRS-L038-C3'), null);
  assert.equal(medidasDeTabla('FAG', 'NO-EXISTE-999'), null);
  assert.equal(medidasDeTabla('FAG', 'constructor'), null);
});

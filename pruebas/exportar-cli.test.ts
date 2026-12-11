import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { SUCURSALES } from '../src/nucleo/configuracion.ts';

// El exportador real, como lo corre el workflow: un archivo de DIBSA danado no
// debe publicar un catalogo vacio o recortado.
const CLI = new URL('../src/catalogo/exportar-cli.ts', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'exportar-cli-'));
after(() => rmSync(dir, { recursive: true, force: true }));

function csv(piezas: number, columnas: string[] = ['ID_PRODUCTO', 'MARCA', 'DESCRIPCION', 'PRECIO_UNITARIO', ...SUCURSALES]): string {
  const valor: Record<string, (i: number) => string> = {
    ID_PRODUCTO: (i) => `"SPZ${1000 + i}"`, MARCA: () => '"OPTIBELT"', DESCRIPCION: () => '"BANDA OPTIBELT"',
    PRECIO_UNITARIO: () => '90', CDMX: () => '1',
  };
  const filas = [columnas.map((c) => `"${c}"`).join(',')];
  for (let i = 0; i < piezas; i++) filas.push(columnas.map((c) => (valor[c] ?? (() => '0'))(i)).join(','));
  return filas.join('\n') + '\n';
}

let n = 0;
function correr(textoCsv: string, salida: string, ...extra: string[]) {
  const ruta = join(dir, `stock-${n++}.csv`);
  writeFileSync(ruta, textoCsv);
  return spawnSync(process.execPath, [CLI, ruta, salida, '2026-12-08T17:42:17Z', ...extra], { encoding: 'utf8' });
}
const sha = (ruta: string) => createHash('sha256').update(readFileSync(ruta)).digest('hex');
const piezasEn = (ruta: string) => (JSON.parse(readFileSync(ruta, 'utf8')) as { cat: unknown[] }).cat.length;
const sinTemporales = () => assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith('.tmp')), []);

test('exportador: escribe el catalogo cuando el archivo esta completo', () => {
  const salida = join(dir, 'completo.json');
  const r = correr(csv(10_000), salida);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(piezasEn(salida), 10_000);
  sinTemporales();
});

test('exportador: sin columnas obligatorias termina con error y no toca la salida', () => {
  const salida = join(dir, 'columnas.json');
  assert.equal(correr(csv(12_000), salida).status, 0);
  const antes = sha(salida);
  const todas = ['ID_PRODUCTO', 'MARCA', 'DESCRIPCION', 'PRECIO_UNITARIO', ...SUCURSALES];
  for (const falta of ['PRECIO_UNITARIO', 'ID_PRODUCTO', 'MARCA', 'VERACRUZ']) {
    const r = correr(csv(12_000, todas.filter((c) => c !== falta)), salida, '--forzar');
    assert.notEqual(r.status, 0, falta);
    assert.match(r.stderr, new RegExp(falta));
    assert.equal(sha(salida), antes, falta);
  }
  sinTemporales();
});

test('exportador: con menos de 10,000 piezas termina con error y no escribe', () => {
  const salida = join(dir, 'pocas.json');
  const r = correr(csv(9_999), salida, '--forzar');
  assert.notEqual(r.status, 0);
  assert.ok(!existsSync(salida));
  sinTemporales();
});

test('exportador: menos del 70 % de las piezas anteriores falla, salvo con --forzar', () => {
  const salida = join(dir, 'recorte.json');
  assert.equal(correr(csv(20_000), salida).status, 0);
  const antes = sha(salida);
  const r = correr(csv(13_999), salida);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /--forzar/);
  assert.equal(sha(salida), antes);
  assert.equal(correr(csv(14_000), salida).status, 0, '70 % exacto si pasa');
  assert.equal(piezasEn(salida), 14_000);
  assert.equal(correr(csv(10_000), salida, '--forzar').status, 0);
  assert.equal(piezasEn(salida), 10_000);
  sinTemporales();
});

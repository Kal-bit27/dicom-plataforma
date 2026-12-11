import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { SUCURSALES } from '../src/nucleo/configuracion.ts';

// El exportador real compara contra el catalogo anterior antes de publicar: un
// archivo de DIBSA con precios desplomados o muchos renglones no validos no se
// publica, salvo con --forzar.
const CLI = new URL('../src/catalogo/exportar-cli.ts', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'seguridad-catalogo-'));
after(() => rmSync(dir, { recursive: true, force: true }));

// `precio(i)`: precio de DIBSA del renglon i.
function csv(piezas: number, precio: (i: number) => string = () => '90'): string {
  const columnas = ['ID_PRODUCTO', 'MARCA', 'DESCRIPCION', 'PRECIO_UNITARIO', ...SUCURSALES];
  const filas = [columnas.map((c) => `"${c}"`).join(',')];
  for (let i = 0; i < piezas; i++) {
    filas.push([`"SPZ${1000 + i}"`, '"OPTIBELT"', '"BANDA OPTIBELT"', precio(i), ...SUCURSALES.map((s) => (s === 'CDMX' ? '1' : '0'))].join(','));
  }
  return filas.join('\n') + '\n';
}

let n = 0;
function correr(textoCsv: string, salida: string, ...extra: string[]) {
  const ruta = join(dir, `stock-${n++}.csv`);
  writeFileSync(ruta, textoCsv);
  return spawnSync(process.execPath, [CLI, ruta, salida, '2026-12-08T17:42:17Z', ...extra], { encoding: 'utf8' });
}
const sha = (ruta: string) => createHash('sha256').update(readFileSync(ruta)).digest('hex');
const precioDe = (ruta: string, parte: string) =>
  (JSON.parse(readFileSync(ruta, 'utf8')) as { cat: unknown[][] }).cat.find((r) => r[0] === parte)![3];

test('exportador: mas del 2 % de piezas que bajan a menos de la mitad del precio no se publica, salvo con --forzar', () => {
  const salida = join(dir, 'bajadas.json');
  assert.equal(correr(csv(10_000), salida).status, 0);
  const antes = sha(salida);
  const precioAntes = precioDe(salida, 'SPZ1000') as number;

  const r = correr(csv(10_000, (i) => (i < 201 ? '40' : '90')), salida);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /regla de bajadas de precio: 201 de 10000 piezas/);
  assert.match(r.stderr, /OPTIBELT SPZ1000 de \$/);
  assert.match(r.stderr, /--forzar/);
  assert.equal(sha(salida), antes);

  assert.equal(correr(csv(10_000, (i) => (i < 200 ? '40' : '90')), salida).status, 0, '2 % exacto si pasa');
  assert.ok((precioDe(salida, 'SPZ1000') as number) < precioAntes / 2);
  assert.equal(correr(csv(10_000), salida).status, 0);

  const forzado = correr(csv(10_000, () => '40'), salida, '--forzar');
  assert.equal(forzado.status, 0, forzado.stderr);
  assert.match(forzado.stderr, /Aviso \(--forzar\): regla de bajadas de precio/);
  assert.ok((precioDe(salida, 'SPZ1000') as number) < precioAntes / 2);
});

test('exportador: mas del 0.5 % de renglones no validos no se publica, salvo con --forzar', () => {
  const salida = join(dir, 'invalidos.json');
  // 10,100 renglones: 51 con precio de $0.01 rebasan el 0.5 % (50.5).
  const r = correr(csv(10_100, (i) => (i < 51 ? '0.01' : '90')), salida);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /regla de renglones no validos: se descartan 51 de 10100/);
  assert.match(r.stderr, /SPZ1000 \(Precio menor/);
  assert.ok(!existsSync(salida));

  const pocos = correr(csv(10_100, (i) => (i < 50 ? '0.01' : '90')), salida);
  assert.equal(pocos.status, 0, pocos.stderr);
  assert.match(pocos.stderr, /Aviso: 50 renglones descartados/);
  const cat = (JSON.parse(readFileSync(salida, 'utf8')) as { cat: unknown[][] }).cat;
  assert.equal(cat.length, 10_050);
  assert.ok(!cat.some((r) => r[0] === 'SPZ1000'));

  const forzado = correr(csv(10_100, (i) => (i < 51 ? '0.01' : '90')), salida, '--forzar');
  assert.equal(forzado.status, 0, forzado.stderr);
  assert.match(forzado.stderr, /Aviso \(--forzar\): regla de renglones no validos/);
});

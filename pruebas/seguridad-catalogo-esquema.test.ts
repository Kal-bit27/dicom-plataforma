import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// En Supabase la clave publica (rol anon) consulta la base por la API: toda
// tabla necesita seguridad por renglon (RLS) y las funciones no son publicas.
const esquema = readFileSync(new URL('../db/esquema.sql', import.meta.url), 'utf8')
  .replace(/--.*$/gm, '').toLowerCase();

test('esquema: cada tabla tiene seguridad por renglon (RLS)', () => {
  const tablas = [...esquema.matchAll(/create table\s+(\w+)/g)].map((m) => m[1]);
  const conRls = new Set([...esquema.matchAll(/alter table\s+(\w+)\s+enable row level security/g)].map((m) => m[1]));
  assert.ok(tablas.length >= 13);
  assert.deepEqual(tablas.filter((t) => !conRls.has(t)), []);
  assert.doesNotMatch(esquema, /create policy/, 'sin reglas para anon ni authenticated: solo el servidor (service_role)');
});

test('esquema: ajustar_inventario solo la llama el servidor', () => {
  const funcion = esquema.slice(esquema.indexOf('create function ajustar_inventario'), esquema.indexOf('$$'));
  assert.match(funcion, /security definer/);
  assert.match(funcion, /set search_path = /);
  assert.match(esquema, /revoke execute on function ajustar_inventario\([^)]*\) from public/);
  assert.match(esquema, /revoke all on all functions in schema public from %i/);
  assert.match(esquema, /revoke all on all tables in schema public from %i/);
  assert.match(esquema, /if exists \(select 1 from pg_roles where rolname = v_rol\)/);
});

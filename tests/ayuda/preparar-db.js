// Antes de CADA prueba: vacía la base de datos y el R2 de pruebas y vuelve a
// aplicar migrations/0001_esquema.sql. Así cada prueba empieza de cero y no
// depende de lo que hicieron las demás.
import { env, applyD1Migrations } from 'cloudflare:test'
import { beforeEach } from 'vitest'

async function vaciarBaseDeDatos() {
  const { results } = await env.DB.prepare(
    `SELECT type, name FROM sqlite_master
      WHERE type IN ('trigger', 'table') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'
      ORDER BY type = 'table'`, // primero los triggers, después las tablas
  ).all()
  if (!results.length) return
  await env.DB.batch([
    env.DB.prepare('PRAGMA defer_foreign_keys = ON'),
    ...results.map(({ type, name }) => env.DB.prepare(`DROP ${type.toUpperCase()} IF EXISTS "${name}"`)),
  ])
}

async function vaciarR2() {
  let cursor
  do {
    const lista = await env.MEDIA.list({ cursor })
    if (lista.objects.length) await env.MEDIA.delete(lista.objects.map((o) => o.key))
    cursor = lista.truncated ? lista.cursor : undefined
  } while (cursor)
}

beforeEach(async () => {
  await vaciarBaseDeDatos()
  await vaciarR2()
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
})

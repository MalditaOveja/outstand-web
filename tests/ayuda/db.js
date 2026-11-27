// Atajos para las pruebas: ejecutar SQL con parámetros y comprobar errores.
import { env } from 'cloudflare:test'
import { expect } from 'vitest'

export const db = () => env.DB

export function run(sql, ...binds) {
  return env.DB.prepare(sql).bind(...binds).run()
}

export async function first(sql, ...binds) {
  return env.DB.prepare(sql).bind(...binds).first()
}

export async function all(sql, ...binds) {
  return (await env.DB.prepare(sql).bind(...binds).all()).results
}

/** Comprueba que una sentencia falla y, si se indica, que el error contiene `motivo`. */
export async function falla(sql, binds = [], motivo = /constraint failed|ABORT|FOREIGN KEY|NOT NULL/i) {
  await expect(env.DB.prepare(sql).bind(...binds).run()).rejects.toThrow(motivo)
}

/** Inserta una página con valores razonables; devuelve su id. */
export async function pagina({ id, kind = 'pagina', parent = null, slug, path, system_key = null, visible = 1 } = {}) {
  id = id ?? crypto.randomUUID().replaceAll('-', '')
  const slugObj = slug === undefined ? (kind === 'inicio' ? {} : { es: `p-${id.slice(0, 8)}` }) : slug
  const pathObj = path ?? (kind === 'inicio' ? { es: '/' } : { es: `/${slugObj.es ?? id.slice(0, 8)}` })
  await run(
    `INSERT INTO pages (id, kind, parent_id, internal_name, slug, path, system_key, visible)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id, kind, parent, `Página ${id.slice(0, 6)}`, JSON.stringify(slugObj), JSON.stringify(pathObj), system_key, visible,
  )
  return id
}

/** Pone una fecha antigua en site_state para poder ver si una escritura la renueva. */
export async function envejecerEstado() {
  await run(`UPDATE site_state SET last_change_at = '2000-01-01T00:00:00.000Z' WHERE id = 1`)
}

export async function estadoCambiado() {
  const r = await first(`SELECT last_change_at FROM site_state WHERE id = 1`)
  return r.last_change_at !== '2000-01-01T00:00:00.000Z'
}

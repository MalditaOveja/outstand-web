// La instantánea publicada, para el build (especificación §7.2, §8.5 y §13.2).
// Solo servidor.
//
//   GET /api/public/snapshot   { id, generated_at, parts: { settings, tokens, …, page:<id>, … } }
//
// Cualquiera puede leerla (es lo mismo que acaba en la web), pero SOLO la
// instantánea actual: nunca el borrador, páginas o secciones ocultas, idiomas
// apagados, mensajes, suscriptores, administradoras ni registros (eso ya lo
// garantiza la instantánea al crearse, shared/snapshot.js). Tampoco las copias
// privadas del borrador que se guardan para «Descartar cambios» (partes
// «borrador:<id>», shared/descartar.js): se quitan aquí.
import { json, error } from './http.js'
import { SIN_COPIAS } from '../shared/descartar.js'

export async function leerInstantanea(db) {
  const actual = await db.prepare(`SELECT id, created_at FROM site_snapshots WHERE is_current = 1`).first()
  if (!actual) return null
  const { results } = await db.prepare(`SELECT part_key, data FROM snapshot_parts WHERE snapshot_id = ? AND ${SIN_COPIAS} ORDER BY part_key`).bind(actual.id).all()
  const parts = {}
  for (const r of results) parts[r.part_key] = JSON.parse(r.data)
  return { id: actual.id, generated_at: actual.created_at, parts }
}

export async function atenderInstantanea({ request, env }) {
  const metodo = request.method.toUpperCase()
  if (metodo !== 'GET' && metodo !== 'HEAD') return error(405, 'Método no permitido.')
  const instantanea = await leerInstantanea(env.DB)
  if (!instantanea) return error(404, 'Todavía no se ha publicado nada.')
  return json(instantanea, 200, { 'Cache-Control': 'no-store' })
}

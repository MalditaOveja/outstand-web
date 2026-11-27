// API del panel: mensajes del formulario de contacto (especificación §3.16).
//
//   GET    /api/admin/mensajes?filtro=todos|no_leidos|leidos&pagina=1
//   PUT    /api/admin/mensajes/:id     marcar como leído o no leído: { leido: true }
//   DELETE /api/admin/mensajes/:id     borrar (derecho de supresión)
//
// Los mensajes los inserta solo /api/contact (fase 8). Son datos personales: el
// registro de actividad guarda solo el id, nunca su contenido.
import { ErrorApi, MENSAJES, ok, soloClaves, registro, ejecutarLote, enteroDe, booleano, leerJson } from './comun.js'

const POR_PAGINA = 50
const FILTROS = { todos: '', no_leidos: 'WHERE read_at IS NULL', leidos: 'WHERE read_at IS NOT NULL' }

const filaAMensaje = (f) => ({
  id: f.id, name: f.name, email: f.email, phone: f.phone, service: f.service, message: f.message,
  locale: f.locale, read_at: f.read_at, created_at: f.created_at,
})

export async function listar({ db, url }) {
  const filtro = url.searchParams.get('filtro') ?? 'todos'
  if (!Object.hasOwn(FILTROS, filtro)) throw new ErrorApi(400, MENSAJES.cuerpo)
  const pagina = enteroDe(url, 'pagina', { defecto: 1, min: 1, max: 10000 })
  const ajuste = await db.prepare(`SELECT value FROM site_settings WHERE key = 'legal'`).first()
  const meses = Number(leerJson(ajuste?.value).conservacion_meses) || 12
  const [lista, total, antiguos] = await db.batch([
    db.prepare(`SELECT * FROM contact_messages ${FILTROS[filtro]} ORDER BY created_at DESC LIMIT ? OFFSET ?`).bind(POR_PAGINA, (pagina - 1) * POR_PAGINA),
    db.prepare(`SELECT count(*) AS n, sum(read_at IS NULL) AS no_leidos FROM contact_messages`),
    // Mensajes que superan el plazo de conservación (§3.16): el panel los avisa.
    db.prepare(`SELECT count(*) AS n FROM contact_messages WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)`).bind(`-${meses} months`),
  ])
  return ok({
    mensajes: lista.results.map(filaAMensaje),
    pagina,
    por_pagina: POR_PAGINA,
    total: total.results[0].n,
    no_leidos: total.results[0].no_leidos ?? 0,
    conservacion_meses: meses,
    fuera_de_plazo: antiguos.results[0].n,
  })
}

export async function marcar({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['leido'])
  const leido = booleano(cuerpo, 'leido')
  const f = await db.prepare(`SELECT id FROM contact_messages WHERE id = ?`).bind(params.id).first()
  if (!f) throw new ErrorApi(404, MENSAJES.noEncontrado)
  await ejecutarLote(db, [
    leido
      ? db.prepare(`UPDATE contact_messages SET read_at = coalesce(read_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE id = ?`).bind(params.id)
      : db.prepare(`UPDATE contact_messages SET read_at = NULL WHERE id = ?`).bind(params.id),
    registro(db, admin.email, 'editar', 'mensaje', params.id, { leido }),
  ])
  return ok({ mensaje: filaAMensaje(await db.prepare(`SELECT * FROM contact_messages WHERE id = ?`).bind(params.id).first()) })
}

export async function borrar({ db, params, admin }) {
  const f = await db.prepare(`SELECT id FROM contact_messages WHERE id = ?`).bind(params.id).first()
  if (!f) throw new ErrorApi(404, MENSAJES.noEncontrado)
  await ejecutarLote(db, [
    db.prepare(`DELETE FROM contact_messages WHERE id = ?`).bind(params.id),
    registro(db, admin.email, 'borrar', 'mensaje', params.id),
  ])
  return ok({ borrado: params.id })
}

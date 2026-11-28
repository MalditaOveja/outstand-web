// API del panel: bloques globales (especificación §3.6 y §3.7).
//
//   GET    /api/admin/bloques        lista, con «Usado en»
//   POST   /api/admin/bloques        nuevo bloque (de un tipo de la biblioteca)
//   GET    /api/admin/bloques/:id    un bloque
//   PUT    /api/admin/bloques/:id    guardar nombre, diseño o contenido
//   DELETE /api/admin/bloques/:id    borrar (no los del sistema ni los que se usan)
//
// El menú y el pie son bloques del sistema (tipos «menu» y «pie»): se editan
// aquí y no se pueden borrar.
import { validarSeccion } from '../../shared/validate.js'
import { contenidoInicial, TIPOS_BLOQUE } from '../../shared/schemas/index.js'
import {
  ErrorApi, MENSAJES, ok, soloClaves, exigirValido, versionDe, guardaVersion, comprobarVersion, registro,
  ejecutarLote, comprobarReferencias, nuevoId, nuevoIdElemento, leerJson, bool,
} from './comun.js'

const RE_CLAVE = /^[a-z0-9_]{1,40}$/

function filaABloque(f, usos = []) {
  return {
    id: f.id,
    key: f.key,
    name: f.name,
    type: f.type,
    design: leerJson(f.design),
    content: leerJson(f.content),
    schema_version: f.schema_version,
    system: bool(f.system),
    updated_by: f.updated_by,
    updated_at: f.updated_at,
    usado_en: usos,
  }
}

async function usosDe(db, id) {
  const sql = `
    SELECT s.global_block_id AS bloque, p.id AS page_id, p.internal_name, min(p.sort_order) AS orden
      FROM page_sections s JOIN pages p ON p.id = s.page_id
     WHERE s.global_block_id IS NOT NULL ${id ? 'AND s.global_block_id = ?' : ''}
     GROUP BY s.global_block_id, p.id ORDER BY orden, p.internal_name`
  const { results } = await (id ? db.prepare(sql).bind(id) : db.prepare(sql)).all()
  const porBloque = new Map()
  for (const r of results) {
    if (!porBloque.has(r.bloque)) porBloque.set(r.bloque, [])
    porBloque.get(r.bloque).push({ page_id: r.page_id, internal_name: r.internal_name })
  }
  return porBloque
}

async function leerBloque(db, id) {
  const f = await db.prepare(`SELECT * FROM global_blocks WHERE id = ?`).bind(id).first()
  if (!f) throw new ErrorApi(404, MENSAJES.noEncontrado)
  return filaABloque(f, (await usosDe(db, id)).get(id) ?? [])
}

export async function listar({ db }) {
  const { results } = await db.prepare(`SELECT * FROM global_blocks ORDER BY system DESC, name`).all()
  const usos = await usosDe(db)
  return ok({ bloques: results.map((f) => filaABloque(f, usos.get(f.id) ?? [])) })
}

export async function leer({ db, params }) {
  return ok({ bloque: await leerBloque(db, params.id) })
}

export async function crear({ db, cuerpo, admin }) {
  soloClaves(cuerpo, ['key', 'name', 'type', 'design', 'content'])
  const errores = []
  if (typeof cuerpo.key !== 'string' || !RE_CLAVE.test(cuerpo.key)) errores.push({ campo: 'key', mensaje: 'Identificador no válido (minúsculas, números y «_»).' })
  if (typeof cuerpo.name !== 'string' || !cuerpo.name.trim() || cuerpo.name.length > 80) errores.push({ campo: 'name', mensaje: 'Escribe un nombre (hasta 80 caracteres).' })
  if (!TIPOS_BLOQUE.includes(cuerpo.type)) errores.push({ campo: 'type', mensaje: 'Tipo de bloque no válido.' })
  if (errores.length) throw new ErrorApi(400, MENSAJES.noValido, { errores })
  const r = validarSeccion(cuerpo.type, { design: cuerpo.design ?? {}, content: cuerpo.content ?? contenidoInicial(cuerpo.type, nuevoIdElemento) })
  const v = exigirValido(r)
  await comprobarReferencias(db, r.referencias)
  const id = nuevoId()
  await ejecutarLote(db, [
    db.prepare(`INSERT INTO global_blocks (id, key, name, type, design, content, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, cuerpo.key, cuerpo.name.trim(), cuerpo.type, JSON.stringify(v.design), JSON.stringify(v.content), admin.email),
    registro(db, admin.email, 'crear', 'bloque', id, { tipo: cuerpo.type, clave: cuerpo.key }),
  ])
  return ok({ bloque: await leerBloque(db, id) }, 201)
}

export async function guardar({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['updated_at', 'name', 'design', 'content'])
  const version = versionDe(cuerpo)
  const fila = await db.prepare(`SELECT * FROM global_blocks WHERE id = ?`).bind(params.id).first()
  comprobarVersion(fila, version)

  const sets = []
  const valores = []
  const campos = []
  if (cuerpo.name !== undefined) {
    if (typeof cuerpo.name !== 'string' || !cuerpo.name.trim() || cuerpo.name.length > 80) {
      throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'name', mensaje: 'Escribe un nombre (hasta 80 caracteres).' }] })
    }
    sets.push('name = ?'); valores.push(cuerpo.name.trim()); campos.push('name')
  }
  if (cuerpo.design !== undefined || cuerpo.content !== undefined) {
    const r = validarSeccion(fila.type, { design: cuerpo.design ?? leerJson(fila.design), content: cuerpo.content ?? leerJson(fila.content) })
    const v = exigirValido(r)
    await comprobarReferencias(db, r.referencias)
    // Al borrar un elemento de una lista se borran sus ajustes finos: si solo
    // cambia el contenido y eso limpia el diseño, se guarda también el diseño.
    const disenoLimpio = cuerpo.design === undefined && JSON.stringify(v.design) !== JSON.stringify(leerJson(fila.design)) && leerJson(fila.design)?.finos !== undefined
    if (cuerpo.design !== undefined || disenoLimpio) { sets.push('design = ?'); valores.push(JSON.stringify(v.design)); campos.push('design') }
    if (cuerpo.content !== undefined) { sets.push('content = ?'); valores.push(JSON.stringify(v.content)); campos.push('content') }
  }
  sets.push('updated_by = ?')
  valores.push(admin.email)
  await ejecutarLote(db, [
    guardaVersion(db, 'global_blocks', params.id, version),
    db.prepare(`UPDATE global_blocks SET ${sets.join(', ')} WHERE id = ?`).bind(...valores, params.id),
    registro(db, admin.email, 'editar', 'bloque', params.id, { clave: fila.key, campos }),
  ])
  return ok({ bloque: await leerBloque(db, params.id) })
}

export async function borrar({ db, params, admin }) {
  const b = await leerBloque(db, params.id)
  if (b.system) throw new ErrorApi(409, 'Este bloque es del sistema y no se puede borrar.')
  if (b.usado_en.length) throw new ErrorApi(409, `Este bloque se usa en ${b.usado_en.length} página(s). Quítalo de ellas antes de borrarlo.`, { usado_en: b.usado_en })
  await ejecutarLote(db, [
    db.prepare(`DELETE FROM global_blocks WHERE id = ?`).bind(params.id),
    registro(db, admin.email, 'borrar', 'bloque', params.id, { clave: b.key, tipo: b.type }),
  ])
  return ok({ borrado: params.id })
}

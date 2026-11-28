// API del panel: secciones de una página (especificación §3.4).
//
//   POST   /api/admin/paginas/:id/secciones          añadir una sección (después de otra, o al final)
//   PUT    /api/admin/paginas/:id/secciones/orden    ordenar todas las secciones de la página
//   PUT    /api/admin/secciones/:id                  guardar diseño, contenido u ocultar/mostrar
//   POST   /api/admin/secciones/:id/duplicar         duplicar (la copia va justo debajo)
//   POST   /api/admin/secciones/:id/copiar           copiar al final de otra página
//   POST   /api/admin/secciones/:id/convertir-en-bloque   «Convertir en bloque global» (§3.6)
//   POST   /api/admin/secciones/:id/desvincular      el bloque global pasa a ser una sección propia
//   DELETE /api/admin/secciones/:id                  borrar
//
// El orden se guarda con huecos (10, 20, 30…). Al añadir o duplicar se usa un
// hueco libre para no tocar las demás secciones (así no se le corta el
// guardado a otra persona que esté editando otra sección de la misma página).
import { validarSeccion, RE_ID } from '../../shared/validate.js'
import { contenidoInicial, TIPOS_SECCION, TIPOS_BLOQUE } from '../../shared/schemas/index.js'
import {
  ErrorApi, MENSAJES, ok, soloClaves, exigirValido, versionDe, guardaVersion, comprobarVersion, registro,
  ejecutarLote, comprobarReferencias, nuevoId, nuevoIdElemento, leerJson,
} from './comun.js'
import { filaASeccion, comprobarTipoEnPagina } from './paginas.js'

async function leerSeccion(db, id) {
  const f = await db.prepare(`
    SELECT s.*, b.key AS bloque_key, b.name AS bloque_name, b.type AS bloque_type, b.system AS bloque_system
      FROM page_sections s LEFT JOIN global_blocks b ON b.id = s.global_block_id WHERE s.id = ?`).bind(id).first()
  if (!f) throw new ErrorApi(404, MENSAJES.noEncontrado)
  return filaASeccion(f)
}

async function paginaDe(db, id) {
  const p = await db.prepare(`SELECT id, kind FROM pages WHERE id = ?`).bind(id).first()
  if (!p) throw new ErrorApi(404, MENSAJES.noEncontrado)
  return p
}

async function ordenDe(db, pageId) {
  const { results } = await db.prepare(`SELECT id, sort_order FROM page_sections WHERE page_id = ? ORDER BY sort_order, created_at`).bind(pageId).all()
  return results
}

/**
 * Posición para una sección nueva colocada después de `despuesDe` (null = al
 * principio, undefined = al final). Devuelve { orden, renumerar } donde
 * `renumerar` son las sentencias para rehacer los huecos si no quedaba sitio.
 */
function posicion(db, secciones, despuesDe, nuevaId, actor) {
  const ids = secciones.map((s) => s.id)
  let i
  if (despuesDe === undefined) i = secciones.length
  else if (despuesDe === null) i = 0
  else {
    const k = ids.indexOf(despuesDe)
    if (k === -1) throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'despues_de', mensaje: 'Esa sección no está en esta página.' }] })
    i = k + 1
  }
  const antes = secciones[i - 1]?.sort_order
  const despues = secciones[i]?.sort_order
  if (antes === undefined && despues === undefined) return { orden: 10, renumerar: [] }
  if (despues === undefined) return { orden: antes + 10, renumerar: [] }
  if (antes === undefined) return { orden: despues - 10, renumerar: [] }
  if (despues - antes >= 2) return { orden: Math.floor((antes + despues) / 2), renumerar: [] }
  // Sin hueco: se renumeran todas (10, 20, 30…).
  const nuevos = [...ids.slice(0, i), nuevaId, ...ids.slice(i)]
  return {
    orden: (i + 1) * 10,
    // Solo el orden: no cambia la versión de las demás secciones (migración 0002).
    renumerar: nuevos.filter((x) => x !== nuevaId).map((x) => db.prepare(`UPDATE page_sections SET sort_order = ? WHERE id = ?`).bind((nuevos.indexOf(x) + 1) * 10, x)),
  }
}

/** Un bloque global que se puede poner en una página (no el menú ni el pie). */
async function bloqueUsable(db, id) {
  if (typeof id !== 'string' || !RE_ID.test(id)) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'global_block_id', mensaje: 'Falta el bloque global.' }] })
  }
  const b = await db.prepare(`SELECT id, type FROM global_blocks WHERE id = ?`).bind(id).first()
  if (!b) throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'global_block_id', mensaje: 'El bloque global no existe.' }] })
  if (b.type === 'menu' || b.type === 'pie') {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'global_block_id', mensaje: 'El menú y el pie no se ponen como sección.' }] })
  }
  return b
}

function despuesDeValido(valor) {
  if (valor === undefined || valor === null) return valor
  if (typeof valor !== 'string' || !RE_ID.test(valor)) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'despues_de', mensaje: 'Sección no válida.' }] })
  }
  return valor
}

// ── POST /paginas/:id/secciones ─────────────────────────────────────
export async function crear({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['type', 'despues_de', 'global_block_id', 'design', 'content', 'hidden'])
  const pagina = await paginaDe(db, params.id)
  const tipo = cuerpo.type
  if (typeof tipo !== 'string' || !TIPOS_SECCION.includes(tipo)) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'type', mensaje: 'Tipo de sección desconocido.' }] })
  }
  if (cuerpo.hidden !== undefined && typeof cuerpo.hidden !== 'boolean') {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'hidden', mensaje: 'Debe ser sí o no (true/false).' }] })
  }
  const despuesDe = despuesDeValido(cuerpo.despues_de)
  const id = nuevoId()
  const { orden, renumerar } = posicion(db, await ordenDe(db, pagina.id), despuesDe, id, admin.email)

  let insertar
  if (tipo === 'bloque_global') {
    if (cuerpo.design !== undefined || cuerpo.content !== undefined) {
      throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'content', mensaje: 'Un bloque global no tiene contenido propio en la página.' }] })
    }
    const b = await bloqueUsable(db, cuerpo.global_block_id)
    insertar = db.prepare(`INSERT INTO page_sections (id, page_id, type, global_block_id, sort_order, hidden, updated_by) VALUES (?, ?, 'bloque_global', ?, ?, ?, ?)`)
      .bind(id, pagina.id, b.id, orden, cuerpo.hidden ? 1 : 0, admin.email)
  } else {
    if (cuerpo.global_block_id !== undefined) {
      throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'global_block_id', mensaje: 'Solo para secciones de tipo bloque global.' }] })
    }
    await comprobarTipoEnPagina(db, tipo, pagina)
    const r = validarSeccion(tipo, { design: cuerpo.design ?? {}, content: cuerpo.content ?? contenidoInicial(tipo, nuevoIdElemento) })
    const v = exigirValido(r)
    await comprobarReferencias(db, r.referencias)
    insertar = db.prepare(`INSERT INTO page_sections (id, page_id, type, sort_order, hidden, design, content, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, pagina.id, tipo, orden, cuerpo.hidden ? 1 : 0, JSON.stringify(v.design), JSON.stringify(v.content), admin.email)
  }
  await ejecutarLote(db, [...renumerar, insertar, registro(db, admin.email, 'crear', 'seccion', id, { pagina: pagina.id, tipo })])
  return ok({ seccion: await leerSeccion(db, id) }, 201)
}

// ── PUT /secciones/:id ──────────────────────────────────────────────
export async function guardar({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['updated_at', 'design', 'content', 'hidden'])
  const version = versionDe(cuerpo)
  const fila = await db.prepare(`SELECT id, page_id, type, design, content, updated_by, updated_at FROM page_sections WHERE id = ?`).bind(params.id).first()
  comprobarVersion(fila, version)
  if (cuerpo.hidden !== undefined && typeof cuerpo.hidden !== 'boolean') {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'hidden', mensaje: 'Debe ser sí o no (true/false).' }] })
  }

  const sets = []
  const valores = []
  const campos = []
  if (cuerpo.design !== undefined || cuerpo.content !== undefined) {
    if (fila.type === 'bloque_global') {
      throw new ErrorApi(400, 'Esta sección muestra un bloque global: su contenido se edita en Bloques globales (o «Desvincular» para editarlo solo aquí).')
    }
    const r = validarSeccion(fila.type, {
      design: cuerpo.design ?? leerJson(fila.design),
      content: cuerpo.content ?? leerJson(fila.content),
    })
    const v = exigirValido(r)
    await comprobarReferencias(db, r.referencias)
    // Al borrar un elemento de una lista se borran sus ajustes finos: si solo
    // cambia el contenido y eso limpia el diseño, se guarda también el diseño.
    const disenoLimpio = cuerpo.design === undefined && JSON.stringify(v.design) !== JSON.stringify(leerJson(fila.design)) && leerJson(fila.design)?.finos !== undefined
    if (cuerpo.design !== undefined || disenoLimpio) { sets.push('design = ?'); valores.push(JSON.stringify(v.design)); campos.push('design') }
    if (cuerpo.content !== undefined) { sets.push('content = ?'); valores.push(JSON.stringify(v.content)); campos.push('content') }
  }
  if (cuerpo.hidden !== undefined) { sets.push('hidden = ?'); valores.push(cuerpo.hidden ? 1 : 0); campos.push('hidden') }
  sets.push('updated_by = ?')
  valores.push(admin.email)

  await ejecutarLote(db, [
    guardaVersion(db, 'page_sections', params.id, version),
    db.prepare(`UPDATE page_sections SET ${sets.join(', ')} WHERE id = ?`).bind(...valores, params.id),
    registro(db, admin.email, 'editar', 'seccion', params.id, { pagina: fila.page_id, tipo: fila.type, campos }),
  ])
  return ok({ seccion: await leerSeccion(db, params.id) })
}

// ── PUT /paginas/:id/secciones/orden ────────────────────────────────
export async function ordenar({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['ids'])
  const pagina = await paginaDe(db, params.id)
  const ids = cuerpo.ids
  if (!Array.isArray(ids) || ids.some((x) => typeof x !== 'string' || !RE_ID.test(x)) || new Set(ids).size !== ids.length) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'ids', mensaje: 'Debe ser la lista de ids de las secciones, sin repetir.' }] })
  }
  const actuales = new Set((await ordenDe(db, pagina.id)).map((s) => s.id))
  if (actuales.size !== ids.length || ids.some((x) => !actuales.has(x))) {
    throw new ErrorApi(409, 'Las secciones de la página han cambiado. Recarga e inténtalo de nuevo.')
  }
  await ejecutarLote(db, [
    // Solo sort_order: ni updated_at ni updated_by cambian (migración 0002), así
    // que ordenar no corta el guardado automático de nadie. Queda en audit_log.
    ...ids.map((id, i) => db.prepare(`UPDATE page_sections SET sort_order = ? WHERE id = ? AND page_id = ?`).bind((i + 1) * 10, id, pagina.id)),
    registro(db, admin.email, 'editar', 'pagina', pagina.id, { campos: ['orden_secciones'] }),
  ])
  return ok({ ids })
}

// ── POST /secciones/:id/duplicar y /copiar ──────────────────────────
async function copiarSeccion(db, origen, destinoId, despuesDe, admin, accion) {
  const id = nuevoId()
  const { orden, renumerar } = posicion(db, await ordenDe(db, destinoId), despuesDe, id, admin.email)
  await ejecutarLote(db, [
    ...renumerar,
    db.prepare(`
      INSERT INTO page_sections (id, page_id, type, global_block_id, sort_order, hidden, design, content, schema_version, updated_by)
      SELECT ?, ?, type, global_block_id, ?, hidden, design, content, schema_version, ? FROM page_sections WHERE id = ?`)
      .bind(id, destinoId, orden, admin.email, origen.id),
    registro(db, admin.email, 'crear', 'seccion', id, { pagina: destinoId, tipo: origen.type, [accion]: origen.id }),
  ])
  return ok({ seccion: await leerSeccion(db, id) }, 201)
}

export async function duplicar({ db, params, admin }) {
  const s = await leerSeccion(db, params.id)
  return copiarSeccion(db, s, s.page_id, s.id, admin, 'duplicada_de')
}

export async function copiar({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['page_id'])
  const s = await leerSeccion(db, params.id)
  if (typeof cuerpo.page_id !== 'string' || !RE_ID.test(cuerpo.page_id)) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'page_id', mensaje: 'Página de destino no válida.' }] })
  }
  const destino = await paginaDe(db, cuerpo.page_id)
  if (s.type !== 'bloque_global') await comprobarTipoEnPagina(db, s.type, destino)
  return copiarSeccion(db, s, destino.id, undefined, admin, 'copiada_de')
}

// ── DELETE /secciones/:id ───────────────────────────────────────────
export async function borrar({ db, params, admin }) {
  const s = await leerSeccion(db, params.id)
  await ejecutarLote(db, [
    db.prepare(`DELETE FROM page_sections WHERE id = ?`).bind(params.id),
    registro(db, admin.email, 'borrar', 'seccion', params.id, { pagina: s.page_id, tipo: s.type }),
  ])
  return ok({ borrada: params.id })
}

// ── Bloques globales desde una sección (§3.6) ───────────────────────
const RE_CLAVE_BLOQUE = /^[a-z0-9_]{1,40}$/

export async function convertirEnBloque({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['updated_at', 'key', 'name'])
  const version = versionDe(cuerpo)
  const fila = await db.prepare(`SELECT id, page_id, type, design, content, updated_by, updated_at FROM page_sections WHERE id = ?`).bind(params.id).first()
  comprobarVersion(fila, version)
  if (!TIPOS_BLOQUE.includes(fila.type)) throw new ErrorApi(400, 'Este tipo de sección no se puede convertir en bloque global.')
  const errores = []
  if (typeof cuerpo.key !== 'string' || !RE_CLAVE_BLOQUE.test(cuerpo.key) || ['menu', 'pie'].includes(cuerpo.key)) {
    errores.push({ campo: 'key', mensaje: 'Identificador no válido (minúsculas, números y «_»).' })
  }
  if (typeof cuerpo.name !== 'string' || !cuerpo.name.trim() || cuerpo.name.length > 80) errores.push({ campo: 'name', mensaje: 'Escribe un nombre (hasta 80 caracteres).' })
  if (errores.length) throw new ErrorApi(400, MENSAJES.noValido, { errores })

  const bloqueId = nuevoId()
  await ejecutarLote(db, [
    guardaVersion(db, 'page_sections', params.id, version),
    db.prepare(`INSERT INTO global_blocks (id, key, name, type, design, content, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(bloqueId, cuerpo.key, cuerpo.name.trim(), fila.type, fila.design, fila.content, admin.email),
    db.prepare(`UPDATE page_sections SET type = 'bloque_global', global_block_id = ?, design = '{}', content = '{}', updated_by = ? WHERE id = ?`)
      .bind(bloqueId, admin.email, params.id),
    registro(db, admin.email, 'crear', 'bloque', bloqueId, { desde_seccion: params.id, tipo: fila.type }),
    registro(db, admin.email, 'editar', 'seccion', params.id, { pagina: fila.page_id, campos: ['type', 'global_block_id'] }),
  ])
  return ok({ seccion: await leerSeccion(db, params.id), bloque_id: bloqueId }, 201)
}

export async function desvincular({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['updated_at'])
  const version = versionDe(cuerpo)
  const fila = await db.prepare(`SELECT id, page_id, type, global_block_id, updated_by, updated_at FROM page_sections WHERE id = ?`).bind(params.id).first()
  comprobarVersion(fila, version)
  if (fila.type !== 'bloque_global') throw new ErrorApi(400, 'Esta sección no es un bloque global.')
  const b = await db.prepare(`SELECT id, type, design, content FROM global_blocks WHERE id = ?`).bind(fila.global_block_id).first()
  await ejecutarLote(db, [
    guardaVersion(db, 'page_sections', params.id, version),
    db.prepare(`UPDATE page_sections SET type = ?, global_block_id = NULL, design = ?, content = ?, updated_by = ? WHERE id = ?`)
      .bind(b.type, b.design, b.content, admin.email, params.id),
    registro(db, admin.email, 'editar', 'seccion', params.id, { pagina: fila.page_id, desvinculada_de: b.id }),
  ])
  return ok({ seccion: await leerSeccion(db, params.id) })
}

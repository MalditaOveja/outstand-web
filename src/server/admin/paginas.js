// API del panel: páginas (especificación §3.3 y §3.4).
//
//   GET    /api/admin/paginas               árbol de páginas (sin secciones)
//   POST   /api/admin/paginas               nueva página desde una plantilla (§6.1)
//   PUT    /api/admin/paginas/orden         ordenar las páginas hermanas
//   GET    /api/admin/paginas/:id           una página con sus secciones
//   PUT    /api/admin/paginas/:id           guardar los ajustes de la página
//   POST   /api/admin/paginas/:id/duplicar  duplicar (sin sus subpáginas)
//   DELETE /api/admin/paginas/:id           borrar (con redirección opcional)
//
// Las URL (columna path) las calcula siempre la API con shared/paths.js, a
// partir del slug y de la página madre. Si cambia el slug o la madre, se
// recalculan también las de todas sus subpáginas, en el mismo lote.
import { calcularRutas, crearSlug, slugValido, RESERVADAS, IDIOMAS } from '../../shared/paths.js'
import { validarCampos, validarSeccion, RE_ID } from '../../shared/validate.js'
import { camposPagina } from '../../shared/modelos.js'
import { PLANTILLAS, seccionesDePlantilla } from '../../shared/plantillas.js'
import { esquemaDe } from '../../shared/schemas/index.js'
import {
  ErrorApi, MENSAJES, ok, soloClaves, exigirValido, versionDe, guardaVersion, comprobarVersion, registro,
  ejecutarLote, comprobarReferencias, nuevoId, nuevoIdElemento, leerJson, bool,
} from './comun.js'

// ── Conversión de filas ─────────────────────────────────────────────
export function filaAPagina(f) {
  return {
    id: f.id,
    kind: f.kind,
    system_key: f.system_key,
    parent_id: f.parent_id,
    internal_name: f.internal_name,
    title: leerJson(f.title),
    slug: leerJson(f.slug),
    path: leerJson(f.path),
    seo: leerJson(f.seo),
    meta: leerJson(f.meta),
    header_style: f.header_style,
    visible: bool(f.visible),
    show_in_lists: bool(f.show_in_lists),
    sort_order: f.sort_order,
    updated_by: f.updated_by,
    created_at: f.created_at,
    updated_at: f.updated_at,
  }
}

export function filaASeccion(f) {
  const s = {
    id: f.id,
    page_id: f.page_id,
    type: f.type,
    global_block_id: f.global_block_id,
    sort_order: f.sort_order,
    hidden: bool(f.hidden),
    design: leerJson(f.design),
    content: leerJson(f.content),
    schema_version: f.schema_version,
    updated_by: f.updated_by,
    updated_at: f.updated_at,
  }
  if (f.bloque_key) s.bloque = { key: f.bloque_key, name: f.bloque_name, type: f.bloque_type, system: bool(f.bloque_system) }
  return s
}

const SQL_SECCIONES = `
  SELECT s.*, b.key AS bloque_key, b.name AS bloque_name, b.type AS bloque_type, b.system AS bloque_system
    FROM page_sections s LEFT JOIN global_blocks b ON b.id = s.global_block_id
   WHERE s.page_id = ? ORDER BY s.sort_order, s.created_at`

export async function leerPagina(db, id) {
  const f = await db.prepare(`SELECT * FROM pages WHERE id = ?`).bind(id).first()
  if (!f) throw new ErrorApi(404, MENSAJES.noEncontrado)
  const { results } = await db.prepare(SQL_SECCIONES).bind(id).all()
  return { ...filaAPagina(f), secciones: results.map(filaASeccion) }
}

/** Todas las páginas con lo necesario para calcular las URL. */
async function todasLasPaginas(db) {
  const { results } = await db.prepare(`SELECT id, kind, system_key, parent_id, internal_name, slug, path, sort_order FROM pages`).all()
  return results.map((f) => ({ ...f, slug: leerJson(f.slug), path: leerJson(f.path) }))
}

/** Fecha de la publicación actual (o null si nunca se ha publicado). */
async function fechaPublicacion(db) {
  const f = await db.prepare(`SELECT created_at FROM site_snapshots WHERE is_current = 1`).first()
  return f?.created_at ?? null
}

// ── Comprobaciones de direcciones ───────────────────────────────────
function comprobarSlug(kind, slug, parentId) {
  const errores = []
  if (kind === 'inicio') {
    if (Object.keys(slug).length) errores.push({ campo: 'slug', mensaje: 'La página de inicio no tiene dirección propia.' })
  } else if (!slug.es) {
    errores.push({ campo: 'slug.es', mensaje: 'Falta la dirección en español.' })
  }
  if (!parentId) {
    for (const idioma of IDIOMAS) {
      if (slug[idioma] && RESERVADAS.includes(slug[idioma])) errores.push({ campo: `slug.${idioma}`, mensaje: 'La dirección está reservada.' })
    }
  }
  if (errores.length) throw new ErrorApi(400, MENSAJES.noValido, { errores })
}

/**
 * Recalcula las URL de todas las páginas con un cambio aplicado y devuelve las
 * que cambian ({ id → path }). Comprueba que no se repiten.
 */
function recalcularRutas(paginas) {
  let rutas
  try {
    rutas = calcularRutas(paginas)
  } catch (e) {
    throw new ErrorApi(400, /ciclo/.test(e.message) ? 'Una página no puede colgar de sí misma ni de sus subpáginas.' : 'No se pudo calcular la dirección de la página.')
  }
  const vistas = new Map()
  for (const [id, ruta] of rutas) {
    for (const idioma of IDIOMAS) {
      const clave = `${idioma}:${ruta[idioma]}`
      if (vistas.has(clave) && vistas.get(clave) !== id) throw new ErrorApi(409, 'Ya hay otra página con esa dirección.')
      vistas.set(clave, id)
    }
  }
  const cambios = new Map()
  for (const p of paginas) {
    const nueva = rutas.get(p.id)
    if (JSON.stringify(nueva) !== JSON.stringify(p.path)) cambios.set(p.id, nueva)
  }
  return { rutas, cambios }
}

// ── GET /paginas ────────────────────────────────────────────────────
export async function listar({ db }) {
  const publicado = await fechaPublicacion(db)
  const { results } = await db.prepare(`
    SELECT p.id, p.kind, p.system_key, p.parent_id, p.internal_name, p.title, p.path, p.visible, p.show_in_lists,
           p.sort_order, p.updated_at,
           (SELECT count(*) FROM page_sections s WHERE s.page_id = p.id) AS n_secciones,
           max(p.updated_at, coalesce((SELECT max(s.updated_at) FROM page_sections s WHERE s.page_id = p.id), '')) AS ultimo_cambio
      FROM pages p
     ORDER BY p.sort_order, p.internal_name`).all()
  const paginas = results.map((f) => ({
    id: f.id,
    kind: f.kind,
    system_key: f.system_key,
    parent_id: f.parent_id,
    internal_name: f.internal_name,
    title: leerJson(f.title),
    path: leerJson(f.path),
    visible: bool(f.visible),
    show_in_lists: bool(f.show_in_lists),
    sort_order: f.sort_order,
    n_secciones: f.n_secciones,
    updated_at: f.updated_at,
    // Aproximado: cambió la página o alguna de sus secciones después de la última publicación.
    cambios_sin_publicar: publicado === null || f.ultimo_cambio > publicado,
  }))
  return ok({ paginas, plantillas: Object.entries(PLANTILLAS).map(([clave, p]) => ({ clave, nombre: p.nombre, descripcion: p.descripcion, kind: p.kind, madre: p.madre ?? null })) })
}

// ── GET /paginas/:id ────────────────────────────────────────────────
export async function leer({ db, params }) {
  return ok({ pagina: await leerPagina(db, params.id) })
}

// ── POST /paginas ───────────────────────────────────────────────────
export async function crear({ db, cuerpo, admin }) {
  soloClaves(cuerpo, ['plantilla', 'parent_id', 'internal_name', 'title', 'slug', 'header_style', 'visible', 'show_in_lists', 'en_menu'])
  const plantilla = PLANTILLAS[cuerpo.plantilla]
  if (!plantilla) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'plantilla', mensaje: `Plantilla desconocida (${Object.keys(PLANTILLAS).join(', ')}).` }] })
  }
  const kind = plantilla.kind
  const paginas = await todasLasPaginas(db)

  // Página madre
  let parentId = cuerpo.parent_id ?? null
  if (kind === 'trabajo' && !parentId) parentId = paginas.find((p) => p.system_key === 'trabajos')?.id ?? null
  if (parentId !== null && (typeof parentId !== 'string' || !RE_ID.test(parentId))) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'parent_id', mensaje: 'Página madre no válida.' }] })
  }
  if (parentId && !paginas.some((p) => p.id === parentId)) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'parent_id', mensaje: 'La página madre no existe.' }] })
  }

  // Nombre, título y dirección (si no llegan, se proponen)
  const nombre = typeof cuerpo.internal_name === 'string' ? cuerpo.internal_name : ''
  const titulo = cuerpo.title ?? (nombre ? { es: nombre } : undefined)
  const slug = cuerpo.slug ?? { es: crearSlug(titulo?.es ?? nombre) }
  const datos = exigirValido(validarCampos(camposPagina(kind), {
    internal_name: nombre,
    title: titulo,
    slug,
    header_style: cuerpo.header_style,
    visible: cuerpo.visible,
    show_in_lists: cuerpo.show_in_lists,
  }, { obligatorios: ['internal_name'] }))
  comprobarSlug(kind, datos.slug, parentId)
  if (cuerpo.en_menu !== undefined && typeof cuerpo.en_menu !== 'boolean') {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'en_menu', mensaje: 'Debe ser sí o no (true/false).' }] })
  }

  const id = nuevoId()
  const hermanas = paginas.filter((p) => (p.parent_id ?? null) === parentId)
  const orden = hermanas.reduce((m, p) => Math.max(m, p.sort_order), -1) + 1
  const nueva = { id, kind, parent_id: parentId, internal_name: datos.internal_name, slug: datos.slug, path: {}, sort_order: orden }
  const { rutas } = recalcularRutas([...paginas, nueva])
  const path = rutas.get(id)

  const sentencias = [
    db.prepare(`
      INSERT INTO pages (id, kind, parent_id, internal_name, title, slug, path, header_style, visible, show_in_lists, sort_order, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      id, kind, parentId, datos.internal_name, JSON.stringify(datos.title ?? {}), JSON.stringify(datos.slug), JSON.stringify(path),
      datos.header_style ?? 'clara', datos.visible ? 1 : 0, datos.show_in_lists === false ? 0 : 1, orden, admin.email,
    ),
  ]

  // Secciones de la plantilla. Los bloques globales se buscan por su clave; si
  // alguno se ha borrado, la sección simplemente no se crea.
  const { results: bloques } = await db.prepare(`SELECT id, key FROM global_blocks`).all()
  const bloquePorClave = new Map(bloques.map((x) => [x.key, x.id]))
  let n = 0
  for (const sec of seccionesDePlantilla(cuerpo.plantilla, { titulo: datos.title, crearId: nuevoIdElemento })) {
    n++
    if (sec.bloque) {
      const bloqueId = bloquePorClave.get(sec.bloque)
      if (!bloqueId) continue
      sentencias.push(db.prepare(`INSERT INTO page_sections (id, page_id, type, global_block_id, sort_order, updated_by) VALUES (?, ?, 'bloque_global', ?, ?, ?)`)
        .bind(nuevoId(), id, bloqueId, n * 10, admin.email))
    } else {
      const v = exigirValido(validarSeccion(sec.type, sec))
      sentencias.push(db.prepare(`INSERT INTO page_sections (id, page_id, type, sort_order, design, content, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .bind(nuevoId(), id, sec.type, n * 10, JSON.stringify(v.design), JSON.stringify(v.content), admin.email))
    }
  }

  // «Añadir al menú principal»
  if (cuerpo.en_menu) {
    const menu = await db.prepare(`SELECT id, content, updated_at FROM global_blocks WHERE key = 'menu'`).first()
    if (menu) {
      const contenido = leerJson(menu.content)
      const elementos = [...(contenido.elementos ?? []), { id: nuevoIdElemento(), enlace: { tipo: 'pagina', page_id: id } }]
      const v = exigirValido(validarSeccion('menu', { content: { ...contenido, elementos } }))
      sentencias.push(
        guardaVersion(db, 'global_blocks', menu.id, menu.updated_at),
        db.prepare(`UPDATE global_blocks SET content = ?, updated_by = ? WHERE id = ?`).bind(JSON.stringify(v.content), admin.email, menu.id),
        registro(db, admin.email, 'editar', 'bloque', menu.id, { campos: ['content'], motivo: 'nueva página en el menú' }),
      )
    }
  }

  sentencias.push(registro(db, admin.email, 'crear', 'pagina', id, { plantilla: cuerpo.plantilla, nombre: datos.internal_name }))
  await ejecutarLote(db, sentencias)
  return ok({ pagina: await leerPagina(db, id) }, 201)
}

// ── PUT /paginas/:id ────────────────────────────────────────────────
const COLUMNAS_PAGINA = ['internal_name', 'title', 'slug', 'header_style', 'visible', 'show_in_lists', 'seo', 'meta']
const COLUMNAS_JSON = ['title', 'slug', 'seo', 'meta']

export async function guardar({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['updated_at', 'parent_id', ...COLUMNAS_PAGINA])
  const version = versionDe(cuerpo)
  const fila = await db.prepare(`SELECT * FROM pages WHERE id = ?`).bind(params.id).first()
  comprobarVersion(fila, version)

  const cambios = Object.fromEntries(COLUMNAS_PAGINA.filter((k) => cuerpo[k] !== undefined).map((k) => [k, cuerpo[k]]))
  const resultado = validarCampos(camposPagina(fila.kind), cambios)
  const datos = exigirValido(resultado)
  await comprobarReferencias(db, resultado.referencias)

  // Madre: null o el id de una página que existe (la jerarquía la comprueba la base de datos)
  let parentId = fila.parent_id
  if (cuerpo.parent_id !== undefined) {
    parentId = cuerpo.parent_id
    if (parentId !== null && (typeof parentId !== 'string' || !RE_ID.test(parentId))) {
      throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'parent_id', mensaje: 'Página madre no válida.' }] })
    }
  }

  const sentencias = [guardaVersion(db, 'pages', params.id, version)]
  const sets = []
  const valores = []
  for (const k of COLUMNAS_PAGINA) {
    if (!(k in datos)) continue
    sets.push(`${k} = ?`)
    valores.push(COLUMNAS_JSON.includes(k) ? JSON.stringify(datos[k] ?? {}) : typeof datos[k] === 'boolean' ? (datos[k] ? 1 : 0) : datos[k])
  }
  if (cuerpo.parent_id !== undefined) {
    if (parentId === params.id) throw new ErrorApi(400, 'Una página no puede colgar de sí misma ni de sus subpáginas.')
    sets.push('parent_id = ?')
    valores.push(parentId)
  }

  // Si cambia la dirección o la madre: URL de esta página y de sus subpáginas.
  const rutasCambiadas = []
  if ('slug' in datos || cuerpo.parent_id !== undefined) {
    const slug = 'slug' in datos ? datos.slug : leerJson(fila.slug)
    comprobarSlug(fila.kind, slug, parentId)
    const paginas = (await todasLasPaginas(db)).map((p) => (p.id === params.id ? { ...p, slug, parent_id: parentId } : p))
    if (parentId && !paginas.some((p) => p.id === parentId)) {
      throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'parent_id', mensaje: 'La página madre no existe.' }] })
    }
    const { cambios: nuevas } = recalcularRutas(paginas)
    if (nuevas.has(params.id)) {
      sets.push('path = ?')
      valores.push(JSON.stringify(nuevas.get(params.id)))
    }
    for (const [id, path] of nuevas) {
      if (id === params.id) continue
      rutasCambiadas.push(id)
      sentencias.push(db.prepare(`UPDATE pages SET path = ?, updated_by = ? WHERE id = ?`).bind(JSON.stringify(path), admin.email, id))
    }
  }

  sets.push('updated_by = ?')
  valores.push(admin.email)
  sentencias.splice(1, 0, db.prepare(`UPDATE pages SET ${sets.join(', ')} WHERE id = ?`).bind(...valores, params.id))
  const campos = [...Object.keys(datos), ...(cuerpo.parent_id !== undefined ? ['parent_id'] : [])]
  sentencias.push(registro(db, admin.email, 'editar', 'pagina', params.id, { campos, ...(rutasCambiadas.length ? { subpaginas_con_nueva_url: rutasCambiadas.length } : {}) }))
  await ejecutarLote(db, sentencias)
  return ok({ pagina: await leerPagina(db, params.id) })
}

// ── PUT /paginas/orden ──────────────────────────────────────────────
export async function ordenar({ db, cuerpo, admin }) {
  soloClaves(cuerpo, ['parent_id', 'ids'])
  const parentId = cuerpo.parent_id ?? null
  const ids = cuerpo.ids
  if (!Array.isArray(ids) || ids.some((x) => typeof x !== 'string' || !RE_ID.test(x)) || new Set(ids).size !== ids.length) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'ids', mensaje: 'Debe ser la lista de ids de las páginas, sin repetir.' }] })
  }
  const { results } = parentId === null
    ? await db.prepare(`SELECT id FROM pages WHERE parent_id IS NULL`).all()
    : await db.prepare(`SELECT id FROM pages WHERE parent_id = ?`).bind(parentId).all()
  const hermanas = new Set(results.map((r) => r.id))
  if (hermanas.size !== ids.length || ids.some((x) => !hermanas.has(x))) {
    throw new ErrorApi(409, 'La lista de páginas ha cambiado. Recarga e inténtalo de nuevo.')
  }
  await ejecutarLote(db, [
    // Solo sort_order: no cambia la versión de las páginas (migración 0002).
    ...ids.map((id, i) => db.prepare(`UPDATE pages SET sort_order = ? WHERE id = ?`).bind(i, id)),
    registro(db, admin.email, 'editar', 'pagina', parentId, { campos: ['sort_order'], paginas: ids.length }),
  ])
  return ok({ ids })
}

// ── POST /paginas/:id/duplicar ──────────────────────────────────────
export async function duplicar({ db, params, admin }) {
  const original = await leerPagina(db, params.id)
  if (original.kind === 'inicio') throw new ErrorApi(409, 'La página de inicio no se puede duplicar.')

  const paginas = await todasLasPaginas(db)
  const id = nuevoId()
  const hermanas = paginas.filter((p) => (p.parent_id ?? null) === (original.parent_id ?? null))
  let slug
  let path
  for (let n = 1; n < 100 && !path; n++) {
    const sufijo = n === 1 ? '-copia' : `-copia-${n}`
    slug = Object.fromEntries(Object.entries(original.slug).map(([idioma, s]) => [idioma, `${s.slice(0, 80 - sufijo.length).replace(/-+$/, '')}${sufijo}`]))
    if (!Object.values(slug).every(slugValido)) continue
    try {
      path = recalcularRutas([...paginas, { id, kind: original.kind, parent_id: original.parent_id, slug, path: {} }]).rutas.get(id)
    } catch (e) {
      if (!(e instanceof ErrorApi) || e.status !== 409) throw e
    }
  }
  if (!path) throw new ErrorApi(409, 'No se encontró una dirección libre para la copia.')

  const nombre = `${original.internal_name} (copia)`.slice(0, 120)
  const sentencias = [
    db.prepare(`
      INSERT INTO pages (id, kind, parent_id, internal_name, title, slug, path, seo, meta, header_style, visible, show_in_lists, sort_order, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`).bind(
      id, original.kind, original.parent_id, nombre, JSON.stringify(original.title), JSON.stringify(slug), JSON.stringify(path),
      JSON.stringify(original.seo), JSON.stringify(original.meta), original.header_style, original.show_in_lists ? 1 : 0,
      hermanas.reduce((m, p) => Math.max(m, p.sort_order), -1) + 1, admin.email,
    ),
    ...original.secciones.map((s) => db.prepare(`
      INSERT INTO page_sections (id, page_id, type, global_block_id, sort_order, hidden, design, content, schema_version, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      nuevoId(), id, s.type, s.global_block_id, s.sort_order, s.hidden ? 1 : 0, JSON.stringify(s.design), JSON.stringify(s.content), s.schema_version, admin.email,
    )),
    registro(db, admin.email, 'crear', 'pagina', id, { duplicada_de: params.id }),
  ]
  await ejecutarLote(db, sentencias)
  return ok({ pagina: await leerPagina(db, id) }, 201)
}

// ── DELETE /paginas/:id ─────────────────────────────────────────────
export async function borrar({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['redirigir_a'])
  const fila = await db.prepare(`SELECT id, kind, system_key, internal_name, path FROM pages WHERE id = ?`).bind(params.id).first()
  if (!fila) throw new ErrorApi(404, MENSAJES.noEncontrado)
  if (fila.system_key) throw new ErrorApi(409, 'Esta página la necesita la web (inicio, trabajos, blog o contacto) y no se puede borrar.')
  const hijas = await db.prepare(`SELECT count(*) AS n FROM pages WHERE parent_id = ?`).bind(params.id).first()
  if (hijas.n > 0) throw new ErrorApi(409, 'Esta página tiene subpáginas. Bórralas o muévelas antes.')

  const sentencias = []
  // Redirección elegida al borrar (§3.3). Si no se elige, la publicación
  // redirigirá a la madre o a Inicio (§7.3, paso 4).
  if (cuerpo.redirigir_a !== undefined && cuerpo.redirigir_a !== null) {
    if (typeof cuerpo.redirigir_a !== 'string' || !RE_ID.test(cuerpo.redirigir_a) || cuerpo.redirigir_a === params.id) {
      throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'redirigir_a', mensaje: 'Página de destino no válida.' }] })
    }
    const destino = await db.prepare(`SELECT path FROM pages WHERE id = ?`).bind(cuerpo.redirigir_a).first()
    if (!destino) throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'redirigir_a', mensaje: 'La página de destino no existe.' }] })
    const { results: activos } = await db.prepare(`SELECT code FROM site_locales WHERE enabled = 1`).all()
    const desde = leerJson(fila.path)
    const hacia = leerJson(destino.path)
    for (const { code } of activos) {
      if (!desde[code] || !hacia[code] || desde[code] === hacia[code] || desde[code] === '/') continue
      sentencias.push(db.prepare(`
        INSERT INTO redirects (from_path, to_path, status, auto) VALUES (?, ?, 301, 1)
        ON CONFLICT (from_path) DO UPDATE SET to_path = excluded.to_path, status = 301, auto = 1`).bind(desde[code], hacia[code]))
    }
  }
  sentencias.push(
    db.prepare(`DELETE FROM pages WHERE id = ?`).bind(params.id),
    registro(db, admin.email, 'borrar', 'pagina', params.id, { nombre: fila.internal_name, ...(cuerpo.redirigir_a ? { redirigida_a: cuerpo.redirigir_a } : {}) }),
  )
  await ejecutarLote(db, sentencias)
  return ok({ borrada: params.id })
}

/** ¿Se puede poner este tipo de sección en esta página? (ficha del trabajo, newsletter) */
export async function comprobarTipoEnPagina(db, tipo, pagina) {
  const e = esquemaDe(tipo)
  if (!e || e.soloBloque) throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'type', mensaje: 'Tipo de sección desconocido.' }] })
  if (e.soloEn && !e.soloEn.includes(pagina.kind)) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'type', mensaje: 'Esta sección solo se usa en las páginas de trabajo.' }] })
  }
  if (e.modulo) {
    const f = await db.prepare(`SELECT value FROM site_settings WHERE key = 'modulos'`).first()
    if (!leerJson(f?.value)[e.modulo]) {
      throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'type', mensaje: 'Esta sección solo está disponible con su módulo activado.' }] })
    }
  }
}

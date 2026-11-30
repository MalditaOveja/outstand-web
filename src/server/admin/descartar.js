// API del panel: «Descartar cambios de esta página» (especificación §7.3;
// decisión 28; tablero L, 1, 2 y 4).
//
//   GET  /api/admin/paginas/:id/descartar   ¿se puede?, qué se perdería (para la ventana) y la «huella»
//   POST /api/admin/paginas/:id/descartar   { huella }: deja la página como en la última publicación
//
// La página vuelve a la COPIA PRIVADA que se guardó al publicar
// (shared/descartar.js; partes «borrador:<id>» de la instantánea actual): sus
// secciones (las nuevas se quitan, las borradas vuelven con su id, el orden, las
// ocultas, el contenido en todos los idiomas, el diseño y los ajustes finos) y
// sus Ajustes de la página (nombre, título, dirección, madre, cabecera, visible,
// listas, buscadores y ficha). Si cambia la dirección, se recalculan las de sus
// subpáginas. No toca otras páginas (salvo esas direcciones), los bloques
// globales ni las fotos. Su orden en la lista de Páginas no cambia (se comparte
// con las hermanas).
//
// Solo sale (y solo se puede) si la página está en la web, la instantánea
// actual tiene su copia y hay algo distinto. Las versiones publicadas antes de
// la copia privada no la tienen: ahí no se puede descartar.
//
// Dos personas a la vez: la ventana manda la «huella» de la página que leyó; si
// alguien la ha cambiado desde entonces, 409 (y el lote lleva sus propias
// guardas, por si el cambio llega en el último momento).
//
// Las filas que vuelven recuperan su fecha (updated_at) de la copia: así la
// página sale de «Cambios sin publicar». Si después todo el borrador queda
// como lo publicado, la barra vuelve a «Todo publicado» (decisión 4 de la 2b).
//
// audit_log: «editar» la página, con { descartar: true } en el detalle (la tabla
// no admite otra acción sin una migración).
import { ErrorApi, MENSAJES, ok, soloClaves, guardaVersion, registro, ejecutarLote, leerJson } from './comun.js'
import { instantaneaActual, leerCopia, copiasDelBorrador, coincideConBorrador } from './publicar.js'
import { copiaDePagina, diferencias, huella, canonico, SIN_COPIAS } from '../../shared/descartar.js'
import { calcularRutas, IDIOMAS } from '../../shared/paths.js'
import { esquemaDe } from '../../shared/schemas/index.js'

/** Lo que hay que decir cuando no se puede descartar. */
export const MOTIVOS = {
  nunca_publicada: 'Esta página no está en la web: no hay una versión publicada a la que volver.',
  sin_copia: 'La versión que está en la web se publicó antes de poder descartar cambios. Al volver a publicar, se podrá.',
  sin_cambios: 'Esta página no tiene cambios desde la última publicación.',
}

/** «Galería», «Bloque global «Presupuesto»»… */
function nombrador(bloques) {
  return (s) => {
    if (s.type === 'bloque_global') {
      const b = bloques.get(s.global_block_id)
      return b ? `Bloque global «${b}»` : 'Bloque global'
    }
    return esquemaDe(s.type)?.nombre ?? s.type
  }
}

/** La página del borrador (con sus secciones) en el formato de la copia. */
async function paginaDelBorrador(db, id) {
  const [pagina, secciones] = await db.batch([
    db.prepare(`SELECT * FROM pages WHERE id = ?`).bind(id),
    db.prepare(`SELECT * FROM page_sections WHERE page_id = ? ORDER BY sort_order, created_at`).bind(id),
  ])
  const fila = pagina.results[0]
  if (!fila) throw new ErrorApi(404, MENSAJES.noEncontrado)
  return { fila, filasSecciones: secciones.results, actual: copiaDePagina(fila, secciones.results) }
}

/**
 * Todo lo que hace falta para la ventana y para descartar.
 * @returns {Promise<{ fila, filasSecciones, actual, publicacion, copia, perdidas, motivo }>}
 */
async function estado(db, id) {
  const { fila, filasSecciones, actual } = await paginaDelBorrador(db, id)
  const publicacion = await db.prepare(`SELECT id, created_by, created_at FROM site_snapshots WHERE is_current = 1`).first()
  const base = { fila, filasSecciones, actual, publicacion: publicacion ?? null, copia: null, perdidas: null }
  if (!publicacion) return { ...base, motivo: 'nunca_publicada' }
  const enLaWeb = await db.prepare(`SELECT 1 AS si FROM snapshot_parts WHERE snapshot_id = ? AND part_key = ?`).bind(publicacion.id, `page:${id}`).first()
  if (!enLaWeb) return { ...base, motivo: 'nunca_publicada' }
  const copia = await leerCopia(db, publicacion.id, id)
  if (!copia) return { ...base, motivo: 'sin_copia' }
  const nombres = (await db.prepare(`SELECT id, name FROM global_blocks`).all()).results
  const perdidas = diferencias(copia, actual, nombrador(new Map(nombres.map((b) => [b.id, b.name]))))
  return { ...base, copia, perdidas, motivo: perdidas.hay ? null : 'sin_cambios' }
}

const publicacionDe = (p) => (p ? { id: p.id, fecha: p.created_at, por: p.created_by } : null)

// ── GET /paginas/:id/descartar ──────────────────────────────────────
export async function leer({ db, params }) {
  const e = await estado(db, params.id)
  return ok({
    disponible: e.motivo === null,
    motivo: e.motivo,
    mensaje: e.motivo ? MOTIVOS[e.motivo] : null,
    publicacion: publicacionDe(e.publicacion),
    perdidas: e.motivo === null ? e.perdidas : null,
    huella: huella(e.actual),
  })
}

// ── POST /paginas/:id/descartar ─────────────────────────────────────
export async function descartar({ db, cuerpo, params, admin }) {
  soloClaves(cuerpo, ['huella'])
  if (typeof cuerpo.huella !== 'string' || !/^[0-9a-f]{16}$/.test(cuerpo.huella)) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'huella', mensaje: 'Falta la versión de la página que se leyó.' }] })
  }
  const e = await estado(db, params.id)
  // Dos personas a la vez: la página ya no es la que se vio en la ventana.
  if (huella(e.actual) !== cuerpo.huella) throw conflicto(e)
  if (e.motivo) throw new ErrorApi(409, MOTIVOS[e.motivo])
  const { copia, actual, fila, filasSecciones, publicacion } = e

  // ── Lo que tiene que existir para volver ──────────────────────────
  await comprobarMadre(db, copia, publicacion.id)
  await comprobarBloques(db, copia, publicacion.id)
  await comprobarFotos(db, copia)
  const otras = (await db.prepare(`SELECT id, kind, system_key, parent_id, internal_name, slug, path FROM pages WHERE id <> ?`).bind(params.id).all()).results
    .map((p) => ({ ...p, slug: leerJson(p.slug), path: leerJson(p.path) }))
  const rutas = rutasConCopia(otras, copia)

  // ── El lote (atómico) ─────────────────────────────────────────────
  const sentencias = [
    guardaVersion(db, 'pages', params.id, fila.updated_at),
    guardaSecciones(db, params.id, filasSecciones),
  ]
  const idsCopia = copia.secciones.map((s) => s.id)
  // Las secciones nuevas, fuera.
  sentencias.push(db.prepare(`DELETE FROM page_sections WHERE page_id = ? AND id NOT IN (SELECT value FROM json_each(?))`)
    .bind(params.id, JSON.stringify(idsCopia)))
  const ahora = new Map(actual.secciones.map((s) => [s.id, s]))
  const porId = new Map(filasSecciones.map((f) => [f.id, f]))
  for (const s of copia.secciones) {
    const hoy = ahora.get(s.id)
    if (!hoy) {
      // La que se borró, de vuelta (con su id, su fecha y quién la cambió por última vez).
      sentencias.push(db.prepare(`
        INSERT INTO page_sections (id, page_id, type, global_block_id, sort_order, hidden, design, content, schema_version, updated_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
        s.id, params.id, s.type, s.global_block_id, s.sort_order, s.hidden ? 1 : 0, JSON.stringify(s.design ?? {}),
        JSON.stringify(s.content ?? {}), s.schema_version ?? 1, s.updated_by, s.created_at, s.updated_at,
      ))
    } else if (canonico(sinFechas(hoy)) !== canonico(sinFechas(s))) {
      // Cambiada: todo como estaba, con su fecha de entonces.
      sentencias.push(db.prepare(`
        UPDATE page_sections SET type = ?, global_block_id = ?, sort_order = ?, hidden = ?, design = ?, content = ?, schema_version = ?,
               updated_by = ?, updated_at = ? WHERE id = ?`).bind(
        s.type, s.global_block_id, s.sort_order, s.hidden ? 1 : 0, JSON.stringify(s.design ?? {}), JSON.stringify(s.content ?? {}),
        s.schema_version ?? 1, s.updated_by, s.updated_at, s.id,
      ))
    } else if (porId.get(s.id)?.sort_order !== s.sort_order) {
      // Igual, pero en otro sitio: solo el orden (no cambia su fecha).
      sentencias.push(db.prepare(`UPDATE page_sections SET sort_order = ? WHERE id = ?`).bind(s.sort_order, s.id))
    }
  }

  // Los Ajustes de la página y su dirección (y las de sus subpáginas).
  const nuevaRuta = rutas.get(params.id)
  if (e.perdidas.ajustes.length) {
    sentencias.push(db.prepare(`
      UPDATE pages SET internal_name = ?, title = ?, slug = ?, parent_id = ?, header_style = ?, visible = ?, show_in_lists = ?,
             seo = ?, meta = ?, path = ?, updated_by = ?, updated_at = ? WHERE id = ?`).bind(
      copia.internal_name, JSON.stringify(copia.title ?? {}), JSON.stringify(copia.slug ?? {}), copia.parent_id ?? null,
      copia.header_style, copia.visible ? 1 : 0, copia.show_in_lists ? 1 : 0, JSON.stringify(copia.seo ?? {}),
      JSON.stringify(copia.meta ?? {}), JSON.stringify(nuevaRuta), copia.updated_by, copia.updated_at, params.id,
    ))
  }
  const subpaginas = []
  for (const p of otras) {
    const r = rutas.get(p.id)
    if (canonico(r) === canonico(p.path)) continue
    subpaginas.push(p.id)
    // Si la subpágina vuelve a estar como en la web, recupera también su fecha.
    const suya = await leerCopia(db, publicacion.id, p.id)
    const comoEnLaWeb = suya && canonico(suya.path) === canonico(r) && !(await sinPublicarAparte(db, p.id, suya))
    sentencias.push(comoEnLaWeb
      ? db.prepare(`UPDATE pages SET path = ?, updated_by = ?, updated_at = ? WHERE id = ?`).bind(JSON.stringify(r), suya.updated_by, suya.updated_at, p.id)
      : db.prepare(`UPDATE pages SET path = ?, updated_by = ? WHERE id = ?`).bind(JSON.stringify(r), admin.email, p.id))
  }

  const d = e.perdidas
  sentencias.push(registro(db, admin.email, 'editar', 'pagina', params.id, {
    descartar: true,
    version: publicacion.id,
    secciones_cambiadas: d.cambiadas.length,
    secciones_quitadas: d.nuevas.length,
    secciones_recuperadas: d.vuelven.length,
    orden: d.orden,
    ajustes: d.ajustes,
    ...(subpaginas.length ? { subpaginas_con_nueva_url: subpaginas.length } : {}),
  }))
  await ejecutarLote(db, sentencias)

  // ¿Queda todo el borrador como lo publicado? Entonces, «Todo publicado».
  const ultimo = (await db.prepare(`SELECT last_change_at FROM site_state WHERE id = 1`).first())?.last_change_at
  if (ultimo && await borradorComoPublicado(db, publicacion)) {
    // Solo si nadie ha cambiado nada en este rato (si no, last_change_at ya es otro).
    await db.prepare(`UPDATE site_state SET last_change_at = ? WHERE id = 1 AND last_change_at = ?`).bind(publicacion.created_at, ultimo).run()
  }

  const r = await paginaDelBorrador(db, params.id)
  return ok({
    descartado: true,
    publicacion: publicacionDe(publicacion),
    huella: huella(r.actual),
    subpaginas_con_nueva_url: subpaginas.length,
  })
}

// ── Ayudas ──────────────────────────────────────────────────────────
const sinFechas = (s) => ({
  type: s.type, global_block_id: s.global_block_id ?? null, hidden: Boolean(s.hidden),
  design: s.design ?? {}, content: s.content ?? {}, schema_version: s.schema_version ?? 1,
})

/** 409 «Mireia ha cambiado esta página» (con quién, si se sabe). */
function conflicto(e) {
  const filas = [e.fila, ...e.filasSecciones].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
  return new ErrorApi(409, MENSAJES.conflicto, { updated_at: filas[0]?.updated_at ?? null, updated_by: filas[0]?.updated_by ?? null })
}

/** Guarda del lote: las secciones de la página son las mismas que se leyeron (ids, fechas y orden). */
function guardaSecciones(db, paginaId, filas) {
  const firma = [...filas].sort((a, b) => (a.id < b.id ? -1 : 1)).map((f) => `${f.id}:${f.updated_at}:${f.sort_order}`).join('|')
  return db.prepare(`
    SELECT CASE WHEN coalesce((SELECT group_concat(x, '|') FROM (
             SELECT id || ':' || updated_at || ':' || sort_order AS x FROM page_sections WHERE page_id = ?1 ORDER BY id)), '') = ?2
      THEN 1 ELSE abs(-9223372036854775807 - 1) END AS guarda`).bind(paginaId, firma)
}

/** La madre que tenía en la web tiene que seguir existiendo. */
async function comprobarMadre(db, copia, snapshotId) {
  if (!copia.parent_id) return
  const madre = await db.prepare(`SELECT id FROM pages WHERE id = ?`).bind(copia.parent_id).first()
  if (madre) return
  const suya = await leerCopia(db, snapshotId, copia.parent_id)
  throw new ErrorApi(409, `En la web, esta página cuelga de «${suya?.internal_name || 'otra página'}», que ya se ha borrado. Cambia su página madre en los Ajustes de la página en lugar de descartar.`)
}

/** Los bloques globales de sus secciones tienen que seguir existiendo. */
async function comprobarBloques(db, copia, snapshotId) {
  const ids = [...new Set(copia.secciones.map((s) => s.global_block_id).filter(Boolean))]
  if (!ids.length) return
  const { results } = await db.prepare(`SELECT value AS id FROM json_each(?) WHERE value NOT IN (SELECT id FROM global_blocks)`).bind(JSON.stringify(ids)).all()
  if (!results.length) return
  const nombre = (await instantaneaActual(db, snapshotId))?.partes?.globals?.[results[0].id]?.name
  const cual = nombre ? `el bloque global «${nombre}»` : 'un bloque global'
  throw new ErrorApi(409, `En la web, esta página usa ${cual}, que ya se ha borrado. No se puede descartar.`)
}

/** Ids de fotos de un valor: los campos «media» y las fotos dentro de los textos («media/<id>/»). */
export function fotosDe(valor) {
  const ids = new Set()
  const recorrer = (v) => {
    if (typeof v === 'string') {
      for (const m of v.matchAll(/media\/([a-z0-9]{8,64})\//g)) ids.add(m[1])
    } else if (Array.isArray(v)) v.forEach(recorrer)
    else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (k === 'media' && typeof x === 'string') ids.add(x)
        else recorrer(x)
      }
    }
  }
  recorrer(valor)
  return [...ids]
}

/** Las fotos de la copia tienen que seguir en Medios (mientras la copia las use, no se pueden borrar). */
async function comprobarFotos(db, copia) {
  const ids = fotosDe([copia.secciones, copia.seo, copia.meta])
  if (!ids.length) return
  const { results } = await db.prepare(`SELECT value AS id FROM json_each(?) WHERE value NOT IN (SELECT id FROM media)`).bind(JSON.stringify(ids)).all()
  if (results.length) throw new ErrorApi(409, 'Una foto que esta página tiene en la web ya no está en Medios. No se puede descartar.')
}

/**
 * Las direcciones de todas las páginas con esta como en la copia. Si la que
 * tenía la usa ahora otra página, 409 diciendo cuál.
 */
function rutasConCopia(otras, copia) {
  const paginas = [...otras, { id: copia.id, kind: copia.kind, system_key: copia.system_key, parent_id: copia.parent_id, internal_name: copia.internal_name, slug: copia.slug, path: copia.path }]
  let rutas
  try {
    rutas = calcularRutas(paginas)
  } catch (err) {
    if (/ciclo/.test(err.message)) throw new ErrorApi(409, 'La página madre que tenía en la web cuelga ahora de esta página. Cambia la página madre en los Ajustes de la página en lugar de descartar.')
    throw new ErrorApi(409, 'No se puede calcular la dirección que tenía en la web.')
  }
  const nombres = new Map(paginas.map((p) => [p.id, p.internal_name]))
  const vistas = new Map()
  for (const [id, ruta] of rutas) {
    for (const idioma of IDIOMAS) {
      const clave = `${idioma}:${ruta[idioma]}`
      const otra = vistas.get(clave)
      if (otra && otra !== id) {
        const ajena = otra === copia.id ? id : otra
        throw new ErrorApi(409, `La dirección ${ruta[idioma]} la usa ahora «${nombres.get(ajena)}». Cambia la dirección de esa página y vuelve a intentarlo.`)
      }
      vistas.set(clave, id)
    }
  }
  return rutas
}

/** ¿La página tiene cambios propios (aparte de su dirección) desde la publicación? */
async function sinPublicarAparte(db, id, copia) {
  const { actual } = await paginaDelBorrador(db, id)
  return diferencias(copia, actual).hay
}

/** Tablas del borrador que no son páginas ni secciones (con updated_at). */
const OTRAS_TABLAS = ['global_blocks', 'site_settings', 'brand_tokens', 'site_locales', 'legal_pages', 'legal_owners', 'cookies', 'third_party_scripts', 'media', 'blog_posts', 'redirects', 'pages', 'page_sections']

/**
 * ¿El borrador entero está como lo publicado? Lo público igual (como
 * «Lo publicado no coincide»), las redirecciones iguales, cada página igual a
 * su copia (y las mismas páginas) y nada cambiado después de publicar.
 */
export async function borradorComoPublicado(db, publicacion) {
  const desde = publicacion.created_at
  const cambiadas = await db.prepare(`SELECT ${OTRAS_TABLAS.map((t) => `EXISTS (SELECT 1 FROM ${t} WHERE updated_at > ?1)`).join(' OR ')} AS hay`).bind(desde).first()
  if (cambiadas?.hay) return false

  const actual = await instantaneaActual(db, publicacion.id)
  if (!actual || !(await coincideConBorrador(db, actual))) return false

  const tabla = (await db.prepare(`SELECT from_path, to_path, status FROM redirects`).all()).results
    .map((r) => ({ from: r.from_path, to: r.to_path, status: r.status ?? 301 }))
  const ordenar = (l) => l.map(canonico).sort()
  if (canonico(ordenar(tabla)) !== canonico(ordenar(actual.partes.redirects ?? []))) return false

  const copias = (await db.prepare(`SELECT part_key, data FROM snapshot_parts WHERE snapshot_id = ? AND NOT (${SIN_COPIAS})`).bind(publicacion.id).all()).results
  const porClave = new Map(copias.map((c) => [c.part_key, leerJson(c.data, null)]))
  const borrador = await copiasDelBorrador(db)
  if (borrador.length !== porClave.size) return false
  for (const [clave, pagina] of borrador) {
    const suya = porClave.get(clave)
    if (!suya || diferencias(suya, pagina).hay) return false
  }
  return true
}


// API del panel: revisión antes de publicar y publicación (especificación §7.3,
// §8.3, §8.4, §13.2 y §13.3).
//
//   GET  /api/admin/revision    los avisos de §8.4 sobre el borrador (rojo y ámbar)
//   POST /api/admin/publicar    { nota?, confirmar_avisos?, from? }
//
// Publicar:
//  1. Una publicación cada 2 minutos (deploy_log): si no, 429 con los segundos
//     que faltan. Lo comprueba también una «guarda» dentro del lote, así dos
//     pulsaciones a la vez no publican dos veces.
//  2. Sin «from»: revisa el borrador. Con algo rojo, 409 con la revisión; con
//     avisos ámbar, hace falta confirmar_avisos: true (si no, 409).
//  3. Crea la instantánea en UN SOLO LOTE de D1, que es atómico: la marca como
//     actual, guarda sus partes, actualiza las redirecciones, borra las que
//     pasen de 30 y deja su línea en deploy_log y en audit_log.
//     Con «from» («Volver a esta versión»): copia aquella instantánea como
//     nueva actual; el borrador y la tabla de redirecciones no cambian. La copia
//     lleva además las 301 de las direcciones que desaparecen de la web (las de
//     la versión que se quita), para que nada dé 404.
//  5. coincideConBorrador: después de volver a una versión, si lo publicado
//     es igual al borrador (GET /estado lo usa para «Lo publicado no coincide
//     con el borrador», §8.3).
//  4. Avisa a Cloudflare para que genere la web (Deploy Hook). En local lo
//     recibe scripts/dev-local.mjs, que hace de Cloudflare.
//  6. Copia privada del borrador (decisión 28, parte 2b): cada instantánea
//     guarda también cada página tal como estaba en el borrador (con sus
//     secciones ocultas, los textos de los idiomas apagados y su nombre
//     interno) en las partes «borrador:<id>». Nunca salen en la web ni en
//     /api/public/snapshot; «Descartar cambios» vuelve a ellas
//     (src/server/admin/descartar.js). «Volver a esta versión» las copia con
//     lo demás.
import { ErrorApi, MENSAJES, ok, soloClaves, ejecutarLote, leerJson, bool } from './comun.js'
import { leerFilasBorrador } from './vista-previa.js'
import { construirSitio } from '../../shared/sitio.js'
import { revisar } from '../../shared/revision.js'
import { sitioPublicable, partesInstantanea, serializarPartes, sitioDeInstantanea, direcciones, MAX_INSTANTANEAS } from '../../shared/snapshot.js'
import { calcularRedirecciones, mismasRedirecciones } from '../../shared/redirecciones.js'
import { idiomasActivos, paginaInicio } from '../../shared/sitio.js'
import { copiaDePagina, claveCopia, PREFIJO_COPIA, SIN_COPIAS, canonico } from '../../shared/descartar.js'

/** Segundos entre dos publicaciones (§8.3, paso 2). */
export const ESPERA_SEGUNDOS = 120
const MAX_NOTA = 200
const ESPERA_AVISO_MS = 10_000

/** El borrador listo para revisar y publicar (con los servicios externos). */
async function leerBorrador(db) {
  const [filas, servicios] = await Promise.all([
    leerFilasBorrador(db),
    db.prepare(`SELECT provider, category, config, enabled FROM third_party_scripts ORDER BY sort_order, created_at`).all(),
  ])
  return { filas, servicios: servicios.results.map((s) => ({ ...s, config: leerJson(s.config), enabled: bool(s.enabled) })) }
}

/**
 * La instantánea actual (o la «id»): { id, created_at, note, partes } o null.
 * Sin las copias privadas del borrador (partes «borrador:<id>»): para eso, leerCopia.
 */
export async function instantaneaActual(db, id = null) {
  const fila = id === null
    ? await db.prepare(`SELECT id, note, created_by, created_at FROM site_snapshots WHERE is_current = 1`).first()
    : await db.prepare(`SELECT id, note, created_by, created_at FROM site_snapshots WHERE id = ?`).bind(id).first()
  if (!fila) return null
  const { results } = await db.prepare(`SELECT part_key, data FROM snapshot_parts WHERE snapshot_id = ? AND ${SIN_COPIAS} ORDER BY part_key`).bind(fila.id).all()
  return { ...fila, partes: Object.fromEntries(results.map((r) => [r.part_key, leerJson(r.data, null)])) }
}


/** La copia privada de una página en una instantánea (o null si no la tiene). */
export async function leerCopia(db, snapshotId, paginaId) {
  const f = await db.prepare(`SELECT data FROM snapshot_parts WHERE snapshot_id = ? AND part_key = ?`).bind(snapshotId, claveCopia(paginaId)).first()
  return f ? leerJson(f.data, null) : null
}

/** Las copias privadas de todas las páginas del borrador: Array<[clave, objeto]>. */
export async function copiasDelBorrador(db) {
  const [paginas, secciones] = await db.batch([
    db.prepare(`SELECT * FROM pages ORDER BY id`),
    db.prepare(`SELECT * FROM page_sections ORDER BY page_id, sort_order, created_at`),
  ])
  const porPagina = new Map()
  for (const s of secciones.results) {
    if (!porPagina.has(s.page_id)) porPagina.set(s.page_id, [])
    porPagina.get(s.page_id).push(s)
  }
  return paginas.results.map((p) => [claveCopia(p.id), copiaDePagina(p, porPagina.get(p.id) ?? [])])
}

/** Segundos que faltan para poder publicar otra vez (0 = ya se puede). */
export async function segundosDeEspera(db) {
  const fila = await db.prepare(`
    SELECT CAST(max(0, ?1 - (julianday('now') - julianday(max(created_at))) * 86400) AS INTEGER) + 0 AS espera
      FROM deploy_log`).bind(ESPERA_SEGUNDOS).first()
  const espera = fila?.espera
  return espera == null ? 0 : Math.max(0, Math.ceil(Number(espera)))
}

export async function revision({ db }) {
  const { filas } = await leerBorrador(db)
  return ok({ revision: revisar(construirSitio(filas)), espera: await segundosDeEspera(db) })
}

/** Sentencia que deshace el lote si alguien ha publicado en los últimos 2 minutos. */
const guardaEspera = (db) => db.prepare(`
  SELECT CASE WHEN EXISTS (SELECT 1 FROM deploy_log WHERE julianday(created_at) > julianday('now') - ?1 / 86400.0)
    THEN abs(-9223372036854775807 - 1) ELSE 1 END AS guarda`).bind(ESPERA_SEGUNDOS)

const ID_NUEVA = `(SELECT max(id) FROM site_snapshots)`

export async function publicar({ db, env, cuerpo, admin }) {
  soloClaves(cuerpo, ['nota', 'confirmar_avisos', 'from'])
  const nota = cuerpo.nota === undefined ? '' : cuerpo.nota
  if (typeof nota !== 'string' || nota.length > MAX_NOTA) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'nota', mensaje: `La nota tiene como mucho ${MAX_NOTA} caracteres.` }] })
  }
  if (cuerpo.confirmar_avisos !== undefined && typeof cuerpo.confirmar_avisos !== 'boolean') {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'confirmar_avisos', mensaje: 'Debe ser sí o no (true/false).' }] })
  }
  const desde = cuerpo.from
  if (desde !== undefined && (!Number.isInteger(desde) || desde < 1)) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'from', mensaje: 'La versión no es válida.' }] })
  }

  const espera = await segundosDeEspera(db)
  if (espera > 0) throw esperaError(espera)

  let sentencias
  let detalle
  let tipo
  if (desde !== undefined) {
    // «Volver a esta versión»: copia aquella instantánea como nueva actual (§8.3).
    const [vieja, actual] = await Promise.all([instantaneaActual(db, desde), instantaneaActual(db)])
    if (!vieja) throw new ErrorApi(404, 'Esa versión ya no está en el historial.')
    tipo = 'republicar'
    detalle = { desde, nota: nota.trim() }
    const redirecciones = redireccionesAlVolver(actual?.partes, vieja.partes)
    const copias = (await db.prepare(`SELECT count(*) AS n FROM snapshot_parts WHERE snapshot_id = ? AND NOT (${SIN_COPIAS})`).bind(desde).first())?.n ?? 0
    sentencias = [
      guardaEspera(db),
      db.prepare(`UPDATE site_snapshots SET is_current = 0 WHERE is_current = 1`),
      db.prepare(`INSERT INTO site_snapshots (is_current, note, parts_count, created_by) VALUES (1, ?, ?, ?)`)
        .bind(nota.trim() || `Vuelta a la versión ${desde}`, Object.keys({ ...vieja.partes, redirects: 1 }).length + copias, admin.email),
      // Todas sus partes, también las copias privadas del borrador (para «Descartar»).
      db.prepare(`INSERT INTO snapshot_parts (snapshot_id, part_key, data) SELECT ${ID_NUEVA}, part_key, data FROM snapshot_parts WHERE snapshot_id = ? AND part_key <> 'redirects'`).bind(desde),
      db.prepare(`INSERT INTO snapshot_parts (snapshot_id, part_key, data) VALUES (${ID_NUEVA}, 'redirects', ?)`).bind(JSON.stringify(redirecciones)),
    ]
  } else {
    const { filas, servicios } = await leerBorrador(db)
    const borrador = construirSitio(filas)
    const rev = revisar(borrador)
    if (rev.rojos.length) throw new ErrorApi(409, 'Antes de publicar hay que arreglar lo que está en rojo.', { revision: rev })
    if (rev.ambar.length && cuerpo.confirmar_avisos !== true) throw new ErrorApi(409, 'Hay avisos sin confirmar.', { revision: rev })

    const publicado = sitioPublicable(borrador, { servicios })
    const actual = await instantaneaActual(db)
    const existentes = (await db.prepare(`SELECT from_path, to_path, status, auto, created_at FROM redirects`).all()).results
    const madresBorrador = Object.fromEntries(Object.values(borrador.paginas).map((p) => [p.id, p.parent_id]))
    const redirecciones = calcularRedirecciones({
      antes: actual ? direcciones(sitioDeInstantanea(actual.partes)) : {},
      despues: direcciones(publicado),
      madresBorrador,
      activos: idiomasActivos(publicado),
      existentes,
      inicio: paginaInicio(publicado)?.id,
    })
    // Lo público y, aparte, la copia privada de cada página del borrador.
    const partes = serializarPartes({ ...partesInstantanea(publicado, redirecciones), ...Object.fromEntries(await copiasDelBorrador(db)) })
    tipo = 'publicar'
    detalle = { nota: nota.trim(), paginas: Object.keys(publicado.paginas).length, avisos: rev.ambar.reduce((n, g) => n + g.total, 0) }

    sentencias = [guardaEspera(db)]
    // Las redirecciones van ANTES que la instantánea: así su hora queda
    // detrás y «cambios sin publicar» no se enciende por ellas.
    if (!mismasRedirecciones(existentes.map((r) => ({ ...r, auto: bool(r.auto) })), redirecciones)) {
      sentencias.push(db.prepare(`DELETE FROM redirects`))
      for (const r of redirecciones) {
        sentencias.push(r.created_at
          ? db.prepare(`INSERT INTO redirects (from_path, to_path, status, auto, created_at) VALUES (?, ?, ?, ?, ?)`).bind(r.from_path, r.to_path, r.status, r.auto ? 1 : 0, r.created_at)
          : db.prepare(`INSERT INTO redirects (from_path, to_path, status, auto) VALUES (?, ?, ?, ?)`).bind(r.from_path, r.to_path, r.status, r.auto ? 1 : 0))
      }
    }
    sentencias.push(
      db.prepare(`UPDATE site_snapshots SET is_current = 0 WHERE is_current = 1`),
      db.prepare(`INSERT INTO site_snapshots (is_current, note, parts_count, created_by) VALUES (1, ?, ?, ?)`).bind(nota.trim(), partes.length, admin.email),
      ...partes.map(([clave, texto]) => db.prepare(`INSERT INTO snapshot_parts (snapshot_id, part_key, data) VALUES (${ID_NUEVA}, ?, ?)`).bind(clave, texto)),
    )
  }

  sentencias.push(
    // Las 30 últimas (al borrar una instantánea se borran sus partes).
    db.prepare(`DELETE FROM site_snapshots WHERE id NOT IN (SELECT id FROM site_snapshots ORDER BY id DESC LIMIT ?)`).bind(MAX_INSTANTANEAS),
    db.prepare(`INSERT INTO deploy_log (requested_by, snapshot_id, kind) VALUES (?, ${ID_NUEVA}, ?)`).bind(admin.email, tipo),
    db.prepare(`INSERT INTO audit_log (actor, action, entity, entity_id, detail) VALUES (?, ?, 'publicacion', CAST(${ID_NUEVA} AS TEXT), ?)`)
      .bind(admin.email, tipo, JSON.stringify(detalle)),
  )

  try {
    await ejecutarLote(db, sentencias)
  } catch (e) {
    // La guarda de la espera: otra publicación se ha colado en estos segundos.
    if (e instanceof ErrorApi && e.status === 409 && e.message === MENSAJES.conflicto) throw esperaError(await segundosDeEspera(db) || ESPERA_SEGUNDOS)
    throw e
  }

  const nueva = await db.prepare(`SELECT id, note, created_by, created_at FROM site_snapshots WHERE is_current = 1`).first()
  const construccion = await avisarConstruccion(env, nueva.id)
  if (construccion === 'fallo') {
    await db.prepare(`UPDATE deploy_log SET ok = 0 WHERE snapshot_id = ?`).bind(nueva.id).run()
  }
  return ok({
    publicacion: { id: nueva.id, nota: nueva.note, por: nueva.created_by, fecha: nueva.created_at, tipo },
    construccion,
    espera: ESPERA_SEGUNDOS,
  })
}

/**
 * Las redirecciones de la versión a la que se vuelve, más las 301 de las
 * direcciones de la versión que se quita y que dejan de existir (y las que ya
 * tenía la web). Cadenas acortadas y sin bucles (shared/redirecciones.js).
 * @returns {Array<{ from, to, status }>}  como la parte «redirects»
 */
export function redireccionesAlVolver(partesActuales, partesViejas) {
  const vieja = sitioDeInstantanea(partesViejas ?? {})
  const actual = partesActuales ? sitioDeInstantanea(partesActuales) : null
  // Las de la web de ahora y, encima, las de la versión que vuelve.
  const existentes = new Map()
  for (const r of [...(actual?.redirecciones ?? []), ...vieja.redirecciones]) {
    existentes.set(r.from, { from_path: r.from, to_path: r.to, status: r.status ?? 301, auto: true })
  }
  const lista = calcularRedirecciones({
    antes: actual ? direcciones(actual) : {},
    despues: direcciones(vieja),
    activos: idiomasActivos(vieja),
    existentes: [...existentes.values()],
    inicio: paginaInicio(vieja)?.id,
  })
  return lista.map((r) => ({ from: r.from_path, to: r.to_path, status: r.status ?? 301 }))
}


/**
 * ¿Lo publicado es igual a lo que se publicaría ahora con el borrador?
 * Se compara todo menos las redirecciones (al volver a una versión, la copia
 * lleva 301 de más que el borrador no tiene, y no cambian lo que se ve).
 */
export async function coincideConBorrador(db, actual) {
  if (!actual) return false
  const { filas, servicios } = await leerBorrador(db)
  const nuevas = JSON.parse(JSON.stringify(partesInstantanea(sitioPublicable(construirSitio(filas), { servicios }))))
  const claves = (o) => Object.keys(o ?? {}).filter((k) => k !== 'redirects' && !k.startsWith(PREFIJO_COPIA)).sort()
  const a = claves(actual.partes)
  const b = claves(nuevas)
  if (a.length !== b.length || a.some((k, i) => k !== b[i])) return false
  return a.every((k) => canonico(actual.partes[k]) === canonico(nuevas[k]))
}

function esperaError(segundos) {
  return new ErrorApi(429, 'Se acaba de publicar. Espera un poco y vuelve a intentarlo.', { espera: segundos })
}

/**
 * Pide a Cloudflare que genere la web (Deploy Hook). La dirección es secreta
 * (DEPLOY_HOOK_URL): nunca sale de aquí ni llega al navegador.
 * @returns {Promise<'lanzada' | 'sin_aviso' | 'fallo'>}
 */
export async function avisarConstruccion(env, id) {
  const gancho = String(env.DEPLOY_HOOK_URL ?? '').trim()
  if (!gancho) return 'sin_aviso'
  try {
    const r = await fetch(gancho, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshot: id }),
      signal: AbortSignal.timeout(ESPERA_AVISO_MS),
    })
    if (!r.ok) {
      console.error('[publicar] el Deploy Hook respondió', r.status)
      return 'fallo'
    }
    await r.body?.cancel?.()
    return 'lanzada'
  } catch (e) {
    console.error('[publicar] no se pudo avisar al Deploy Hook:', String(e?.message ?? e))
    return 'fallo'
  }
}

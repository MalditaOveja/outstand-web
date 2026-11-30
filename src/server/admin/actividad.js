// API del panel: quién soy, estado del borrador, registro de actividad y
// administradoras (solo lectura) (especificación §3.0, §3.2 y §3.18).
//
//   GET /api/admin/yo                 la persona que ha entrado
//   GET /api/admin/estado             «Todo publicado», «Cambios sin publicar» o «Lo publicado no coincide con el borrador», con la lista
//   GET /api/admin/actividad          registro de actividad (audit_log), de 50 en 50
//   GET /api/admin/administradoras    quién tiene acceso y cuándo entró por última vez
//
// Las administradoras se dan de alta y de baja SOLO desde la consola (§13.3,
// regla 11): aquí no hay ninguna ruta para cambiarlas.
import { ErrorApi, MENSAJES, ok, enteroDe, leerJson, bool } from './comun.js'
import { segundosDeEspera, coincideConBorrador, instantaneaActual } from './publicar.js'

export async function yo({ admin, env }) {
  return ok({ email: admin.email, name: admin.name, entorno: env.ENVIRONMENT ?? null })
}

export async function estado({ db }) {
  const [estadoFila, actual] = await db.batch([
    db.prepare(`SELECT last_change_at FROM site_state WHERE id = 1`),
    db.prepare(`SELECT id, note, created_by, created_at FROM site_snapshots WHERE is_current = 1`),
  ])
  const ultimoCambio = estadoFila.results[0]?.last_change_at ?? null
  const publicado = actual.results[0] ?? null
  const desde = publicado?.created_at ?? ''

  // Lo tocado desde la última publicación (§3.2). Los borrados no aparecen en
  // la lista, pero sí cuentan para «cambios sin publicar».
  const [paginas, bloques, ajustes, otros] = await db.batch([
    db.prepare(`
      SELECT p.id, p.internal_name FROM pages p
       WHERE p.updated_at > ?1 OR EXISTS (SELECT 1 FROM page_sections s WHERE s.page_id = p.id AND s.updated_at > ?1)
       ORDER BY p.sort_order`).bind(desde),
    db.prepare(`SELECT id, key, name FROM global_blocks WHERE updated_at > ? ORDER BY name`).bind(desde),
    db.prepare(`SELECT key FROM site_settings WHERE updated_at > ? ORDER BY key`).bind(desde),
    // D1 limita las uniones de SELECT: se pregunta todo en una sola fila.
    db.prepare(`
      SELECT EXISTS (SELECT 1 FROM brand_tokens WHERE updated_at > ?1) AS colores,
             EXISTS (SELECT 1 FROM site_locales WHERE updated_at > ?1) AS idiomas,
             (EXISTS (SELECT 1 FROM legal_pages WHERE updated_at > ?1) OR EXISTS (SELECT 1 FROM legal_owners WHERE updated_at > ?1)) AS legal,
             (EXISTS (SELECT 1 FROM cookies WHERE updated_at > ?1) OR EXISTS (SELECT 1 FROM third_party_scripts WHERE updated_at > ?1)) AS cookies,
             EXISTS (SELECT 1 FROM media WHERE updated_at > ?1) AS imagenes,
             EXISTS (SELECT 1 FROM redirects WHERE updated_at > ?1) AS redirecciones`).bind(desde),
  ])

  // Después de «Volver a esta versión» (§8.3): ¿lo publicado sigue siendo
  // distinto del borrador? Solo se calcula entonces (compara toda la web).
  const vuelta = publicado
    ? (await db.prepare(`SELECT kind FROM deploy_log WHERE snapshot_id = ? ORDER BY id DESC LIMIT 1`).bind(publicado.id).first())?.kind === 'republicar'
    : false
  const noCoincide = vuelta ? !(await coincideConBorrador(db, await instantaneaActual(db))) : false

  return ok({
    ultimo_cambio: ultimoCambio,
    // «Lo publicado no coincide con el borrador»: la web enseña una versión anterior.
    no_coincide: noCoincide,
    // Segundos que faltan para poder publicar otra vez (una cada 2 minutos, §13.2).
    espera_publicar: await segundosDeEspera(db),
    publicado: publicado ? { id: publicado.id, nota: publicado.note, por: publicado.created_by, fecha: publicado.created_at } : null,
    cambios_sin_publicar: !publicado || (ultimoCambio !== null && ultimoCambio > publicado.created_at),
    cambios: {
      paginas: paginas.results,
      bloques: bloques.results,
      ajustes: ajustes.results.map((f) => f.key),
      otros: Object.entries(otros.results[0] ?? {}).filter(([, si]) => si === 1).map(([que]) => que),
    },
  })
}

const ENTIDADES = ['pagina', 'seccion', 'bloque', 'ajuste', 'color', 'idioma', 'titular', 'pagina_legal', 'cookie', 'servicio_externo', 'mensaje', 'sesion', 'publicacion', 'redireccion']
const POR_PAGINA = 50

export async function listarActividad({ db, url }) {
  const pagina = enteroDe(url, 'pagina', { defecto: 1, min: 1, max: 100000 })
  const entidad = url.searchParams.get('entidad')
  if (entidad !== null && !ENTIDADES.includes(entidad)) throw new ErrorApi(400, MENSAJES.cuerpo)
  const filtro = entidad ? 'WHERE entity = ?' : ''
  const binds = entidad ? [entidad] : []
  const { results } = await db.prepare(`SELECT * FROM audit_log ${filtro} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .bind(...binds, POR_PAGINA, (pagina - 1) * POR_PAGINA).all()
  return ok({
    actividad: results.map((f) => ({ id: f.id, at: f.at, actor: f.actor, action: f.action, entity: f.entity, entity_id: f.entity_id, detail: leerJson(f.detail) })),
    pagina,
    por_pagina: POR_PAGINA,
  })
}

export async function listarAdministradoras({ db }) {
  const { results } = await db.prepare(`SELECT email, name, active, last_seen_at, created_at FROM admins ORDER BY email`).all()
  return ok({ administradoras: results.map((f) => ({ email: f.email, name: f.name, active: bool(f.active), last_seen_at: f.last_seen_at, created_at: f.created_at })) })
}

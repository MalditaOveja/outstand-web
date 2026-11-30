// API del panel: redirecciones (especificación §3.17 y §7.3; boceto: tablero K).
//
//   GET    /api/admin/redirecciones        las automáticas y las de a mano, las direcciones a las que se puede llevar y las que ya son páginas
//   POST   /api/admin/redirecciones        { desde, hacia }: una de a mano (las de la web antigua)
//   DELETE /api/admin/redirecciones/:id    quita una de a mano
//
// Las automáticas las crea la publicación (shared/redirecciones.js) y no se
// cambian ni se quitan desde aquí: se quitan solas si su dirección vuelve a ser
// una página. No hay PUT: una redirección no se edita, se quita y se añade.
//
// Como todo el borrador, lo añadido aquí llega a la web al publicar.
import { ErrorApi, MENSAJES, ok, soloClaves, ejecutarLote, registro, nuevoId, bool } from './comun.js'
import { leerFilasBorrador } from './vista-previa.js'
import { instantaneaActual } from './publicar.js'
import { construirSitio, publicada, idiomasActivos } from '../../shared/sitio.js'
import { sitioDeInstantanea, direcciones } from '../../shared/snapshot.js'
import { validarRedireccion } from '../../shared/redirecciones.js'
import { t } from '../../shared/i18n.js'

/** Lo que ocupa una dirección (para no pisarla) y a dónde se puede llevar. */
async function direccionesDeLaWeb(db) {
  const [filas, actual] = await Promise.all([leerFilasBorrador(db), instantaneaActual(db)])
  const sitio = construirSitio(filas)
  const activos = idiomasActivos(sitio)
  const ocupadas = new Set()
  const destinos = new Map() // dirección → nombre (para la lista del panel)
  const noPublicadas = new Set()

  // Todas las direcciones del borrador (también las de páginas ocultas y de
  // idiomas en preparación) y las de lo que está ahora en la web.
  for (const d of Object.values(direcciones(sitio))) for (const r of Object.values(d.path ?? {})) if (r) ocupadas.add(r)
  if (actual) {
    for (const d of Object.values(direcciones(sitioDeInstantanea(actual.partes)))) for (const r of Object.values(d.path ?? {})) if (r) ocupadas.add(r)
  }

  for (const p of Object.values(sitio.paginas ?? {})) {
    const sale = publicada(sitio, p.id)
    for (const idioma of activos) {
      const r = p.path?.[idioma]
      if (!r) continue
      if (sale) destinos.set(r, t(p.title, idioma) || p.internal_name || r)
      else noPublicadas.add(r)
    }
  }
  for (const l of Object.values(sitio.legal ?? {})) {
    for (const idioma of activos) if (l.path?.[idioma]) destinos.set(l.path[idioma], t(l.title, idioma) || l.path[idioma])
  }
  for (const a of sitio.articulos ?? []) {
    for (const idioma of activos) if (a.path?.[idioma]) destinos.set(a.path[idioma], t(a.title, idioma) || a.path[idioma])
  }
  return { ocupadas, destinos, noPublicadas }
}

const leerExistentes = async (db) => (await db.prepare(`SELECT id, from_path, to_path, auto FROM redirects`).all())
  .results.map((r) => ({ ...r, auto: bool(r.auto) }))

export async function listar({ db }) {
  const [{ results }, actual, web] = await Promise.all([
    db.prepare(`
      SELECT r.id, r.from_path, r.to_path, r.auto, r.created_at,
             (SELECT min(s.id) FROM site_snapshots s WHERE s.created_at >= r.created_at) AS version
        FROM redirects r
       ORDER BY r.auto DESC, r.from_path`).all(),
    db.prepare(`SELECT id, created_at FROM site_snapshots WHERE is_current = 1`).first(),
    direccionesDeLaWeb(db),
  ])
  return ok({
    redirecciones: results.map((r) => ({
      id: r.id,
      desde: r.from_path,
      hacia: r.to_path,
      automatica: bool(r.auto),
      fecha: r.created_at,
      // La primera versión publicada que la lleva (null: todavía no está en la web).
      version: actual && r.version != null ? r.version : null,
    })),
    destinos: [...web.destinos].map(([direccion, nombre]) => ({ direccion, nombre })).sort((a, b) => a.direccion.localeCompare(b.direccion)),
    // Para que el panel avise antes de enviar (la API lo vuelve a comprobar).
    ocupadas: [...web.ocupadas].sort(),
    no_publicadas: [...web.noPublicadas].sort(),
  })
}

export async function crear({ db, cuerpo, admin }) {
  soloClaves(cuerpo, ['desde', 'hacia'])
  for (const campo of ['desde', 'hacia']) {
    if (typeof cuerpo[campo] !== 'string') {
      throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo, mensaje: 'Escribe la dirección, por ejemplo /servicios-antiguos.' }] })
    }
  }
  const [web, existentes] = await Promise.all([direccionesDeLaWeb(db), leerExistentes(db)])
  const v = validarRedireccion({
    desde: cuerpo.desde, hacia: cuerpo.hacia,
    ocupadas: web.ocupadas, destinos: new Set(web.destinos.keys()), noPublicadas: web.noPublicadas, existentes,
  })
  if (v.errores.length) throw new ErrorApi(400, MENSAJES.noValido, { errores: v.errores })

  const id = nuevoId()
  const sentencias = [
    db.prepare(`INSERT INTO redirects (id, from_path, to_path, status, auto) VALUES (?, ?, ?, 301, 0)`).bind(id, v.desde, v.hacia),
    ...v.repuntar.map((otra) => db.prepare(`UPDATE redirects SET to_path = ? WHERE id = ?`).bind(v.hacia, otra)),
    ...v.quitar.map((otra) => db.prepare(`DELETE FROM redirects WHERE id = ?`).bind(otra)),
    registro(db, admin.email, 'crear', 'redireccion', id, { desde: v.desde, hacia: v.hacia, acortadas: v.repuntar.length, quitadas: v.quitar.length }),
  ]
  await ejecutarLote(db, sentencias)
  const fila = await db.prepare(`SELECT id, from_path, to_path, created_at FROM redirects WHERE id = ?`).bind(id).first()
  return ok({
    redireccion: { id: fila.id, desde: fila.from_path, hacia: fila.to_path, automatica: false, fecha: fila.created_at, version: null },
    acortadas: v.repuntar.length,
    quitadas: v.quitar.length,
  }, 201)
}

export async function borrar({ db, params, admin }) {
  const fila = await db.prepare(`SELECT id, from_path, to_path, auto FROM redirects WHERE id = ?`).bind(params.id).first()
  if (!fila) throw new ErrorApi(404, 'Esa redirección ya no existe.')
  if (bool(fila.auto)) {
    throw new ErrorApi(409, 'Las redirecciones automáticas no se pueden quitar: se quitan solas si su dirección vuelve a ser una página.')
  }
  await ejecutarLote(db, [
    db.prepare(`DELETE FROM redirects WHERE id = ? AND auto = 0`).bind(fila.id),
    registro(db, admin.email, 'borrar', 'redireccion', fila.id, { desde: fila.from_path, hacia: fila.to_path }),
  ])
  return ok({ borrada: { id: fila.id, desde: fila.from_path, hacia: fila.to_path } })
}

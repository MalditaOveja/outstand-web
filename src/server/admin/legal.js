// API del panel: Legal (especificación §3.12).
//
//   GET    /api/admin/legal/titulares          titulares de la web
//   POST   /api/admin/legal/titulares          añadir titular (nombre, NIF o NIE, domicilio)
//   PUT    /api/admin/legal/titulares/:id      guardar un titular
//   DELETE /api/admin/legal/titulares/:id      quitar un titular
//   GET    /api/admin/legal/paginas            las 4 páginas legales
//   PUT    /api/admin/legal/paginas/:clave     guardar una página legal
//
// Las fechas de actualización de las páginas legales las pone sola la base de
// datos (al cambiar su texto, los titulares o la tabla de cookies).
// El registro de actividad nunca guarda el NIF ni el domicilio.
import { validarCampos } from '../../shared/validate.js'
import { CAMPOS_TITULAR, CAMPOS_PAGINA_LEGAL, CLAVES_LEGALES } from '../../shared/modelos.js'
import { IDIOMAS } from '../../shared/paths.js'
import {
  ErrorApi, MENSAJES, ok, soloClaves, exigirValido, versionDe, guardaVersion, comprobarVersion, registro,
  ejecutarLote, comprobarReferencias, nuevoId, leerJson,
} from './comun.js'

const filaATitular = (f) => ({ id: f.id, full_name: f.full_name, nif: f.nif, address: f.address, sort_order: f.sort_order, updated_at: f.updated_at })

async function leerTitular(db, id) {
  const f = await db.prepare(`SELECT * FROM legal_owners WHERE id = ?`).bind(id).first()
  if (!f) throw new ErrorApi(404, MENSAJES.noEncontrado)
  return filaATitular(f)
}

export async function listarTitulares({ db }) {
  const { results } = await db.prepare(`SELECT * FROM legal_owners ORDER BY sort_order, created_at`).all()
  return ok({ titulares: results.map(filaATitular) })
}

export async function crearTitular({ db, cuerpo, admin }) {
  const datos = exigirValido(validarCampos(CAMPOS_TITULAR, cuerpo, { obligatorios: ['full_name', 'nif', 'address'] }))
  const id = nuevoId()
  await ejecutarLote(db, [
    db.prepare(`INSERT INTO legal_owners (id, full_name, nif, address, sort_order) VALUES (?, ?, ?, ?, ?)`)
      .bind(id, datos.full_name.trim(), datos.nif, datos.address.trim(), datos.sort_order ?? 0),
    registro(db, admin.email, 'crear', 'titular', id),
  ])
  return ok({ titular: await leerTitular(db, id) }, 201)
}

export async function guardarTitular({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['updated_at', ...Object.keys(CAMPOS_TITULAR)])
  const version = versionDe(cuerpo)
  const { updated_at: _, ...cambios } = cuerpo
  const datos = exigirValido(validarCampos(CAMPOS_TITULAR, cambios))
  const fila = await db.prepare(`SELECT id, updated_at FROM legal_owners WHERE id = ?`).bind(params.id).first()
  comprobarVersion(fila, version)
  const columnas = Object.keys(datos)
  if (!columnas.length) throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: '(raíz)', mensaje: 'No hay nada que guardar.' }] })
  const valores = columnas.map((k) => (typeof datos[k] === 'string' ? datos[k].trim() : datos[k]))
  await ejecutarLote(db, [
    guardaVersion(db, 'legal_owners', params.id, version),
    db.prepare(`UPDATE legal_owners SET ${columnas.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...valores, params.id),
    registro(db, admin.email, 'editar', 'titular', params.id, { campos: columnas }),
  ])
  return ok({ titular: await leerTitular(db, params.id) })
}

export async function borrarTitular({ db, params, admin }) {
  await leerTitular(db, params.id)
  await ejecutarLote(db, [
    db.prepare(`DELETE FROM legal_owners WHERE id = ?`).bind(params.id),
    registro(db, admin.email, 'borrar', 'titular', params.id),
  ])
  return ok({ borrado: params.id })
}

// ── Páginas legales ─────────────────────────────────────────────────
const filaAPaginaLegal = (f) => ({
  key: f.key,
  title: leerJson(f.title),
  slug: leerJson(f.slug),
  body_html: leerJson(f.body_html),
  seo: leerJson(f.seo),
  content_updated_at: f.content_updated_at,
  updated_at: f.updated_at,
})

export async function listarPaginasLegales({ db }) {
  const { results } = await db.prepare(`SELECT * FROM legal_pages`).all()
  const orden = (k) => CLAVES_LEGALES.indexOf(k)
  return ok({ paginas: results.map(filaAPaginaLegal).sort((a, b) => orden(a.key) - orden(b.key)) })
}

export async function guardarPaginaLegal({ db, params, cuerpo, admin }) {
  if (!CLAVES_LEGALES.includes(params.clave)) throw new ErrorApi(404, MENSAJES.noEncontrado)
  soloClaves(cuerpo, ['updated_at', ...Object.keys(CAMPOS_PAGINA_LEGAL)])
  const version = versionDe(cuerpo)
  const { updated_at: _, ...cambios } = cuerpo
  const r = validarCampos(CAMPOS_PAGINA_LEGAL, cambios)
  const datos = exigirValido(r)
  await comprobarReferencias(db, r.referencias)
  const fila = await db.prepare(`SELECT key, updated_at FROM legal_pages WHERE key = ?`).bind(params.clave).first()
  comprobarVersion(fila, version)

  if (datos.slug) {
    if (!datos.slug.es) throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'slug.es', mensaje: 'Falta la dirección en español.' }] })
    // Dos páginas legales no pueden tener la misma dirección en el mismo idioma.
    const { results } = await db.prepare(`SELECT key, slug FROM legal_pages WHERE key <> ?`).bind(params.clave).all()
    for (const otra of results) {
      const s = leerJson(otra.slug)
      for (const idioma of IDIOMAS) {
        const a = datos.slug[idioma] || datos.slug.es
        const b = s[idioma] || s.es
        if (a && a === b) throw new ErrorApi(409, 'Ya hay otra página legal con esa dirección.')
      }
    }
  }

  const columnas = Object.keys(datos)
  if (!columnas.length) throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: '(raíz)', mensaje: 'No hay nada que guardar.' }] })
  await ejecutarLote(db, [
    guardaVersion(db, 'legal_pages', params.clave, version),
    db.prepare(`UPDATE legal_pages SET ${columnas.map((k) => `${k} = ?`).join(', ')} WHERE key = ?`).bind(...columnas.map((k) => JSON.stringify(datos[k])), params.clave),
    registro(db, admin.email, 'editar', 'pagina_legal', params.clave, { campos: columnas }),
  ])
  return ok({ pagina: filaAPaginaLegal(await db.prepare(`SELECT * FROM legal_pages WHERE key = ?`).bind(params.clave).first()) })
}

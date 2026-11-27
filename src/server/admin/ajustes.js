// API del panel: ajustes generales, colores de marca e idiomas
// (especificación §3.11, §3.14, §3.17 y §7.2).
//
//   GET /api/admin/ajustes                 todos los ajustes (site_settings)
//   PUT /api/admin/ajustes/:clave          guardar uno: { value, updated_at }
//   GET /api/admin/marca/colores           los 10 colores con nombre
//   PUT /api/admin/marca/colores/:clave    cambiar un color: { value: '#RRGGBB', updated_at }
//   GET /api/admin/idiomas                 ES, EN y CA
//   PUT /api/admin/idiomas/:codigo         encender o apagar: { enabled, updated_at }
//
// Nada de site_settings es secreto: todo puede acabar en la web publicada.
import { validarCampos } from '../../shared/validate.js'
import { AJUSTES, CLAVES_AJUSTES, RE_COLOR } from '../../shared/modelos.js'
import {
  ErrorApi, MENSAJES, ok, soloClaves, exigirValido, versionDe, guardaVersion, comprobarVersion, registro,
  ejecutarLote, comprobarReferencias, leerJson, bool, booleano,
} from './comun.js'

// ── Ajustes ─────────────────────────────────────────────────────────
export async function listarAjustes({ db }) {
  const { results } = await db.prepare(`SELECT key, value, updated_at FROM site_settings`).all()
  const filas = new Map(results.map((f) => [f.key, f]))
  const ajustes = Object.fromEntries(CLAVES_AJUSTES.map((k) => [k, {
    value: filas.has(k) ? leerJson(filas.get(k).value) : null,
    updated_at: filas.get(k)?.updated_at ?? null,
  }]))
  return ok({ ajustes })
}

export async function guardarAjuste({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['value', 'updated_at'])
  const clave = params.clave
  if (!CLAVES_AJUSTES.includes(clave)) throw new ErrorApi(404, MENSAJES.noEncontrado)
  const r = validarCampos(AJUSTES[clave], cuerpo.value, { ruta: 'value' })
  const valor = exigirValido(r)
  await comprobarReferencias(db, r.referencias)

  const fila = await db.prepare(`SELECT key, updated_at FROM site_settings WHERE key = ?`).bind(clave).first()
  let sentencias
  if (fila) {
    if (cuerpo.updated_at === null) throw new ErrorApi(409, MENSAJES.conflicto) // el panel creía que no existía
    const version = versionDe(cuerpo)
    comprobarVersion(fila, version)
    sentencias = [
      guardaVersion(db, 'site_settings', clave, version),
      db.prepare(`UPDATE site_settings SET value = ? WHERE key = ?`).bind(JSON.stringify(valor), clave),
    ]
  } else {
    // Ajuste que aún no existe: se crea (el panel envía updated_at: null).
    if (cuerpo.updated_at !== null && cuerpo.updated_at !== undefined) throw new ErrorApi(409, MENSAJES.conflicto)
    sentencias = [db.prepare(`INSERT INTO site_settings (key, value) VALUES (?, ?)`).bind(clave, JSON.stringify(valor))]
  }
  sentencias.push(registro(db, admin.email, fila ? 'editar' : 'crear', 'ajuste', clave, { campos: Object.keys(valor) }))
  try {
    await ejecutarLote(db, sentencias)
  } catch (e) {
    if (e instanceof ErrorApi && e.status === 409) throw new ErrorApi(409, MENSAJES.conflicto)
    throw e
  }
  const nueva = await db.prepare(`SELECT value, updated_at FROM site_settings WHERE key = ?`).bind(clave).first()
  return ok({ clave, value: leerJson(nueva.value), updated_at: nueva.updated_at })
}

// ── Colores de marca (§4.3) ─────────────────────────────────────────
const filaAColor = (f) => ({ key: f.key, label: f.label, value: f.value, default_value: f.default_value, dtcg_path: f.dtcg_path, sort_order: f.sort_order, updated_at: f.updated_at })

export async function listarColores({ db }) {
  const { results } = await db.prepare(`SELECT * FROM brand_tokens ORDER BY sort_order`).all()
  return ok({ colores: results.map(filaAColor) })
}

export async function guardarColor({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['value', 'updated_at'])
  const version = versionDe(cuerpo)
  if (typeof cuerpo.value !== 'string' || !RE_COLOR.test(cuerpo.value)) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'value', mensaje: 'Escribe el color en hexadecimal, como #99FF00.' }] })
  }
  const valor = cuerpo.value.toUpperCase()
  const fila = await db.prepare(`SELECT * FROM brand_tokens WHERE key = ?`).bind(params.clave).first()
  comprobarVersion(fila, version)
  await ejecutarLote(db, [
    guardaVersion(db, 'brand_tokens', params.clave, version),
    db.prepare(`UPDATE brand_tokens SET value = ? WHERE key = ?`).bind(valor, params.clave),
    registro(db, admin.email, 'editar', 'color', params.clave, { antes: fila.value, despues: valor }),
  ])
  return ok({ color: filaAColor(await db.prepare(`SELECT * FROM brand_tokens WHERE key = ?`).bind(params.clave).first()) })
}

// ── Idiomas (§3.14) ─────────────────────────────────────────────────
const filaAIdioma = (f) => ({ code: f.code, name: f.name, html_lang: f.html_lang, enabled: bool(f.enabled), is_default: bool(f.is_default), sort_order: f.sort_order, updated_at: f.updated_at })

export async function listarIdiomas({ db }) {
  const { results } = await db.prepare(`SELECT * FROM site_locales ORDER BY sort_order`).all()
  return ok({ idiomas: results.map(filaAIdioma) })
}

export async function guardarIdioma({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['enabled', 'updated_at'])
  const version = versionDe(cuerpo)
  const activar = booleano(cuerpo, 'enabled')
  const fila = await db.prepare(`SELECT * FROM site_locales WHERE code = ?`).bind(params.codigo).first()
  comprobarVersion(fila, version)
  if (fila.is_default === 1 && !activar) throw new ErrorApi(400, 'El idioma por defecto no se puede apagar.')
  await ejecutarLote(db, [
    guardaVersion(db, 'site_locales', params.codigo, version),
    db.prepare(`UPDATE site_locales SET enabled = ? WHERE code = ?`).bind(activar ? 1 : 0, params.codigo),
    registro(db, admin.email, 'editar', 'idioma', params.codigo, { enabled: activar }),
  ])
  return ok({ idioma: filaAIdioma(await db.prepare(`SELECT * FROM site_locales WHERE code = ?`).bind(params.codigo).first()) })
}

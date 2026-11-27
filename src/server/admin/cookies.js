// API del panel: cookies y servicios externos (especificación §3.13 y D8).
//
//   GET    /api/admin/cookies                        tabla de cookies, servicios y estado del banner
//   POST   /api/admin/cookies                        añadir una cookie a la tabla
//   PUT    /api/admin/cookies/:id                    guardar una cookie
//   DELETE /api/admin/cookies/:id                    quitarla
//   POST   /api/admin/servicios-externos             añadir un servicio (Tag Manager, Analytics, píxel de Meta)
//   PUT    /api/admin/servicios-externos/:id         guardar (identificador, activo…)
//   DELETE /api/admin/servicios-externos/:id         quitarlo (y sus cookies)
//
// Los servicios externos se guardan SOLO por su identificador (GTM-…, G-…, un
// número): nunca hay un campo para pegar código.
import { validarCampos } from '../../shared/validate.js'
import { CAMPOS_COOKIE, CAMPOS_SERVICIO_EXTERNO, PROVEEDORES } from '../../shared/modelos.js'
import {
  ErrorApi, MENSAJES, ok, soloClaves, exigirValido, versionDe, guardaVersion, comprobarVersion, registro,
  ejecutarLote, nuevoId, leerJson, bool,
} from './comun.js'

const filaACookie = (f) => ({
  id: f.id, name: f.name, provider: f.provider, party: f.party, category: f.category,
  purpose: leerJson(f.purpose), duration: leerJson(f.duration), script_id: f.script_id, sort_order: f.sort_order, updated_at: f.updated_at,
})
const filaAServicio = (f) => ({
  id: f.id, provider: f.provider, label: f.label, category: f.category, config: leerJson(f.config),
  enabled: bool(f.enabled), sort_order: f.sort_order, updated_at: f.updated_at,
})

export async function listar({ db }) {
  const [cookies, servicios] = await db.batch([
    db.prepare(`SELECT * FROM cookies ORDER BY sort_order, name`),
    db.prepare(`SELECT * FROM third_party_scripts ORDER BY sort_order, label`),
  ])
  const lista = servicios.results.map(filaAServicio)
  return ok({
    cookies: cookies.results.map(filaACookie),
    servicios: lista,
    // El banner se activa solo cuando hay algún servicio que necesita consentimiento (§10).
    banner_activo: lista.some((s) => s.enabled),
    proveedores: Object.entries(PROVEEDORES).map(([clave, p]) => ({ clave, nombre: p.nombre, ejemplo: p.ejemplo })),
  })
}

// ── Cookies ─────────────────────────────────────────────────────────
const COLUMNAS_COOKIE = Object.keys(CAMPOS_COOKIE)
const JSON_COOKIE = ['purpose', 'duration']
const valorCookie = (k, v) => (JSON_COOKIE.includes(k) ? JSON.stringify(v ?? {}) : v === '' && k === 'script_id' ? null : v)

async function comprobarServicio(db, scriptId) {
  if (!scriptId) return
  const s = await db.prepare(`SELECT id FROM third_party_scripts WHERE id = ?`).bind(scriptId).first()
  if (!s) throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'script_id', mensaje: 'El servicio externo no existe.' }] })
}

export async function crearCookie({ db, cuerpo, admin }) {
  const datos = exigirValido(validarCampos(CAMPOS_COOKIE, cuerpo, { obligatorios: ['name', 'provider', 'category'] }))
  await comprobarServicio(db, datos.script_id)
  const id = nuevoId()
  const columnas = Object.keys(datos)
  await ejecutarLote(db, [
    db.prepare(`INSERT INTO cookies (id, ${columnas.join(', ')}) VALUES (?, ${columnas.map(() => '?').join(', ')})`)
      .bind(id, ...columnas.map((k) => valorCookie(k, datos[k]))),
    registro(db, admin.email, 'crear', 'cookie', id, { nombre: datos.name }),
  ])
  return ok({ cookie: filaACookie(await db.prepare(`SELECT * FROM cookies WHERE id = ?`).bind(id).first()) }, 201)
}

export async function guardarCookie({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['updated_at', ...COLUMNAS_COOKIE])
  const version = versionDe(cuerpo)
  const { updated_at: _, ...cambios } = cuerpo
  const datos = exigirValido(validarCampos(CAMPOS_COOKIE, cambios))
  const fila = await db.prepare(`SELECT id, updated_at FROM cookies WHERE id = ?`).bind(params.id).first()
  comprobarVersion(fila, version)
  await comprobarServicio(db, datos.script_id)
  const columnas = Object.keys(datos)
  if (!columnas.length) throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: '(raíz)', mensaje: 'No hay nada que guardar.' }] })
  await ejecutarLote(db, [
    guardaVersion(db, 'cookies', params.id, version),
    db.prepare(`UPDATE cookies SET ${columnas.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...columnas.map((k) => valorCookie(k, datos[k])), params.id),
    registro(db, admin.email, 'editar', 'cookie', params.id, { campos: columnas }),
  ])
  return ok({ cookie: filaACookie(await db.prepare(`SELECT * FROM cookies WHERE id = ?`).bind(params.id).first()) })
}

export async function borrarCookie({ db, params, admin }) {
  const f = await db.prepare(`SELECT id, name FROM cookies WHERE id = ?`).bind(params.id).first()
  if (!f) throw new ErrorApi(404, MENSAJES.noEncontrado)
  await ejecutarLote(db, [
    db.prepare(`DELETE FROM cookies WHERE id = ?`).bind(params.id),
    registro(db, admin.email, 'borrar', 'cookie', params.id, { nombre: f.name }),
  ])
  return ok({ borrada: params.id })
}

// ── Servicios externos ──────────────────────────────────────────────
const COLUMNAS_SERVICIO = Object.keys(CAMPOS_SERVICIO_EXTERNO)

/** El identificador debe tener el formato de su proveedor (en mayúsculas para Google). */
function comprobarIdentificador(provider, config) {
  const p = PROVEEDORES[provider]
  const id = String(config?.id ?? '').trim().toUpperCase()
  if (!p || !p.patron.test(id)) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'config.id', mensaje: `Identificador no válido para ${p?.nombre ?? 'este servicio'} (por ejemplo, ${p?.ejemplo ?? '…'}).` }] })
  }
  return { id }
}

const valorServicio = (k, v) => (k === 'config' ? JSON.stringify(v) : typeof v === 'boolean' ? (v ? 1 : 0) : v)

export async function crearServicio({ db, cuerpo, admin }) {
  const datos = exigirValido(validarCampos(CAMPOS_SERVICIO_EXTERNO, cuerpo, { obligatorios: ['provider', 'label', 'category', 'config'] }))
  datos.config = comprobarIdentificador(datos.provider, datos.config)
  const id = nuevoId()
  const columnas = Object.keys(datos)
  await ejecutarLote(db, [
    db.prepare(`INSERT INTO third_party_scripts (id, ${columnas.join(', ')}) VALUES (?, ${columnas.map(() => '?').join(', ')})`)
      .bind(id, ...columnas.map((k) => valorServicio(k, datos[k]))),
    registro(db, admin.email, 'crear', 'servicio_externo', id, { proveedor: datos.provider, activo: Boolean(datos.enabled) }),
  ])
  return ok({ servicio: filaAServicio(await db.prepare(`SELECT * FROM third_party_scripts WHERE id = ?`).bind(id).first()) }, 201)
}

export async function guardarServicio({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['updated_at', ...COLUMNAS_SERVICIO])
  const version = versionDe(cuerpo)
  const { updated_at: _, ...cambios } = cuerpo
  const datos = exigirValido(validarCampos(CAMPOS_SERVICIO_EXTERNO, cambios))
  const fila = await db.prepare(`SELECT * FROM third_party_scripts WHERE id = ?`).bind(params.id).first()
  comprobarVersion(fila, version)
  if (datos.provider !== undefined || datos.config !== undefined) {
    datos.config = comprobarIdentificador(datos.provider ?? fila.provider, datos.config ?? leerJson(fila.config))
  }
  const columnas = Object.keys(datos)
  if (!columnas.length) throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: '(raíz)', mensaje: 'No hay nada que guardar.' }] })
  await ejecutarLote(db, [
    guardaVersion(db, 'third_party_scripts', params.id, version),
    db.prepare(`UPDATE third_party_scripts SET ${columnas.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...columnas.map((k) => valorServicio(k, datos[k])), params.id),
    registro(db, admin.email, 'editar', 'servicio_externo', params.id, { campos: columnas, ...(datos.enabled !== undefined ? { activo: datos.enabled } : {}) }),
  ])
  return ok({ servicio: filaAServicio(await db.prepare(`SELECT * FROM third_party_scripts WHERE id = ?`).bind(params.id).first()) })
}

export async function borrarServicio({ db, params, admin }) {
  const f = await db.prepare(`SELECT id, provider FROM third_party_scripts WHERE id = ?`).bind(params.id).first()
  if (!f) throw new ErrorApi(404, MENSAJES.noEncontrado)
  await ejecutarLote(db, [
    db.prepare(`DELETE FROM third_party_scripts WHERE id = ?`).bind(params.id),
    registro(db, admin.email, 'borrar', 'servicio_externo', params.id, { proveedor: f.provider }),
  ])
  return ok({ borrado: params.id })
}

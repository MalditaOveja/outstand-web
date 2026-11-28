// Ayudas comunes de la API del panel (/api/admin/*). Solo servidor.
//
// - SQL siempre con parámetros (§13.3, regla 6). Los nombres de tabla y columna
//   salen de listas fijas de este archivo, nunca de la petición.
// - Control de versiones para dos personas a la vez (regla 7): cada lote de
//   escritura empieza por una «guarda» que aborta TODO el lote si el
//   updated_at ya no es el que leyó el panel → 409.
// - Registro de actividad en el mismo lote que la escritura (regla 8): o se
//   guardan las dos cosas o ninguna.
// - Errores genéricos para el navegador (regla 9); el detalle, solo en los
//   registros de Cloudflare.
import { json } from '../http.js'

export class ErrorApi extends Error {
  /**
   * @param {number} status
   * @param {string} mensaje  texto para la persona que usa el panel
   * @param {object} [extra]  datos adicionales (p. ej. los errores de validación)
   */
  constructor(status, mensaje, extra = {}) {
    super(mensaje)
    this.status = status
    this.extra = extra
  }
}

export const MENSAJES = {
  conflicto: 'Otra persona ha cambiado esto mientras lo editabas. Recarga para ver los cambios.',
  noEncontrado: 'No encontrado.',
  noValido: 'Hay datos que no son válidos.',
  cuerpo: 'La petición no es válida.',
}

/** Respuesta correcta: { ok: true, ...datos }. */
export const ok = (datos = {}, status = 200) => json({ ok: true, ...datos }, status)

// ── Cuerpo de la petición ───────────────────────────────────────────
const MAX_CUERPO = 1_000_000 // 1 MB

/** Lee el cuerpo JSON (un objeto). Sin cuerpo: {}. */
export async function leerCuerpo(request) {
  const largo = Number(request.headers.get('Content-Length') ?? 0)
  if (largo > MAX_CUERPO) throw new ErrorApi(413, 'Los datos son demasiado grandes.')
  const texto = await request.text()
  if (texto.length > MAX_CUERPO) throw new ErrorApi(413, 'Los datos son demasiado grandes.')
  if (!texto.trim()) return {}
  let cuerpo
  try {
    cuerpo = JSON.parse(texto)
  } catch {
    throw new ErrorApi(400, MENSAJES.cuerpo)
  }
  if (cuerpo === null || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) throw new ErrorApi(400, MENSAJES.cuerpo)
  return cuerpo
}

/** Comprueba que el cuerpo solo trae las claves permitidas. */
export function soloClaves(cuerpo, permitidas) {
  const desconocidas = Object.keys(cuerpo).filter((k) => !permitidas.includes(k))
  if (desconocidas.length) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: desconocidas.map((campo) => ({ campo, mensaje: 'Campo desconocido.' })) })
  }
}

/** Resultado de shared/validate.js → error 400 si no es válido. */
export function exigirValido(resultado) {
  if (!resultado.ok) throw new ErrorApi(400, MENSAJES.noValido, { errores: resultado.errores })
  return resultado.valor
}

/** El updated_at que el panel leyó (obligatorio en las actualizaciones). */
export function versionDe(cuerpo) {
  const v = cuerpo.updated_at
  if (typeof v !== 'string' || v.length > 40) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'updated_at', mensaje: 'Falta la versión que se leyó (updated_at).' }] })
  }
  return v
}

// ── Tablas con control de versiones ─────────────────────────────────
const CLAVE_PRIMARIA = {
  pages: 'id',
  page_sections: 'id',
  global_blocks: 'id',
  site_settings: 'key',
  brand_tokens: 'key',
  site_locales: 'code',
  legal_owners: 'id',
  legal_pages: 'key',
  cookies: 'id',
  third_party_scripts: 'id',
  media: 'id',
}

/**
 * Sentencia «guarda»: si la fila ya no tiene el updated_at indicado, provoca
 * un error que deshace el lote entero (SQLite: abs() del entero mínimo da
 * «integer overflow»). Va SIEMPRE la primera del lote.
 */
export function guardaVersion(db, tabla, id, updatedAt) {
  const pk = CLAVE_PRIMARIA[tabla]
  if (!pk) throw new Error(`Tabla sin control de versiones: ${tabla}`)
  return db
    .prepare(`SELECT CASE WHEN EXISTS (SELECT 1 FROM ${tabla} WHERE ${pk} = ?1 AND updated_at = ?2) THEN 1 ELSE abs(-9223372036854775807 - 1) END AS guarda`)
    .bind(id, updatedAt)
}

/** Comprueba la versión antes de preparar el lote (respuesta rápida y clara). */
export function comprobarVersion(fila, updatedAt) {
  if (!fila) throw new ErrorApi(404, MENSAJES.noEncontrado)
  // Con quién y cuándo, el panel puede decir «Mireia ha cambiado esta sección» (§3.0).
  if (fila.updated_at !== updatedAt) throw new ErrorApi(409, MENSAJES.conflicto, { updated_at: fila.updated_at, updated_by: fila.updated_by ?? null })
}

// ── Registro de actividad ───────────────────────────────────────────
/**
 * Línea de audit_log (quién, qué, cuándo y un resumen). El resumen no lleva
 * datos personales (ni textos de mensajes, ni NIF…): solo qué campos cambiaron.
 */
export function registro(db, actor, accion, entidad, entidadId, detalle = {}) {
  return db
    .prepare(`INSERT INTO audit_log (actor, action, entity, entity_id, detail) VALUES (?, ?, ?, ?, ?)`)
    .bind(actor, accion, entidad, entidadId == null ? null : String(entidadId), JSON.stringify(detalle))
}

// ── Ejecución de lotes y traducción de errores de la base de datos ──
// Mensajes de los triggers del esquema (§7.5): los escribimos nosotros, así que
// se pueden enseñar tal cual.
const MENSAJES_ESQUEMA = [
  'No se puede quitar la última administradora activa.',
  'No se puede desactivar la última administradora activa.',
  'Un subservicio debe colgar de un servicio.',
  'Un trabajo debe colgar de la página de Trabajos.',
  'Esta página no puede tener página madre.',
  'La dirección está reservada.',
  'Este bloque es del sistema y no se puede borrar.',
]

function traducirError(e) {
  const m = String(e?.message ?? e)
  if (m.includes('integer overflow')) return new ErrorApi(409, MENSAJES.conflicto)
  const propio = MENSAJES_ESQUEMA.find((x) => m.includes(x))
  if (propio) return new ErrorApi(propio.startsWith('Este bloque') ? 409 : 400, propio)
  if (m.includes('UNIQUE constraint failed')) {
    if (/pages_path|pages\.path/.test(m)) return new ErrorApi(409, 'Ya hay otra página con esa dirección.')
    if (m.includes('pages_one_home')) return new ErrorApi(409, 'Ya existe la página de inicio.')
    if (m.includes('global_blocks.key')) return new ErrorApi(409, 'Ya hay un bloque con ese identificador.')
    if (m.includes('system_key')) return new ErrorApi(409, 'Esa página del sistema ya existe.')
    return new ErrorApi(409, 'Ya existe un elemento igual.')
  }
  if (m.includes('FOREIGN KEY constraint failed')) return new ErrorApi(409, 'No se puede: hay otros elementos que dependen de este (subpáginas, secciones que lo usan…).')
  if (m.includes('CHECK constraint failed') || m.includes('NOT NULL constraint failed')) return new ErrorApi(400, MENSAJES.noValido)
  return null
}

/**
 * Ejecuta un lote de D1 (atómico: o todo o nada) y traduce los errores
 * conocidos a respuestas para el panel. Los demás se relanzan → 500 genérico.
 */
export async function ejecutarLote(db, sentencias) {
  try {
    return await db.batch(sentencias)
  } catch (e) {
    const traducido = traducirError(e)
    if (traducido) {
      console.warn('[api admin] escritura rechazada por la base de datos:', String(e?.message ?? e))
      throw traducido
    }
    throw e
  }
}

// ── Referencias (imágenes y páginas que existen) ────────────────────
/**
 * Comprueba que existen las imágenes y páginas a las que apunta un contenido.
 * @param {D1Database} db
 * @param {{ medios: string[], paginas: string[], rutasMedios?: Array<{ id: string, ruta: string }> }} referencias
 *   rutasMedios: dónde está cada imagen, para dar el error 400 junto a su campo
 *   («content.imagenes[0].imagen.media»).
 */
export async function comprobarReferencias(db, { medios = [], paginas = [], rutasMedios = [] }) {
  const errores = []
  if (medios.length) {
    const { results } = await db.prepare(`SELECT value AS id FROM json_each(?) WHERE value NOT IN (SELECT id FROM media)`).bind(JSON.stringify(medios)).all()
    for (const r of results) {
      const rutas = rutasMedios.filter((x) => x.id === r.id).map((x) => x.ruta)
      const mensaje = 'Esta imagen no está en la biblioteca de Medios (puede que la hayan borrado). Elige otra.'
      if (rutas.length) for (const campo of rutas) errores.push({ campo, mensaje })
      else errores.push({ campo: 'media', mensaje: `La imagen ${r.id} no existe en la biblioteca.` })
    }
  }
  if (paginas.length) {
    const { results } = await db.prepare(`SELECT value AS id FROM json_each(?) WHERE value NOT IN (SELECT id FROM pages)`).bind(JSON.stringify(paginas)).all()
    for (const r of results) errores.push({ campo: 'page_id', mensaje: `La página ${r.id} no existe.` })
  }
  if (errores.length) throw new ErrorApi(400, MENSAJES.noValido, { errores })
}

// ── Utilidades ──────────────────────────────────────────────────────
/** Id nuevo: 32 caracteres hexadecimales (como los que crea la base de datos). */
export function nuevoId() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
}

/** Id corto para los elementos de una lista (minúsculas y números). */
export function nuevoIdElemento() {
  const b = crypto.getRandomValues(new Uint8Array(6))
  return [...b].map((x) => (x % 36).toString(36)).join('')
}

/** JSON guardado como texto → objeto (con respaldo si estuviera vacío). */
export const leerJson = (texto, respaldo = {}) => {
  if (texto == null) return respaldo
  try {
    return JSON.parse(texto)
  } catch {
    return respaldo
  }
}

/** 0/1 de SQLite → true/false. */
export const bool = (v) => v === 1 || v === true

/** Número entero de la consulta (?pagina=2…), dentro de unos límites. */
export function enteroDe(url, nombre, { defecto, min, max }) {
  const v = url.searchParams.get(nombre)
  if (v === null || v === '') return defecto
  if (!/^[0-9]{1,6}$/.test(v)) throw new ErrorApi(400, MENSAJES.cuerpo)
  const n = Number(v)
  if (n < min || n > max) throw new ErrorApi(400, MENSAJES.cuerpo)
  return n
}

/** true/false del cuerpo de una petición (acepta solo booleanos). */
export function booleano(cuerpo, clave) {
  const v = cuerpo[clave]
  if (typeof v !== 'boolean') throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: clave, mensaje: 'Debe ser sí o no (true/false).' }] })
  return v
}

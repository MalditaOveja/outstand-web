// Cliente ÚNICO de la API del panel (/api/admin/*). JavaScript puro, sin
// React: lo usan todas las pantallas y se prueba sin navegador
// (tests/panel-api.test.js).
//
// - Las escrituras (POST, PUT, DELETE) llevan siempre X-Outstand-Panel: 1 y
//   Content-Type: application/json (también DELETE; la subida de imágenes,
//   multipart/form-data con `subir`), como exige la API
//   (especificación §13.3, regla 4). La cabecera Origin la pone el propio
//   navegador (JavaScript no puede fijarla); por eso el cliente solo acepta
//   rutas del mismo sitio y usa mode: 'same-origin'.
// - Las actualizaciones se hacen con `guardar(ruta, cambios, updated_at)`: el
//   updated_at que se leyó es obligatorio (regla 7, «dos personas a la vez»).
// - Cada error se convierte en un ErrorPanel con un tipo y un mensaje claro
//   para quien usa el panel (401/403, 409, 400, 404, 500…).

export const BASE_API = '/api/admin'

/** Mensajes para la persona que usa el panel. */
export const TEXTOS = {
  sinAcceso: 'Acceso no autorizado.',
  sesion: 'Tu sesión ha caducado. Recarga la página para volver a entrar.',
  conflictoAnonimo: 'Otra persona ha cambiado esto.',
  noEncontrado: 'No se encuentra. Puede que otra persona lo haya borrado.',
  validacion: 'Hay datos que no son válidos. Revisa los campos marcados.',
  servidor: 'Se ha producido un error en el servidor. Inténtalo de nuevo en unos minutos; si se repite, avisa a Adrián.',
  red: 'No hay conexión con el servidor. Comprueba tu conexión a Internet y vuelve a intentarlo.',
  respuesta: 'El servidor ha enviado una respuesta que el panel no entiende. Recarga la página.',
}

/**
 * Error de la API ya preparado para el panel.
 * tipo: 'sin_acceso' | 'sesion' | 'conflicto' | 'sin_turno' | 'validacion' | 'no_encontrado' | 'rechazo' | 'servidor' | 'red'
 */
export class ErrorPanel extends Error {
  constructor({ tipo, status = 0, mensaje, errores = [], actual = null, detalle = null, revision = null, espera = null, turno = null }) {
    super(mensaje)
    this.name = 'ErrorPanel'
    this.tipo = tipo
    this.status = status
    this.errores = errores
    /** En un 409: { updated_at, updated_by } de la versión que hay ahora. */
    this.actual = actual
    /** El mensaje original de la API (solo para mostrar si aporta algo). */
    this.detalle = detalle
    /** Al publicar: la revisión (409, algo rojo o avisos sin confirmar) y los segundos que faltan (429). */
    this.revision = revision
    this.espera = espera
    /** En un 409 por el turno de edición: { recurso, de: { email, nombre }, desde, misma_persona }. */
    this.turno = turno
  }

  /** { 'content.titulo.es': 'Es demasiado largo…', … } */
  get porCampo() {
    return erroresPorCampo(this.errores)
  }
}

/** Lista de errores de la API ([{ campo, mensaje }]) → objeto por campo. */
export function erroresPorCampo(errores = []) {
  const r = {}
  for (const e of errores) {
    if (!e || typeof e.campo !== 'string') continue
    r[e.campo] = r[e.campo] ? `${r[e.campo]} ${e.mensaje}` : String(e.mensaje ?? '')
  }
  return r
}

/** El mensaje de la API para un 409 por versión (src/server/admin/comun.js). */
const CONFLICTO_API = /Otra persona ha cambiado esto/

/** Convierte una respuesta de error de la API en un ErrorPanel. */
export function errorDeRespuesta(status, cuerpo) {
  const mensajeApi = cuerpo && typeof cuerpo.error === 'string' ? cuerpo.error : null
  const base = {
    status, detalle: mensajeApi,
    revision: cuerpo && typeof cuerpo.revision === 'object' ? cuerpo.revision : null,
    espera: Number.isInteger(cuerpo?.espera) ? cuerpo.espera : null,
  }
  if (status === 401 || status === 403) return new ErrorPanel({ ...base, tipo: 'sin_acceso', mensaje: TEXTOS.sinAcceso })
  if (status === 409) {
    // Turno de edición: otra pestaña está editando esta página o este bloque.
    if (cuerpo?.codigo === 'sin_turno') {
      const turno = { recurso: cuerpo.recurso ?? null, de: cuerpo.de ?? null, desde: cuerpo.desde ?? null, misma_persona: cuerpo.misma_persona === true }
      return new ErrorPanel({ ...base, tipo: 'sin_turno', mensaje: mensajeApi ?? TEXTOS.conflictoAnonimo, turno })
    }
    const esVersion = (mensajeApi && CONFLICTO_API.test(mensajeApi)) || (cuerpo && 'updated_at' in cuerpo)
    if (esVersion) {
      const actual = cuerpo && 'updated_at' in cuerpo ? { updated_at: cuerpo.updated_at ?? null, updated_by: cuerpo.updated_by ?? null } : null
      return new ErrorPanel({ ...base, tipo: 'conflicto', mensaje: TEXTOS.conflictoAnonimo, actual })
    }
    // Otros 409 («Ya hay otra página con esa dirección», «tiene subpáginas»…): su texto ya es claro.
    return new ErrorPanel({ ...base, tipo: 'rechazo', mensaje: mensajeApi ?? TEXTOS.servidor })
  }
  if (status === 400 || status === 413) {
    const errores = Array.isArray(cuerpo?.errores) ? cuerpo.errores.filter((e) => e && typeof e.campo === 'string') : []
    const generico = !mensajeApi || mensajeApi === 'Hay datos que no son válidos.'
    return new ErrorPanel({ ...base, tipo: 'validacion', mensaje: generico ? TEXTOS.validacion : mensajeApi, errores })
  }
  if (status === 404) return new ErrorPanel({ ...base, tipo: 'no_encontrado', mensaje: TEXTOS.noEncontrado })
  if (status === 405 || status === 429) return new ErrorPanel({ ...base, tipo: 'rechazo', mensaje: mensajeApi ?? TEXTOS.servidor })
  return new ErrorPanel({ ...base, tipo: 'servidor', mensaje: TEXTOS.servidor })
}

/**
 * Texto de un 409 para la barra de aviso: «Mireia ha cambiado esto.» (o «… esta sección.»)
 * @param {ErrorPanel} error
 * @param {{ nombres?: Record<string, string>, yo?: string, que?: string }} o  nombres por correo, mi correo y qué ha cambiado
 */
export function textoConflicto(error, { nombres = {}, yo, que = 'esto' } = {}) {
  const quien = error?.actual?.updated_by
  if (!quien) return `Otra persona ha cambiado ${que}.`
  if (yo && quien === yo) return `Has cambiado ${que} en otra pestaña o ventana.`
  return `${nombres[quien] || quien} ha cambiado ${que}.`
}

const METODOS_ESCRITURA = ['POST', 'PUT', 'PATCH', 'DELETE']

/** Solo rutas del propio panel: «/paginas», «/mensajes?filtro=leidos»… */
function comprobarRuta(ruta) {
  if (typeof ruta !== 'string' || !ruta.startsWith('/') || ruta.startsWith('//') || ruta.includes('..') || ruta.includes('\\') || /[\s#]/.test(ruta)) {
    throw new TypeError(`Ruta de la API no válida: ${String(ruta)}`)
  }
  if (!/^\/[A-Za-z0-9_\-/?=&.%]*$/.test(ruta)) throw new TypeError(`Ruta de la API no válida: ${ruta}`)
}

/**
 * Crea el cliente.
 * @param {object} [o]
 * @param {typeof fetch} [o.fetch]
 * @param {string} [o.base]          prefijo de la API (por defecto /api/admin)
 * @param {(e: ErrorPanel) => void} [o.alSinAcceso]   se llama ante un 401/403 o sesión caducada
 * @param {(metodo: string, ruta: string) => void} [o.alEscribir]  tras cada escritura correcta
 * @param {string} [o.turno]  número de esta pestaña para el turno de edición: va en la
 *   cabecera X-Outstand-Turno de cada escritura (src/admin/turno.js)
 */
export function crearCliente({ fetch: f = (...a) => globalThis.fetch(...a), base = BASE_API, alSinAcceso, alEscribir, turno } = {}) {
  async function pedir(metodo, ruta, cuerpo, { formulario = false, keepalive = false } = {}) {
    comprobarRuta(ruta)
    const escritura = METODOS_ESCRITURA.includes(metodo)
    const opciones = {
      method: metodo,
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      mode: 'same-origin',
      cache: 'no-store',
      // Si la sesión de Cloudflare Access caduca, Access responde con una
      // redirección a su página de entrada: no se sigue, se avisa.
      redirect: 'manual',
    }
    // Al cerrar la pestaña (soltar el turno): la petición sigue aunque la página se cierre.
    if (keepalive) opciones.keepalive = true
    if (escritura) {
      opciones.headers['X-Outstand-Panel'] = '1'
      if (turno) opciones.headers['X-Outstand-Turno'] = turno
      if (formulario) {
        // Subida de imágenes: el navegador pone multipart/form-data con su «boundary».
        opciones.body = cuerpo
      } else {
        opciones.headers['Content-Type'] = 'application/json'
        opciones.body = JSON.stringify(cuerpo ?? {})
      }
    }

    let respuesta
    try {
      respuesta = await f(`${base}${ruta}`, opciones)
    } catch {
      throw new ErrorPanel({ tipo: 'red', mensaje: TEXTOS.red })
    }

    if (respuesta.type === 'opaqueredirect' || (respuesta.status >= 300 && respuesta.status < 400)) {
      const e = new ErrorPanel({ tipo: 'sesion', status: respuesta.status, mensaje: TEXTOS.sesion })
      alSinAcceso?.(e)
      throw e
    }

    let datos = null
    const texto = await respuesta.text().catch(() => '')
    if (texto) {
      try {
        datos = JSON.parse(texto)
      } catch {
        datos = null
      }
    }

    if (!respuesta.ok) {
      const e = errorDeRespuesta(respuesta.status, datos)
      if (e.tipo === 'sin_acceso') alSinAcceso?.(e)
      throw e
    }
    if (!datos || typeof datos !== 'object' || datos.ok !== true) {
      throw new ErrorPanel({ tipo: 'servidor', status: respuesta.status, mensaje: TEXTOS.respuesta })
    }
    if (escritura) alEscribir?.(metodo, ruta)
    return datos
  }

  return {
    /** Lectura. */
    get: (ruta) => pedir('GET', ruta),
    /** Crear o acciones (duplicar, copiar…). */
    post: (ruta, cuerpo) => pedir('POST', ruta, cuerpo),
    /** PUT sin control de versión (ordenar, marcar un mensaje como leído). */
    put: (ruta, cuerpo) => pedir('PUT', ruta, cuerpo),
    /** Borrar (el cuerpo es opcional: { redirigir_a }). */
    del: (ruta, cuerpo) => pedir('DELETE', ruta, cuerpo),
    /** Escritura que sigue aunque se cierre la pestaña (soltar el turno al salir). */
    alSalir: (metodo, ruta, cuerpo) => pedir(metodo, ruta, cuerpo, { keepalive: true }),
    /** Subir archivos (solo POST /media): un FormData, no JSON. */
    subir(ruta, formulario) {
      if (typeof FormData === 'undefined' || !(formulario instanceof FormData)) return Promise.reject(new TypeError('subir() necesita un FormData'))
      return pedir('POST', ruta, formulario, { formulario: true })
    },
    /**
     * Guardar una actualización con el updated_at que se leyó (regla 7).
     * `version` es obligatoria: un texto, o null si el panel cree que aún no existe (ajustes).
     */
    guardar(ruta, cambios, version) {
      if (version === undefined || (version !== null && typeof version !== 'string')) {
        return Promise.reject(new TypeError(`Falta el updated_at al guardar ${ruta}`))
      }
      return pedir('PUT', ruta, { ...cambios, updated_at: version })
    },
  }
}

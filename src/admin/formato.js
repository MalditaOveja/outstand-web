// Fechas, tamaños y nombres para las pantallas del panel. JavaScript puro.

const ZONA = 'Europe/Madrid'

/** «27/11/2026, 13:05» (hora de España). Sin fecha: «—». */
export function fechaHora(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short', timeZone: ZONA }).format(d)
}

/** «27 nov 2026». */
export function fecha(iso) {
  if (!iso) return '—'
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: ZONA }).format(d)
}

/** 41210 → «40 KB». */
export function tamano(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

/** Nombre de una persona a partir de su correo (con la lista de administradoras). */
export function nombreDe(correo, nombres = {}) {
  if (!correo) return '—'
  return nombres[correo] || correo
}

/** Acciones del registro de actividad. */
export const ACCIONES = {
  crear: 'creó', editar: 'cambió', borrar: 'borró', publicar: 'publicó', republicar: 'volvió a publicar', acceso: 'entró en el panel',
}

/** Qué se cambió, en palabras. */
export const ENTIDADES = {
  pagina: 'una página', seccion: 'una sección', bloque: 'un bloque global', ajuste: 'un ajuste', color: 'un color',
  idioma: 'un idioma', titular: 'un titular', pagina_legal: 'una página legal', cookie: 'una cookie',
  servicio_externo: 'un servicio externo', mensaje: 'un mensaje', medio: 'una imagen', sesion: '',
}

/** «Silvana cambió una sección» */
export function frase(linea, nombres = {}) {
  const quien = nombreDe(linea.actor, nombres)
  const accion = ACCIONES[linea.action] ?? linea.action
  const que = ENTIDADES[linea.entity] ?? linea.entity
  return `${quien} ${accion}${que ? ` ${que}` : ''}`
}

/** Dirección de la miniatura de una imagen de la biblioteca (la variante más cercana a `ancho`). */
export function urlMiniatura(medio, ancho = 480) {
  const variantes = Array.isArray(medio?.variants) ? [...medio.variants].filter((v) => typeof v?.key === 'string' && /^media\/[a-z0-9]+\/[a-z0-9-]+\.(webp|jpg|jpeg|png|svg)$/.test(v.key)) : []
  if (!variantes.length) return null
  variantes.sort((a, b) => a.w - b.w)
  const v = variantes.find((x) => x.w >= ancho) ?? variantes.at(-1)
  // En local y en pruebas, /media/… (functions/media). En producción, media.outstandesign.com (fase 10).
  return `/${v.key}`
}

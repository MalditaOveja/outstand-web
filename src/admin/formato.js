// Fechas, tamaños y nombres para las pantallas del panel. JavaScript puro.

const ZONA = 'Europe/Madrid'

/** «27/11/2026, 13:05» (hora de España). Sin fecha: «—». */
export function fechaHora(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short', timeZone: ZONA }).format(d)
}

const partesFecha = (d) => Object.fromEntries(new Intl.DateTimeFormat('es-ES', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: ZONA,
}).formatToParts(d).map((p) => [p.type, p.value]))

/**
 * Fecha corta para listas (hora de España): «Hoy, 18:42», «Ayer, 09:05»,
 * «28/11, 17:05» y, de otro año, «28/11/2025, 17:05».
 * Con conDe: «hoy a las 18:42», «el 28/11 a las 17:05» (para una frase).
 */
export function fechaCorta(iso, { conDe = false, ahora = new Date() } = {}) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const f = partesFecha(d)
  const hoy = partesFecha(ahora)
  const ayer = partesFecha(new Date(ahora.getTime() - 86_400_000))
  const hora = `${f.hour}:${f.minute}`
  const mismoDia = (x) => x.year === f.year && x.month === f.month && x.day === f.day
  const dia = f.year === hoy.year ? `${f.day}/${f.month}` : `${f.day}/${f.month}/${f.year}`
  if (conDe) {
    if (mismoDia(hoy)) return `hoy a las ${hora}`
    if (mismoDia(ayer)) return `ayer a las ${hora}`
    return `el ${dia} a las ${hora}`
  }
  if (mismoDia(hoy)) return `Hoy, ${hora}`
  if (mismoDia(ayer)) return `Ayer, ${hora}`
  return `${dia}, ${hora}`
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
  publicacion: 'la web', redireccion: 'una redirección',
}

/** «Silvana cambió una sección» (y «Silvana descartó los cambios de una página», «Silvana empezó a editar una página»). */
export function frase(linea, nombres = {}) {
  const quien = nombreDe(linea.actor, nombres)
  if (linea.action === 'editar' && linea.entity === 'pagina' && linea.detail?.descartar === true) return `${quien} descartó los cambios de una página`
  // Turno de edición (decisión 30): «Silvana empezó a editar una página» y
  // «Silvana pasó a editar una página que editaba Mireia» («Editar yo»).
  if (linea.entity === 'turno') {
    const cosa = String(linea.entity_id ?? '').startsWith('bloque:') ? 'un bloque global' : 'una página'
    const otra = linea.detail?.quitado_a
    return otra ? `${quien} pasó a editar ${cosa} que editaba ${nombreDe(otra, nombres)}` : `${quien} empezó a editar ${cosa}`
  }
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

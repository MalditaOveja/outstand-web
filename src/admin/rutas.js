// Pantallas del panel y sus direcciones (especificación §3). JavaScript puro:
// lo usa App.jsx para saber qué pantalla enseñar y se prueba sin navegador.
//
// Todas las direcciones cuelgan de /admin. Cloudflare sirve admin.html para
// cualquiera de ellas (public/_redirects), y el panel decide la pantalla.

export const BASE = '/admin'

/**
 * Menú lateral, en orden y por grupos. `modulo`: solo se ve con ese módulo
 * activado en Ajustes → Módulos (la Newsletter empieza oculta, §3.15).
 */
export const MENU = [
  { grupo: 'Contenido', pantallas: [
    { clave: 'inicio', titulo: 'Inicio', ruta: '' },
    { clave: 'paginas', titulo: 'Páginas', ruta: 'paginas' },
    { clave: 'bloques', titulo: 'Bloques globales', ruta: 'bloques' },
    { clave: 'menu_pie', titulo: 'Menú y pie', ruta: 'menu-y-pie' },
    { clave: 'trabajos', titulo: 'Trabajos', ruta: 'trabajos', modulo: 'trabajos' },
    { clave: 'blog', titulo: 'Blog', ruta: 'blog', modulo: 'blog' },
    { clave: 'medios', titulo: 'Medios', ruta: 'medios' },
  ] },
  { grupo: 'Diseño', pantallas: [
    { clave: 'marca', titulo: 'Marca', ruta: 'marca' },
  ] },
  { grupo: 'Legal e idiomas', pantallas: [
    { clave: 'legal', titulo: 'Legal', ruta: 'legal' },
    { clave: 'cookies', titulo: 'Cookies', ruta: 'cookies' },
    { clave: 'idiomas', titulo: 'Idiomas', ruta: 'idiomas' },
  ] },
  { grupo: 'Gestión', pantallas: [
    { clave: 'newsletter', titulo: 'Newsletter', ruta: 'newsletter', modulo: 'newsletter' },
    { clave: 'mensajes', titulo: 'Mensajes', ruta: 'mensajes' },
    { clave: 'ajustes', titulo: 'Ajustes', ruta: 'ajustes' },
    { clave: 'seguridad', titulo: 'Seguridad', ruta: 'seguridad' },
  ] },
  // Manual del panel (decisión 23; fase 3, parte 6).
  { grupo: 'Ayuda', pantallas: [
    { clave: 'manual', titulo: 'Manual', ruta: 'manual' },
  ] },
]

const TODAS = MENU.flatMap((g) => g.pantallas)
const POR_RUTA = new Map(TODAS.map((p) => [p.ruta, p]))
export const PANTALLAS = Object.fromEntries(TODAS.map((p) => [p.clave, p]))

/** Menú con solo las pantallas de los módulos activos. */
export function menuVisible(modulos = {}) {
  return MENU
    .map((g) => ({ ...g, pantallas: g.pantallas.filter((p) => !p.modulo || modulos[p.modulo] === true) }))
    .filter((g) => g.pantallas.length)
}

const RE_ID = /^[a-z0-9_]{1,64}$/
const PESTANAS_EDITOR = ['secciones', 'ajustes']
const RE_APARTADO = /^[a-z0-9-]{1,64}$/

/**
 * Qué pantalla corresponde a una dirección.
 * @param {string} pathname  p. ej. «/admin/paginas/pag_stands»
 * @param {string} [search]  p. ej. «?seccion=abc»
 * @returns {{ pantalla: string, params: Record<string, string> }}
 */
export function leerRuta(pathname, search = '') {
  const consulta = new URLSearchParams(search)
  let resto = String(pathname ?? '')
  if (resto !== BASE && !resto.startsWith(`${BASE}/`)) return { pantalla: 'no_encontrada', params: {} }
  resto = resto.slice(BASE.length).replace(/^\/+|\/+$/g, '')
  const partes = resto ? resto.split('/') : []

  if (partes.length === 0) return { pantalla: 'inicio', params: {} }
  const [primera, segunda, tercera] = partes

  if (primera === 'paginas' && segunda) {
    if (!RE_ID.test(segunda) || partes.length > 3) return { pantalla: 'no_encontrada', params: {} }
    const pestana = tercera ?? 'secciones'
    if (!PESTANAS_EDITOR.includes(pestana)) return { pantalla: 'no_encontrada', params: {} }
    const params = { id: segunda, pestana }
    const seccion = consulta.get('seccion')
    if (seccion && RE_ID.test(seccion)) params.seccion = seccion
    return { pantalla: 'editor', params }
  }
  if (primera === 'bloques' && segunda) {
    if (!RE_ID.test(segunda) || partes.length > 2) return { pantalla: 'no_encontrada', params: {} }
    return { pantalla: 'bloque', params: { id: segunda } }
  }
  if (primera === 'vista-previa') return { pantalla: 'vista_previa', params: { ruta: partes.slice(1).join('/') } }
  // Manual: /admin/manual y /admin/manual/<apartado> (?buscar=… resalta lo encontrado).
  if (primera === 'manual') {
    if (partes.length > 2 || (segunda && !RE_APARTADO.test(segunda))) return { pantalla: 'no_encontrada', params: {} }
    const params = segunda ? { apartado: segunda } : {}
    const buscar = consulta.get('buscar')
    if (buscar) params.buscar = buscar.slice(0, 80)
    return { pantalla: 'manual', params }
  }

  if (partes.length > 1) return { pantalla: 'no_encontrada', params: {} }
  const p = POR_RUTA.get(primera)
  if (!p || p.ruta === '') return { pantalla: 'no_encontrada', params: {} }
  // Ajustes con el Historial o las Redirecciones abiertos (desde la vista previa de una versión).
  if (p.clave === 'ajustes') {
    const abrir = consulta.get('abrir')
    if (abrir === 'historial' || abrir === 'redirecciones') return { pantalla: 'ajustes', params: { abrir } }
  }
  // Medios con una imagen ya abierta («Editar en Medios» desde «Cambiar imagen»).
  if (p.clave === 'medios') {
    const imagen = consulta.get('imagen')
    if (imagen && /^[a-z0-9]{1,64}$/.test(imagen)) return { pantalla: 'medios', params: { imagen } }
  }
  return { pantalla: p.clave, params: {} }
}

/**
 * Dirección de una pantalla.
 * @param {string} pantalla
 * @param {Record<string, string>} [params]
 */
export function rutaDe(pantalla, params = {}) {
  if (pantalla === 'editor') {
    const pestana = params.pestana && params.pestana !== 'secciones' ? `/${params.pestana}` : ''
    const seccion = params.seccion ? `?seccion=${encodeURIComponent(params.seccion)}` : ''
    return `${BASE}/paginas/${encodeURIComponent(params.id)}${pestana}${seccion}`
  }
  if (pantalla === 'bloque') return `${BASE}/bloques/${encodeURIComponent(params.id)}`
  if (pantalla === 'ajustes' && params.abrir) return `${BASE}/ajustes?abrir=${encodeURIComponent(params.abrir)}`
  if (pantalla === 'medios' && params.imagen) return `${BASE}/medios?imagen=${encodeURIComponent(params.imagen)}`
  if (pantalla === 'manual') {
    const q = params.buscar ? `?buscar=${encodeURIComponent(params.buscar)}` : ''
    return `${BASE}/manual${params.apartado ? `/${encodeURIComponent(params.apartado)}` : ''}${q}`
  }
  const p = PANTALLAS[pantalla]
  if (!p) throw new Error(`Pantalla desconocida: ${pantalla}`)
  return p.ruta ? `${BASE}/${p.ruta}` : BASE
}

/** Qué entrada del menú se marca como actual (el editor cuelga de Páginas, un bloque de Bloques…). */
export function pantallaDelMenu(pantalla) {
  if (pantalla === 'editor') return 'paginas'
  if (pantalla === 'bloque') return 'bloques'
  return pantalla
}

// ── Vista previa a pantalla completa (§8.2) ──────────────────────────
const IDIOMAS_VISTA = ['es', 'en', 'ca']
export const BASE_VISTA_PREVIA = `${BASE}/vista-previa`

/**
 * Qué página de la web enseña la vista previa: 'es/stands' → { idioma: 'es', ruta: '/stands' };
 * 'en' → { idioma: 'en', ruta: '/en' }; '' → inicio en español.
 * @param {string} resto  lo que va después de /admin/vista-previa/
 */
export function leerRutaVistaPrevia(resto = '') {
  const partes = String(resto ?? '').split('/').filter(Boolean).map((p) => {
    try { return decodeURIComponent(p) } catch { return p }
  })
  const idioma = IDIOMAS_VISTA.includes(partes[0]) ? partes.shift() : 'es'
  const camino = partes.join('/')
  const prefijo = idioma === 'es' ? '' : `/${idioma}`
  return { idioma, ruta: camino ? `${prefijo}/${camino}` : (prefijo || '/') }
}

/**
 * Dirección de la vista previa para una dirección de la web:
 * '/stands' → '/admin/vista-previa/es/stands'; '/en/stands' → '/admin/vista-previa/en/stands'.
 * Conserva el #ancla.
 */
export function rutaVistaPrevia(ruta = '/') {
  const [camino, ancla] = String(ruta ?? '/').split('#')
  const limpio = `/${camino.split('?')[0]}`.replace(/\/{2,}/g, '/').replace(/\/+$/, '')
  const partes = limpio.split('/').filter(Boolean)
  const idioma = IDIOMAS_VISTA.includes(partes[0]) && partes[0] !== 'es' ? partes.shift() : 'es'
  const destino = [BASE_VISTA_PREVIA, idioma, ...partes].join('/')
  return ancla ? `${destino}#${ancla}` : destino
}

// ── Vista previa de una versión publicada (Historial › Ver, §8.2) ────
// /admin/vista-previa/version/12/es/stands: la misma vista, con los datos de esa
// versión. «version» no puede ser la dirección de una página (está reservada).
const RE_VERSION = /^[1-9][0-9]{0,11}$/

/**
 * 'version/12/es/stands' → { version: 12, resto: 'es/stands' }; sin versión → { version: null, resto }.
 */
export function leerVersionVistaPrevia(resto = '') {
  const partes = String(resto ?? '').split('/').filter(Boolean)
  if (partes[0] !== 'version' || !RE_VERSION.test(partes[1] ?? '')) return { version: null, resto: partes.join('/') }
  return { version: Number(partes[1]), resto: partes.slice(2).join('/') }
}

/** Dirección de la vista previa de una versión: (12, '/stands') → '/admin/vista-previa/version/12/es/stands'. */
export function rutaVistaPreviaVersion(version, ruta = '/') {
  return rutaVistaPrevia(ruta).replace(`${BASE_VISTA_PREVIA}/`, `${BASE_VISTA_PREVIA}/version/${version}/`)
}

// Textos por idioma (especificación §5.1, §9 y decisión D7). JavaScript puro:
// lo usan la web, la vista previa, el panel y el build.
//
// Todos los textos se guardan así: { es: '…', en: '…', ca: '…' }.
// Si en un idioma falta un texto (o está vacío), se muestra el español.

export const IDIOMAS = ['es', 'en', 'ca']
export const IDIOMA_POR_DEFECTO = 'es'

/** Idioma de cada código para <html lang> y para Intl. */
export const LOCALES = Object.freeze({ es: 'es-ES', en: 'en', ca: 'ca-ES' })

const tiene = (v) => typeof v === 'string' && v.trim() !== ''

/** ¿Es un objeto de texto por idioma? ({ es }, { es, en }…, con valores de texto) */
export function esTextoPorIdioma(valor) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return false
  const claves = Object.keys(valor)
  return claves.length > 0 && claves.every((k) => IDIOMAS.includes(k) && typeof valor[k] === 'string')
}

/**
 * El texto en un idioma, con el español de respaldo.
 * t({ es: 'Hola', en: 'Hello' }, 'en') → 'Hello'; t({ es: 'Hola' }, 'ca') → 'Hola'.
 * Un texto sin idioma (una cadena) se devuelve tal cual. Sin texto → ''.
 */
export function t(valor, idioma = IDIOMA_POR_DEFECTO) {
  if (typeof valor === 'string') return valor
  if (!valor || typeof valor !== 'object') return ''
  if (tiene(valor[idioma])) return valor[idioma]
  if (tiene(valor[IDIOMA_POR_DEFECTO])) return valor[IDIOMA_POR_DEFECTO]
  return ''
}

/** ¿Este texto usa el español de respaldo en ese idioma? (hay español y falta la traducción) */
export function faltaTraduccion(valor, idioma) {
  if (idioma === IDIOMA_POR_DEFECTO || !esTextoPorIdioma(valor)) return false
  return tiene(valor[IDIOMA_POR_DEFECTO]) && !tiene(valor[idioma])
}

/**
 * Todos los textos sin traducir de un objeto (una sección, una página…), con
 * su ruta: [ 'content.titulo', 'content.tarjetas[0].texto', … ].
 */
export function textosSinTraducir(objeto, idioma, ruta = '') {
  const r = []
  if (esTextoPorIdioma(objeto)) {
    if (faltaTraduccion(objeto, idioma)) r.push(ruta)
    return r
  }
  if (Array.isArray(objeto)) {
    objeto.forEach((v, i) => r.push(...textosSinTraducir(v, idioma, `${ruta}[${i}]`)))
  } else if (objeto && typeof objeto === 'object') {
    for (const [k, v] of Object.entries(objeto)) r.push(...textosSinTraducir(v, idioma, ruta ? `${ruta}.${k}` : k))
  }
  return r
}

/** ¿Es un texto de relleno? (contiene «[PENDIENTE» o «lorem ipsum») */
export function esRelleno(texto) {
  return /\[PENDIENTE|lorem ipsum/i.test(String(texto ?? ''))
}

/**
 * Fecha con el formato del idioma y siempre en hora de España, para que el
 * build y el navegador escriban lo mismo (y hydrateRoot no falle).
 * formatearFecha('2026-11-27', 'es') → '27 de noviembre de 2026'.
 */
export function formatearFecha(fecha, idioma = IDIOMA_POR_DEFECTO, opciones = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!fecha) return ''
  const solo = /^\d{4}-\d{2}-\d{2}$/.test(fecha)
  const d = new Date(solo ? `${fecha}T12:00:00Z` : fecha)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat(LOCALES[idioma] ?? LOCALES.es, { timeZone: 'Europe/Madrid', ...opciones }).format(d)
}

/** Número con el formato del idioma: 1500 → «1500» (es) · «1,500» (en). */
export function formatearNumero(n, idioma = IDIOMA_POR_DEFECTO) {
  return new Intl.NumberFormat(LOCALES[idioma] ?? LOCALES.es).format(n)
}

/**
 * Textos fijos de la web que no están (todavía) en Ajustes → Textos de la
 * interfaz. Si Ajustes tiene el texto, gana el de Ajustes (ver `textoInterfaz`).
 */
export const TEXTOS_FIJOS = Object.freeze({
  saltar: { es: 'Saltar al contenido', en: 'Skip to content', ca: 'Salta al contingut' },
  menu: { es: 'Menú', en: 'Menu', ca: 'Menú' },
  cerrar: { es: 'Cerrar', en: 'Close', ca: 'Tanca' },
  principal: { es: 'Principal', en: 'Main', ca: 'Principal' },
  pie: { es: 'Pie de página', en: 'Footer', ca: 'Peu de pàgina' },
  idioma: { es: 'Idioma', en: 'Language', ca: 'Idioma' },
  inicio: { es: 'Inicio', en: 'Home', ca: 'Inici' },
  redes: { es: 'Redes sociales', en: 'Social media', ca: 'Xarxes socials' },
  enlaces: { es: 'Enlaces', en: 'Links', ca: 'Enllaços' },
  nombre: { es: 'Nombre', en: 'Name', ca: 'Nom' },
  correo: { es: 'Correo electrónico', en: 'Email', ca: 'Correu electrònic' },
  telefono: { es: 'Teléfono', en: 'Phone', ca: 'Telèfon' },
  servicio: { es: '¿Qué necesitas?', en: 'What do you need?', ca: 'Què necessites?' },
  elige: { es: 'Elige una opción', en: 'Choose an option', ca: 'Tria una opció' },
  otro: { es: 'Otro', en: 'Other', ca: 'Altres' },
  mensaje: { es: 'Mensaje', en: 'Message', ca: 'Missatge' },
  opcional: { es: '(opcional)', en: '(optional)', ca: '(opcional)' },
  enviar: { es: 'Enviar', en: 'Send', ca: 'Envia' },
  suscribirme: { es: 'Suscribirme', en: 'Subscribe', ca: 'Subscriu-m’hi' },
  todos: { es: 'Todos', en: 'All', ca: 'Tots' },
  filtrar: { es: 'Filtrar por servicio', en: 'Filter by service', ca: 'Filtra per servei' },
  cliente: { es: 'Cliente', en: 'Client', ca: 'Client' },
  anio: { es: 'Año', en: 'Year', ca: 'Any' },
  servicios: { es: 'Servicios', en: 'Services', ca: 'Serveis' },
  actualizado: { es: 'Última actualización', en: 'Last updated', ca: 'Darrera actualització' },
  sin_articulos: { es: 'Todavía no hay artículos.', en: 'There are no articles yet.', ca: 'Encara no hi ha articles.' },
  sin_trabajos: { es: 'Todavía no hay trabajos.', en: 'There are no projects yet.', ca: 'Encara no hi ha treballs.' },
  no_encontrada_titulo: { es: 'Página no encontrada', en: 'Page not found', ca: 'Pàgina no trobada' },
  no_encontrada_texto: {
    es: 'La página que buscas no existe o ha cambiado de dirección.',
    en: 'The page you are looking for does not exist or has moved.',
    ca: 'La pàgina que cerques no existeix o ha canviat d’adreça.',
  },
  volver_inicio: { es: 'Volver al inicio', en: 'Back to home', ca: 'Torna a l’inici' },
  ver_todos: { es: 'Ver todos', en: 'See all', ca: 'Veure’ls tots' },
  leer_mas: { es: 'Leer más', en: 'Read more', ca: 'Llegeix-ne més' },
})

/**
 * Un texto de la interfaz: primero el de Ajustes → Textos de la interfaz
 * (site_settings.interfaz), después el fijo de TEXTOS_FIJOS.
 */
export function textoInterfaz(clave, idioma, interfaz = {}) {
  return t(interfaz?.[clave], idioma) || t(TEXTOS_FIJOS[clave], idioma) || ''
}

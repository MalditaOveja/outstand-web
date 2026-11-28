// HTML del editor de texto con botones (fase 3, parte 4): lo que entra en la
// caja editable, lo que sale de ella (siempre por el saneador, igual que en la
// API) y lo que se pega desde Word o desde otra web.
//
// - El HTML que se guarda es exactamente el de §5.1: «rico» = p strong em a br;
//   «rico_largo» = p h2 h3 strong em ul ol li a img br blockquote.
// - Los marcadores de Legal ({{titulares}}, {{correo}}, {{tabla_cookies}} y
//   {{fecha_actualizacion}}) se guardan como ese texto; en la caja se ven como
//   «fichas» (un <span contenteditable="false">) que no se pueden romper.
// - Los enlaces a páginas de la web se guardan por id: href="pagina:<id>".
import { sanearHtml, hrefSeguro, enlacePagina } from '../../shared/sanitize.js'
import { correoValido, RE_ANCLA } from '../../shared/validate.js'
import { ordenarRaiz, ZWSP } from './dom.js'

export const MARCADORES = [
  { clave: 'titulares', etiqueta: 'Titulares', ayuda: 'Nombre, NIF y domicilio de las titulares (de «Titulares», arriba)' },
  { clave: 'correo', etiqueta: 'Correo de privacidad', ayuda: 'El correo de «Privacidad y conservación»' },
  { clave: 'tabla_cookies', etiqueta: 'Tabla de cookies', ayuda: 'La tabla de la pantalla Cookies' },
  { clave: 'fecha_actualizacion', etiqueta: 'Fecha de actualización', ayuda: 'Se pone sola al cambiar el texto, los titulares o las cookies' },
]
const CLAVES = MARCADORES.map((m) => m.clave)
const RE_MARCADOR = new RegExp(`\\{\\{(${CLAVES.join('|')})\\}\\}`, 'g')
export const etiquetaMarcador = (clave) => MARCADORES.find((m) => m.clave === clave)?.etiqueta ?? clave

const escapar = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** La ficha de un marcador dentro de la caja. */
export function htmlFicha(clave) {
  return `<span class="op-ficha" contenteditable="false" data-marcador="${clave}">${escapar(etiquetaMarcador(clave))}</span>`
}

/** Cambia los {{marcadores}} del texto (no los de dentro de las etiquetas) por fichas. */
function conFichas(html) {
  return String(html).split(/(<[^>]*>)/).map((parte, i) => (i % 2 ? parte : parte.replace(RE_MARCADOR, (_, c) => htmlFicha(c)))).join('')
}

/** HTML guardado → lo que se pone en la caja. Vacío: un párrafo vacío para poder escribir. */
export function aEditor(html, { marcadores = false } = {}) {
  const h = String(html ?? '')
  if (!h.trim()) return '<p><br></p>'
  return marcadores ? conFichas(h) : h
}

/**
 * La caja → el HTML que se guarda: las fichas vuelven a ser {{marcadores}}, lo
 * suelto va en párrafos, se quita el <br> que el navegador deja al final de los
 * bloques y todo pasa por el saneador con el perfil del campo.
 */
export function desdeEditor(raiz, { perfil = 'rico', marcadores = false } = {}) {
  const copia = raiz.cloneNode(true)
  const doc = raiz.ownerDocument
  for (const f of [...copia.querySelectorAll('[data-marcador]')]) {
    const clave = f.getAttribute('data-marcador')
    f.replaceWith(doc.createTextNode(marcadores && CLAVES.includes(clave) ? `{{${clave}}}` : ''))
  }
  ordenarRaiz(copia)
  for (const b of copia.querySelectorAll('p, h2, h3, li, blockquote')) {
    let ultimo = b.lastChild
    while (ultimo && ultimo.nodeType === 3 && !ultimo.nodeValue.replace(new RegExp(ZWSP, 'g'), '')) ultimo = ultimo.previousSibling
    if (ultimo?.nodeName === 'BR') ultimo.remove()
  }
  // Los espacios duros que pone el navegador al escribir dos espacios seguidos o
  // al final de una línea (&nbsp;) se guardan como espacios normales, y nunca dos seguidos.
  const html = copia.innerHTML.replace(new RegExp(ZWSP, 'g'), '').replace(/&nbsp;|\u00A0/g, ' ').replace(/ {2,}/g, ' ')
  return sanearHtml(html, { perfil })
}

/**
 * Lo pegado (de Word, de Google Docs, de otra web o texto sin formato) → HTML
 * limpio para insertar en la caja. Se quedan las negritas, cursivas, títulos,
 * listas, citas y enlaces que permita el campo; se va todo lo demás (estilos,
 * fuentes, colores, scripts). Las imágenes de otras webs se quitan (hay que
 * subirlas con el botón Imagen): `imagenesQuitadas` dice cuántas.
 */
export function limpiarPegado({ html, texto }, { perfil = 'rico', marcadores = false, documento } = {}) {
  let limpio
  let imagenesQuitadas = 0
  if (html && html.trim()) {
    let h = estilosAEtiquetas(html, documento)
    // Fichas copiadas del propio editor.
    h = h.replace(/<span[^>]*data-marcador="([a-z_]+)"[^>]*>[\s\S]*?<\/span>/g, (_, c) => (CLAVES.includes(c) ? `{{${c}}}` : ''))
    const antes = (h.match(/<img\b/gi) ?? []).length
    // Sin los saltos de línea del código entre bloques (no se ven y dejarían texto suelto).
    limpio = sanearHtml(h, { perfil }).replace(/\s*(<\/?(?:p|h2|h3|ul|ol|li|blockquote)>)\s*/g, '$1').trim()
    if (perfil === 'rico_largo') imagenesQuitadas = Math.max(0, antes - (limpio.match(/<img\b/g) ?? []).length)
    else imagenesQuitadas = antes
  } else {
    const t = String(texto ?? '').replace(/\r\n?/g, '\n')
    const parrafos = t.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    limpio = parrafos.length > 1 || /\n/.test(t)
      ? parrafos.map((p) => `<p>${escapar(p).replace(/\n/g, '<br>')}</p>`).join('')
      : escapar(t)
  }
  return { html: marcadores ? conFichas(limpio) : limpio, imagenesQuitadas }
}

/**
 * Google Docs y algunas webs marcan la negrita y la cursiva con estilos
 * (<span style="font-weight:700">) en lugar de etiquetas; aquí se pasan a
 * <strong> y <em> antes de sanear (el saneador quita todos los estilos). Google
 * Docs, además, envuelve todo en un <b style="font-weight:normal">: ese no es
 * negrita. Se hace sobre un documento aparte (DOMParser), que no carga imágenes
 * ni ejecuta nada.
 */
function estilosAEtiquetas(html, documento) {
  const Parser = documento?.defaultView?.DOMParser ?? (typeof DOMParser !== 'undefined' ? DOMParser : null)
  if (!Parser) return html
  const doc = new Parser().parseFromString(html, 'text/html')
  for (const el of [...doc.body.querySelectorAll('[style]')]) {
    const estilo = el.getAttribute('style') ?? ''
    const negrita = /font-weight\s*:\s*(bold|bolder|[6-9]00)\b/i.test(estilo)
    const normal = /font-weight\s*:\s*(normal|lighter|[1-4]00)\b/i.test(estilo)
    const cursiva = /font-style\s*:\s*italic/i.test(estilo)
    if (['B', 'STRONG'].includes(el.nodeName) && normal) {
      const span = doc.createElement('span')
      while (el.firstChild) span.appendChild(el.firstChild)
      el.replaceWith(span)
      continue
    }
    if (negrita && !['B', 'STRONG', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(el.nodeName)) envolverHijos(doc, el, 'strong')
    if (cursiva && !['I', 'EM'].includes(el.nodeName)) envolverHijos(doc, el, 'em')
  }
  // Títulos que el campo no tiene (h1, h4…) pasan a los que sí.
  let salida = doc.body.innerHTML
  salida = salida.replace(/<(\/?)h1\b/gi, '<$1h2').replace(/<(\/?)h[4-6]\b/gi, '<$1h3')
  return salida
}

function envolverHijos(doc, el, etiqueta) {
  const nuevo = doc.createElement(etiqueta)
  while (el.firstChild) nuevo.appendChild(el.firstChild)
  el.appendChild(nuevo)
}

// ── Enlaces ─────────────────────────────────────────────────────────
const RE_TELEFONO = /^\+?[0-9 ().-]{6,30}$/

export const TIPOS_ENLACE_TEXTO = [
  ['pagina', 'Página de la web'],
  ['url', 'Dirección web (https://)'],
  ['correo', 'Correo'],
  ['telefono', 'Teléfono'],
]

/**
 * Datos de la ventana del enlace → dirección (con las mismas reglas que el
 * saneador) o el error que hay que enseñar junto al campo.
 * @returns {{ href: string } | { error: string, campo: string }}
 */
export function hrefDe({ tipo, page_id: pagina, ancla, url }) {
  switch (tipo) {
    case 'pagina': {
      if (!pagina) return { error: 'Elige una página.', campo: 'page_id' }
      const a = String(ancla ?? '').trim().replace(/^#/, '').toLowerCase()
      if (a && (a.length > 40 || !RE_ANCLA.test(a))) return { error: 'El ancla solo admite minúsculas, números y guiones.', campo: 'ancla' }
      return { href: `pagina:${pagina}${a ? `#${a}` : ''}` }
    }
    case 'url': {
      const v = String(url ?? '').trim()
      if (!v) return { error: 'Escribe la dirección.', campo: 'url' }
      if (!/^https:\/\//i.test(v)) {
        return { error: /^http:\/\//i.test(v) ? 'Tiene que ser segura: empieza por https://, no por http://.' : 'Escribe la dirección completa, empezando por https://. Para una página de esta web, elige «Página de la web».', campo: 'url' }
      }
      const h = hrefSeguro(v)
      return h ? { href: h } : { error: 'Esta dirección no es válida (sin espacios ni comillas).', campo: 'url' }
    }
    case 'correo': {
      const v = String(url ?? '').trim().replace(/^mailto:/i, '')
      if (!correoValido(v)) return { error: 'El correo no es válido.', campo: 'url' }
      const h = hrefSeguro(`mailto:${v}`)
      return h ? { href: h } : { error: 'El correo no es válido.', campo: 'url' }
    }
    case 'telefono': {
      const v = String(url ?? '').trim().replace(/^tel:/i, '')
      if (!RE_TELEFONO.test(v)) return { error: 'El teléfono no es válido (solo números, espacios y +).', campo: 'url' }
      const h = hrefSeguro(`tel:${v.replace(/\s/g, '')}`)
      return h ? { href: h } : { error: 'El teléfono no es válido.', campo: 'url' }
    }
    default:
      return { error: 'Elige a dónde lleva el enlace.', campo: 'tipo' }
  }
}

/** Dirección de un enlace que ya existe → datos de la ventana. */
export function datosDeHref(href) {
  const h = String(href ?? '')
  const p = enlacePagina(h)
  if (p) return { tipo: 'pagina', page_id: p.id, ancla: p.ancla ?? '', url: '' }
  if (/^mailto:/i.test(h)) return { tipo: 'correo', url: h.slice(7), page_id: '', ancla: '' }
  if (/^tel:/i.test(h)) return { tipo: 'telefono', url: h.slice(4), page_id: '', ancla: '' }
  return { tipo: 'url', url: h, page_id: '', ancla: '' }
}

/** «Stands (/stands)», «hola@outstandesign.com»… para decir a dónde lleva un enlace. */
export function describirHref(href, paginas = []) {
  const d = datosDeHref(href)
  if (d.tipo === 'pagina') {
    const p = paginas.find((x) => x.id === d.page_id)
    return p ? `${p.internal_name}${p.path?.es ? ` (${p.path.es}${d.ancla ? `#${d.ancla}` : ''})` : ''}` : 'una página que ya no existe'
  }
  return d.url
}

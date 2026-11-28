// Saneador de HTML (anexo 02, C.3). JavaScript puro, sin dependencias ni DOM:
// el MISMO código se usa en el navegador (editor del panel), en la API (antes de
// guardar) y en el build (antes de insertar el HTML en la web).
//
// Qué deja pasar:
// - Perfil «rico» (§5.1):       p strong em a br
// - Perfil «rico_largo» (C.3):  p h2 h3 strong em ul ol li a img br blockquote
// - Alias: b → strong, i → em, div → p. Cualquier otra etiqueta se quita, pero
//   su texto se conserva (salvo script, style, iframe, svg…, que se quitan enteras).
// - Atributos: en «a», solo href; en «img», solo src y alt. Nada más (ni style,
//   ni class, ni on*…).
// - Enlaces: solo https://, mailto:, tel: y rutas que empiezan por UNA sola «/».
//   Los externos reciben rel="noopener noreferrer" y target="_blank".
//   Además, los enlaces a una página de la web se guardan por su id, como el
//   resto de enlaces internos (§5.1): href="pagina:<id>" o "pagina:<id>#ancla".
//   Al dibujar la web, resolverEnlace los convierte en su dirección real (o
//   quita el enlace, y deja el texto, si la página está borrada u oculta).
// - Imágenes: solo rutas propias («/…») o el dominio de imágenes de la web.
//   Reciben loading="lazy" y siempre un alt. Las de la biblioteca se guardan
//   como /media/<id>/<ancho>.webp; al dibujar la web, resolverImagen les pone
//   srcset, sizes, width y height (no se guardan: los calcula la web).
//
// El resultado está en una forma «canónica»: sanear dos veces da lo mismo que
// sanear una (lo comprueban las pruebas).

/** Dominios desde los que se aceptan imágenes dentro del texto (CSP img-src, §13.7). */
export const ORIGENES_IMAGEN = ['https://media.outstandesign.com']

/** Dominios de la propia web: sus enlaces https:// no se abren en otra pestaña. */
export const DOMINIOS_PROPIOS = ['outstandesign.com', 'www.outstandesign.com']

export const PERFILES = {
  rico: ['p', 'strong', 'em', 'a', 'br'],
  rico_largo: ['p', 'h2', 'h3', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'img', 'br', 'blockquote'],
}

const ALIAS = { b: 'strong', i: 'em', div: 'p' }

// Elementos sin cierre en HTML.
const VACIOS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])

// Elementos cuyo contenido es texto «crudo» hasta su etiqueta de cierre.
const TEXTO_CRUDO = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript', 'plaintext'])

// Elementos que se quitan CON todo su contenido.
const SIN_CONTENIDO = new Set([
  ...TEXTO_CRUDO, 'template', 'object', 'svg', 'math', 'select', 'head', 'applet', 'canvas', 'audio', 'video', 'frameset',
])

// Bloques que cierran un párrafo o título abierto (como hace el navegador).
const BLOQUES = new Set(['p', 'h2', 'h3', 'ul', 'ol', 'blockquote'])
const CERRABLES_POR_BLOQUE = new Set(['p', 'h2', 'h3'])

// ── Entidades HTML ──────────────────────────────────────────────────
const ENTIDADES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', colon: ':', tab: '\t', newline: '\n',
  sol: '/', lpar: '(', rpar: ')', semi: ';', comma: ',', period: '.', excl: '!', num: '#', percnt: '%', equals: '=',
  iexcl: '¡', iquest: '¿', laquo: '«', raquo: '»', ordf: 'ª', ordm: 'º', middot: '·', hellip: '…', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', sbquo: '‚', bdquo: '„', euro: '€', copy: '©', reg: '®', trade: '™',
  deg: '°', times: '×', divide: '÷', plusmn: '±', sup2: '²', sup3: '³', frac12: '½', bull: '•', para: '¶', sect: '§',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú',
  agrave: 'à', egrave: 'è', igrave: 'ì', ograve: 'ò', ugrave: 'ù', Agrave: 'À', Egrave: 'È', Igrave: 'Ì', Ograve: 'Ò', Ugrave: 'Ù',
  auml: 'ä', euml: 'ë', iuml: 'ï', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Euml: 'Ë', Iuml: 'Ï', Ouml: 'Ö', Uuml: 'Ü',
  acirc: 'â', ecirc: 'ê', icirc: 'î', ocirc: 'ô', ucirc: 'û', ntilde: 'ñ', Ntilde: 'Ñ', ccedil: 'ç', Ccedil: 'Ç',
}

/** Convierte las entidades conocidas en caracteres. Las desconocidas se quedan como texto. */
function decodificar(texto) {
  return texto.replace(/&(#[xX][0-9a-fA-F]{1,8}|#[0-9]{1,10});?|&([A-Za-z][A-Za-z0-9]{1,31});/g, (todo, numerica, nombre) => {
    if (numerica) {
      const n = numerica[1] === 'x' || numerica[1] === 'X' ? parseInt(numerica.slice(2), 16) : parseInt(numerica.slice(1), 10)
      if (!Number.isFinite(n) || n === 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return '�'
      return String.fromCodePoint(n)
    }
    const valor = ENTIDADES[nombre] ?? ENTIDADES[nombre.toLowerCase()]
    return valor ?? todo
  })
}

const escaparTexto = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escaparAtributo = (t) => escaparTexto(t).replace(/"/g, '&quot;')

// Caracteres de control (menos salto de línea y tabulador) y el carácter nulo.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g

// ── Comprobación de direcciones ─────────────────────────────────────
function limpiarUrl(valor) {
  // Como hace el navegador: se ignoran tabuladores y saltos de línea dentro de la URL
  // y los espacios y caracteres de control del principio y del final.
  const u = String(valor ?? '').replace(/[\t\n\r]/g, '').replace(/^[\u0000- ]+|[\u0000- ]+$/g, '')
  if (!u || u.length > 2000) return null
  // Ni caracteres de control, ni espacios, ni barra invertida («/\otra-web.com» es externa).
  if (/[\u0000- \u007F\\]/.test(u)) return null
  return u
}

/** ¿Es una ruta propia? Empieza por UNA sola «/» («//otra-web.com» es externa). */
const esRutaPropia = (u) => u.startsWith('/') && !u.startsWith('//')

/**
 * Dirección de un enlace, o null si no se permite.
 * Solo https://, mailto:, tel: y rutas propias.
 */
export function hrefSeguro(valor) {
  let v = String(valor ?? '')
  if (/^[\s]*tel:/i.test(v)) v = v.replace(/ /g, '') // «tel:+34 600 000 000»
  const u = limpiarUrl(v)
  if (!u) return null
  const l = u.toLowerCase()
  if (l.startsWith('https://')) return /^https:\/\/[^/?#]+/i.test(u) ? u : null
  if (l.startsWith('mailto:')) return u.length > 7 ? u : null
  if (l.startsWith('tel:')) return /^tel:\+?[0-9().-]{3,30}$/i.test(u) ? u : null
  if (esRutaPropia(u)) return u
  return null
}

/** Enlace a una página de la web por su id: «pagina:<id>» o «pagina:<id>#ancla». */
export const RE_ENLACE_PAGINA = /^pagina:([a-z0-9_]{1,64})(?:#([a-z0-9]+(?:-[a-z0-9]+)*))?$/

/** Partes de un enlace «pagina:…» ({ id, ancla }) o null. */
export function enlacePagina(href) {
  const m = RE_ENLACE_PAGINA.exec(String(href ?? ''))
  return m ? { id: m[1], ancla: m[2] ?? null } : null
}

/** Dirección de un enlace dentro de un texto con formato: la de hrefSeguro o un «pagina:<id>». */
export function hrefRico(valor) {
  const u = String(valor ?? '').trim()
  if (/^pagina:/i.test(u)) return enlacePagina(u.toLowerCase()) ? u.toLowerCase() : null
  return hrefSeguro(valor)
}

/** Id de la imagen de la biblioteca de una dirección (/media/<id>/960.webp o la del dominio de imágenes), o null. */
export function idImagenDe(src) {
  const m = /(?:^|\/)media\/([a-z0-9]{1,64})\/[a-z0-9-]{1,40}\.(?:webp|jpg|jpeg|png|svg)$/.exec(String(src ?? ''))
  return m ? m[1] : null
}

/** Ids de las imágenes de la biblioteca que hay en un HTML ya saneado. */
export function imagenesEnHtml(html) {
  const ids = []
  for (const m of String(html ?? '').matchAll(/<img src="([^"]*)"/g)) {
    const id = idImagenDe(m[1])
    if (id && !ids.includes(id)) ids.push(id)
  }
  return ids
}

/** Ids de las páginas enlazadas («pagina:<id>») en un HTML ya saneado. */
export function paginasEnHtml(html) {
  const ids = []
  for (const m of String(html ?? '').matchAll(/<a href="pagina:([a-z0-9_]{1,64})/g)) if (!ids.includes(m[1])) ids.push(m[1])
  return ids
}

/** Dirección de una imagen, o null si no se permite: rutas propias o el dominio de imágenes. */
export function srcSeguro(valor, origenes = ORIGENES_IMAGEN) {
  const u = limpiarUrl(valor)
  if (!u) return null
  if (esRutaPropia(u)) return u
  for (const origen of origenes) if (u.startsWith(`${origen}/`) && u.length > origen.length + 1) return u
  return null
}

/** ¿Es un enlace a otra web? (https:// de un dominio que no es el propio). */
export function esExterno(href, dominios = DOMINIOS_PROPIOS) {
  if (!/^https:\/\//i.test(href)) return false
  const host = href.slice(8).split(/[/?#]/)[0].split('@').pop().split(':')[0].toLowerCase()
  return !dominios.includes(host)
}

// ── Lectura del HTML (tokenizador sencillo y tolerante) ─────────────
function* leerHtml(html) {
  const n = html.length
  let i = 0
  let texto = ''
  const soltarTexto = function* () {
    if (texto) { yield { tipo: 'texto', valor: texto }; texto = '' }
  }

  while (i < n) {
    const c = html[i]
    if (c !== '<') { texto += c; i++; continue }

    const sig = html[i + 1]
    // Comentario
    if (html.startsWith('<!--', i)) {
      yield* soltarTexto()
      const fin = html.indexOf('-->', i + 4)
      i = fin === -1 ? n : fin + 3
      continue
    }
    // <![CDATA[…]]> (lo deja a veces el pegado): se quita entero
    if (html.startsWith('<![CDATA[', i)) {
      yield* soltarTexto()
      const fin = html.indexOf(']]>', i + 9)
      i = fin === -1 ? n : fin + 3
      continue
    }
    // <!DOCTYPE…>, <?xml…?>: se ignoran
    if (sig === '!' || sig === '?') {
      yield* soltarTexto()
      const fin = html.indexOf('>', i + 2)
      i = fin === -1 ? n : fin + 1
      continue
    }
    // Etiqueta de cierre
    if (sig === '/') {
      yield* soltarTexto()
      const m = /^<\/([A-Za-z][^\s/>]*)/.exec(html.slice(i, i + 64))
      const fin = html.indexOf('>', i + 2)
      if (!m) { i = fin === -1 ? n : fin + 1; continue } // «</ >» y similares: se ignoran
      i = fin === -1 ? n : fin + 1
      yield { tipo: 'cierre', nombre: m[1].toLowerCase() }
      continue
    }
    // Etiqueta de apertura
    if (!/[A-Za-z]/.test(sig ?? '')) { texto += '<'; i++; continue }
    yield* soltarTexto()
    let j = i + 1
    while (j < n && !/[\s/>]/.test(html[j])) j++
    const nombre = html.slice(i + 1, j).toLowerCase()
    const atributos = []
    let autocierre = false
    let cerrada = false
    while (j < n) {
      while (j < n && /[\s/]/.test(html[j])) { if (html[j] === '/') autocierre = true; j++ }
      if (j >= n) break
      if (html[j] === '>') { cerrada = true; j++; break }
      autocierre = false
      let k = j
      if (html[k] === '=') k++ // un «=» suelto al principio forma parte del nombre (como en el navegador)
      while (k < n && !/[\s/>=]/.test(html[k])) k++
      const nombreAtr = html.slice(j, k).toLowerCase()
      j = k
      while (j < n && /\s/.test(html[j])) j++
      let valor = ''
      if (html[j] === '=') {
        j++
        while (j < n && /\s/.test(html[j])) j++
        const q = html[j]
        if (q === '"' || q === "'") {
          const fin = html.indexOf(q, j + 1)
          valor = html.slice(j + 1, fin === -1 ? n : fin)
          j = fin === -1 ? n : fin + 1
        } else {
          let k2 = j
          while (k2 < n && !/[\s>]/.test(html[k2])) k2++
          valor = html.slice(j, k2)
          j = k2
        }
      }
      if (nombreAtr && !atributos.some((a) => a.nombre === nombreAtr)) atributos.push({ nombre: nombreAtr, valor })
    }
    i = j
    if (!cerrada) break // etiqueta sin terminar al final del texto: el navegador la descarta

    // El contenido de script, style… es texto crudo: se salta hasta su cierre.
    if (TEXTO_CRUDO.has(nombre)) {
      const re = new RegExp(`</${nombre}[\\s/>]`, 'i')
      const resto = html.slice(i)
      const m = re.exec(resto)
      i = m ? i + m.index : n
      yield { tipo: 'apertura', nombre, atributos, autocierre: false, crudo: true }
      continue
    }
    yield { tipo: 'apertura', nombre, atributos, autocierre }
  }
  yield* soltarTexto()
}

/**
 * Sanea un HTML.
 * @param {string} html
 * @param {{ perfil?: 'rico' | 'rico_largo', altPorDefecto?: string, origenesImagen?: string[], dominiosPropios?: string[],
 *           resolverEnlace?: (href: string) => string | null,
 *           resolverImagen?: (src: string, alt: string) => null | { src?: string, alt?: string, srcset?: string, sizes?: string, width?: number, height?: number } }} [opciones]
 *   resolverEnlace y resolverImagen solo los usa la web al dibujar (nunca al
 *   guardar): convierten «pagina:<id>» en su dirección y añaden srcset y sizes.
 * @returns {string}
 */
export function sanearHtml(html, opciones = {}) {
  const permitidas = new Set(PERFILES[opciones.perfil ?? 'rico_largo'] ?? PERFILES.rico_largo)
  const origenes = opciones.origenesImagen ?? ORIGENES_IMAGEN
  const dominios = opciones.dominiosPropios ?? DOMINIOS_PROPIOS
  const altPorDefecto = String(opciones.altPorDefecto ?? '')
  const entrada = String(html ?? '').replace(CONTROL, '')

  let salida = ''
  const abiertas = [] // etiquetas permitidas abiertas en la salida
  const descarte = [] // elementos que se están quitando enteros (script, svg…)

  const cerrarHasta = (indice) => {
    while (abiertas.length > indice) salida += `</${abiertas.pop()}>`
  }

  for (const t of leerHtml(entrada)) {
    // Dentro de un elemento que se quita entero: solo se busca su cierre.
    if (descarte.length) {
      if (t.tipo === 'apertura' && SIN_CONTENIDO.has(t.nombre) && !VACIOS.has(t.nombre) && !t.autocierre && !t.crudo) descarte.push(t.nombre)
      else if (t.tipo === 'cierre' && t.nombre === descarte[descarte.length - 1]) descarte.pop()
      continue
    }

    if (t.tipo === 'texto') {
      salida += escaparTexto(decodificar(t.valor).replace(CONTROL, ''))
      continue
    }

    if (t.tipo === 'apertura') {
      if (t.crudo) continue // script, style…: ya se ha saltado su contenido
      if (SIN_CONTENIDO.has(t.nombre)) {
        if (!t.autocierre && !VACIOS.has(t.nombre)) descarte.push(t.nombre)
        continue
      }
      let nombre = ALIAS[t.nombre] ?? t.nombre
      if (nombre === 'li' && permitidas.has('li')) {
        const lista = Math.max(abiertas.lastIndexOf('ul'), abiertas.lastIndexOf('ol'))
        if (lista === -1) nombre = 'p' // un «li» suelto se convierte en párrafo
      }
      if (!permitidas.has(nombre)) continue // se quita la etiqueta y se conserva su texto

      const attr = Object.fromEntries(t.atributos.map((a) => [a.nombre, a.valor]))

      if (nombre === 'br') { salida += '<br>'; continue }

      if (nombre === 'img') {
        const src = srcSeguro(decodificar(attr.src ?? ''), origenes)
        if (!src) continue
        const alt = decodificar(attr.alt ?? altPorDefecto).replace(CONTROL, '').replace(/[\t\n\r]+/g, ' ').trim().slice(0, 300)
        const extra = opciones.resolverImagen ? opciones.resolverImagen(src, alt) : null
        if (extra) {
          const a = { src, alt, ...extra }
          const at = (k) => (a[k] !== undefined && a[k] !== null && a[k] !== '' ? ` ${k}="${escaparAtributo(String(a[k]))}"` : '')
          salida += `<img src="${escaparAtributo(srcSeguro(a.src, [...origenes, ...(opciones.origenesExtra ?? [])]) ?? src)}"${at('srcset')}${at('sizes')}${at('width')}${at('height')} alt="${escaparAtributo(String(a.alt ?? ''))}" loading="lazy" decoding="async">`
          continue
        }
        salida += `<img src="${escaparAtributo(src)}" alt="${escaparAtributo(alt)}" loading="lazy">`
        continue
      }

      // Un bloque cierra el párrafo o título que esté abierto.
      if (BLOQUES.has(nombre) || nombre === 'li') {
        for (let k = abiertas.length - 1; k >= 0; k--) {
          if (CERRABLES_POR_BLOQUE.has(abiertas[k])) { cerrarHasta(k); break }
          if (['ul', 'ol', 'li', 'blockquote'].includes(abiertas[k])) break
        }
      }
      // Un «li» cierra el «li» anterior de la misma lista.
      if (nombre === 'li') {
        const lista = Math.max(abiertas.lastIndexOf('ul'), abiertas.lastIndexOf('ol'))
        const li = abiertas.lastIndexOf('li')
        if (li > lista) cerrarHasta(li)
      }

      if (nombre === 'a') {
        const a = abiertas.lastIndexOf('a')
        if (a !== -1) cerrarHasta(a) // no se anidan enlaces
        let href = hrefRico(decodificar(attr.href ?? ''))
        if (href && opciones.resolverEnlace) href = opciones.resolverEnlace(href)
        if (!href) continue // enlace sin dirección válida: se quita y se conserva el texto
        const extra = esExterno(href, dominios) ? ' rel="noopener noreferrer" target="_blank"' : ''
        salida += `<a href="${escaparAtributo(href)}"${extra}>`
        abiertas.push('a')
        continue
      }

      salida += `<${nombre}>`
      abiertas.push(nombre)
      continue
    }

    if (t.tipo === 'cierre') {
      const nombre = ALIAS[t.nombre] ?? t.nombre
      const k = abiertas.lastIndexOf(nombre)
      if (k !== -1) cerrarHasta(k) // un cierre sin apertura se ignora
    }
  }
  cerrarHasta(0)

  // Se quitan las etiquetas vacías que suele dejar el pegado (<p></p>, <strong></strong>…).
  let antes
  do {
    antes = salida
    salida = salida
      .replace(/<(p|h2|h3|strong|em|blockquote|li|ul|ol)><\/\1>/g, '')
      .replace(/<a href="[^"]*"(?: rel="noopener noreferrer" target="_blank")?><\/a>/g, '')
  } while (salida !== antes)
  return salida
}

/** Texto sin etiquetas (para extractos y para medir lo que se ve). */
export function textoPlano(html) {
  return decodificar(sanearHtml(html).replace(/<br>/g, '\n').replace(/<\/(p|h2|h3|li|blockquote)>/g, '\n').replace(/<[^>]*>/g, ''))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// Saneador de SVG (especificación §13.6). Los SVG son solo para logos. Se
// sanean en el navegador, antes de subirlos, y otra vez en la API.
//
// No se «arregla» el texto original: se lee etiqueta a etiqueta y se escribe un
// SVG NUEVO con solo lo permitido (lista cerrada de elementos y atributos), así
// que lo que no está en la lista nunca llega a la salida.
//
// Se quita (y se anota en `quitado`):
//  - <script>, <foreignObject>, <iframe>, <object>, <embed>, <image>… con todo su contenido;
//  - los atributos on… (onload, onclick…);
//  - las referencias externas: href o xlink:href que no empiezan por #,
//    url(…) que no apunta a #, @import, javascript:, data:…
// Se rechaza entero si trae <!DOCTYPE> o <!ENTITY> (entidades que pueden
// colgar el servidor o leer archivos).
// Lo desconocido pero inofensivo (metadatos de Illustrator o Inkscape) se quita sin avisar.

/** Elementos que se conservan (en minúsculas). */
const ELEMENTOS = new Set([
  'svg', 'g', 'defs', 'title', 'desc', 'symbol', 'use', 'switch',
  'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'textpath',
  'lineargradient', 'radialgradient', 'stop', 'pattern', 'clippath', 'mask', 'marker',
  'filter', 'feblend', 'fecolormatrix', 'fecomponenttransfer', 'fecomposite', 'feflood', 'fegaussianblur',
  'femerge', 'femergenode', 'femorphology', 'feoffset', 'fefunca', 'fefuncr', 'fefuncg', 'fefuncb',
  'style',
])

/** Elementos peligrosos: se quitan con todo lo que llevan dentro y se avisa. */
const PELIGROSOS = new Set([
  'script', 'foreignobject', 'iframe', 'object', 'embed', 'image', 'feimage', 'a', 'animate',
  'animatemotion', 'animatetransform', 'set', 'handler', 'listener', 'audio', 'video', 'canvas',
  'link', 'meta', 'base', 'form', 'input', 'button', 'html', 'body',
])

/** Atributos con espacio de nombres que se conservan. */
const CON_PREFIJO = new Set(['xmlns', 'xmlns:xlink', 'xml:space', 'xlink:href'])

const RE_NOMBRE = /^[A-Za-z_][-A-Za-z0-9_.]*(:[A-Za-z_][-A-Za-z0-9_.]*)?$/
const RE_ETIQUETA = /<(\/?)([A-Za-z_][-A-Za-z0-9_.:]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/y
const RE_ATRIBUTO = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

const decodificar = (v) => v
  .replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(Math.min(0x10ffff, parseInt(h, 16))))
  .replace(/&#([0-9]+);?/g, (_, d) => String.fromCodePoint(Math.min(0x10ffff, Number(d))))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

const escaparAtributo = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escaparTexto = (v) => v.replace(/&(?!(?:[a-zA-Z]{2,8}|#[0-9]{1,7}|#x[0-9a-fA-F]{1,6});)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** ¿Un valor (CSS o atributo) lleva algo que sale del propio SVG o ejecuta código? */
function externo(valor) {
  const v = decodificar(valor).replace(/[\s\u0000-\u001f]+/g, '').toLowerCase()
  if (/javascript:|vbscript:|data:|expression\(|@import|behavior:|-moz-binding|\\/.test(v)) return true
  for (const m of v.matchAll(/url\(([^)]*)\)/g)) {
    const destino = m[1].replace(/^['"]|['"]$/g, '')
    if (!destino.startsWith('#')) return true
  }
  return false
}

const numero = (v) => {
  const m = /^\s*([0-9]+(?:\.[0-9]+)?)\s*(px)?\s*$/i.exec(String(v ?? ''))
  return m ? Number(m[1]) : null
}

/**
 * @param {string} texto  el SVG tal cual
 * @returns {{ ok: true, svg: string, ancho: number, alto: number, quitado: string[], peligroso: boolean }
 *         | { ok: false, error: string }}
 *   - quitado: qué se ha quitado, en palabras (para avisar en el panel)
 *   - peligroso: si se ha quitado algo peligroso (la API lo rechaza: el panel ya lo habría limpiado)
 */
export function sanearSvg(texto) {
  if (typeof texto !== 'string') return { ok: false, error: 'No es un SVG.' }
  let t = texto.replace(/^﻿/, '')
  if (/<!DOCTYPE|<!ENTITY/i.test(t)) return { ok: false, error: 'El SVG declara entidades (<!DOCTYPE>): no se admite.' }
  const quitado = new Set()
  let peligroso = false
  // Fuera la declaración XML, las instrucciones de proceso y los comentarios.
  t = t.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '')
  // CDATA: su contenido pasa a ser texto normal (se escapa al escribirlo).
  t = t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, c) => escaparTexto(c))

  const salida = []
  const pila = [] // { nombre, guarda: boolean }
  let saltando = 0 // > 0: dentro de un elemento que se quita con su contenido
  let raices = 0
  let ancho = null
  let alto = null
  let i = 0

  const anotar = (que, grave) => { quitado.add(que); if (grave) peligroso = true }

  while (i < t.length) {
    const lt = t.indexOf('<', i)
    const texto2 = lt === -1 ? t.slice(i) : t.slice(i, lt)
    if (texto2 && saltando === 0 && pila.length) {
      const dentroDeStyle = pila[pila.length - 1].nombre === 'style'
      const crudo = decodificar(texto2)
      if (dentroDeStyle) {
        if (externo(crudo) || /<\//.test(crudo)) { anotar('estilos con referencias externas', true); salida.push('') }
        else salida.push(escaparTexto(crudo))
      } else salida.push(escaparTexto(crudo))
    }
    if (lt === -1) break
    RE_ETIQUETA.lastIndex = lt
    const m = RE_ETIQUETA.exec(t)
    if (!m) {
      // Un «<» suelto: se trata como texto.
      if (saltando === 0 && pila.length) salida.push('&lt;')
      i = lt + 1
      continue
    }
    i = RE_ETIQUETA.lastIndex
    const [, cierre, nombreOriginal, atributos, autocierre] = m
    const local = nombreOriginal.includes(':') ? nombreOriginal.split(':').pop() : nombreOriginal
    const nombre = local.toLowerCase()
    const conPrefijo = nombreOriginal.includes(':') && !nombreOriginal.toLowerCase().startsWith('svg:')

    if (cierre) {
      // Cierra el último elemento con ese nombre que esté abierto.
      for (let k = pila.length - 1; k >= 0; k--) {
        if (pila[k].nombre !== nombre) continue
        while (pila.length > k) {
          const e = pila.pop()
          if (e.salta) saltando--
          else if (e.guarda && saltando === 0) salida.push(`</${e.escrito}>`)
        }
        break
      }
      continue
    }

    const vacio = autocierre === '/'
    if (saltando > 0) {
      if (!vacio) pila.push({ nombre, guarda: false, salta: false })
      continue
    }
    if (PELIGROSOS.has(nombre)) {
      anotar(nombre === 'script' ? 'scripts' : nombre === 'foreignobject' ? 'contenido HTML (foreignObject)' : `elementos «${local}»`, true)
      if (!vacio) { pila.push({ nombre, guarda: false, salta: true }); saltando++ }
      continue
    }
    if (conPrefijo || !ELEMENTOS.has(nombre) || (nombre === 'svg' ? false : pila.length === 0)) {
      // Desconocido (metadatos de programas de diseño…): fuera, con su contenido.
      if (!vacio) { pila.push({ nombre, guarda: false, salta: true }); saltando++ }
      continue
    }
    if (nombre === 'svg' && pila.length === 0) raices++

    // Atributos permitidos.
    const attrs = []
    let tieneXmlns = false
    for (const a of atributos.matchAll(RE_ATRIBUTO)) {
      const n = a[1]
      const valor = a[2] ?? a[3] ?? a[4] ?? ''
      const nl = n.toLowerCase()
      if (!RE_NOMBRE.test(n)) continue
      if (nl.startsWith('on')) { anotar('acciones (atributos on…)', true); continue }
      if (n.includes(':') && !CON_PREFIJO.has(nl)) continue // sodipodi:, inkscape:…
      if (nl === 'href' || nl === 'xlink:href') {
        if (!decodificar(valor).trim().startsWith('#')) { anotar('referencias externas', true); continue }
      } else if (externo(valor)) { anotar('referencias externas', true); continue }
      if (nl === 'xmlns') tieneXmlns = true
      attrs.push(` ${n}="${escaparAtributo(decodificar(valor))}"`)
      if (nombre === 'svg' && pila.length === 0) {
        if (nl === 'width') ancho = numero(valor)
        if (nl === 'height') alto = numero(valor)
        if (nl === 'viewbox' && (ancho === null || alto === null)) {
          const p = valor.trim().split(/[\s,]+/).map(Number)
          if (p.length === 4 && p.every(Number.isFinite) && p[2] > 0 && p[3] > 0) {
            ancho = ancho ?? p[2]
            alto = alto ?? p[3]
          }
        }
      }
    }
    if (nombre === 'svg' && pila.length === 0 && !tieneXmlns) attrs.unshift(' xmlns="http://www.w3.org/2000/svg"')
    const escrito = local
    salida.push(`<${escrito}${attrs.join('')}${vacio ? '/>' : '>'}`)
    if (!vacio) pila.push({ nombre, guarda: true, salta: false, escrito })
  }
  // Cierra lo que haya quedado abierto.
  while (pila.length) {
    const e = pila.pop()
    if (e.guarda && !e.salta) salida.push(`</${e.escrito}>`)
  }

  if (raices !== 1) return { ok: false, error: 'No es un SVG válido (debe tener un único elemento <svg>).' }
  const svg = salida.join('')
  // El tamaño: el de width y height, o el del viewBox; si no hay, 512 × 512.
  const w = Math.round(ancho ?? 512)
  const h = Math.round(alto ?? 512)
  return {
    ok: true,
    svg,
    ancho: Math.min(Math.max(w, 1), 16000),
    alto: Math.min(Math.max(h, 1), 16000),
    quitado: [...quitado],
    peligroso,
  }
}

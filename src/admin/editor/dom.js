// Órdenes del editor de texto con botones (fase 3, parte 4) sobre el DOM de la
// caja editable. Sin document.execCommand (está obsoleto y cada navegador lo
// hace a su manera): cada orden cambia los nodos directamente con Range, así
// que hace lo mismo en todos los navegadores y se prueba sin navegador real
// (tests/web/editor-dom.test.js, con happy-dom).
//
// Ninguna orden cambia el TEXTO (salvo las que insertan algo): solo lo envuelve
// o lo desenvuelve. Por eso la selección se guarda como posiciones en el texto
// (carácter inicial y final) y se vuelve a poner igual después de la orden.
//
// Lo que se escribe en la caja lo hace el propio navegador; el HTML que se
// guarda sale siempre del saneador (editor/html.js → desdeEditor), así que
// cualquier resto raro del navegador (<div>, <span style>…) no llega a guardarse.

export const BLOQUES = new Set(['P', 'H2', 'H3', 'BLOCKQUOTE', 'UL', 'OL', 'DIV'])
const EN_LINEA_FORMATO = new Set(['STRONG', 'B', 'EM', 'I'])
const ALIAS = { STRONG: ['STRONG', 'B'], EM: ['EM', 'I'], A: ['A'] }
export const ZWSP = '​'

const esElemento = (n) => n?.nodeType === 1
const esTexto = (n) => n?.nodeType === 3
const esFicha = (n) => esElemento(n) && n.hasAttribute('data-marcador')

/** Texto que solo es espacio entre bloques (no cuenta como texto escrito). */
function esRelleno(t, raiz) {
  const p = t.parentNode
  return (p === raiz || p?.nodeName === 'UL' || p?.nodeName === 'OL') && !/[^\s]/.test(t.nodeValue)
}

/** Los textos de la caja en orden, sin el relleno entre bloques ni el de dentro de las fichas. */
export function textos(raiz) {
  const lista = []
  const recorrer = (n) => {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (esTexto(c)) { if (!esRelleno(c, raiz)) lista.push(c) } else if (esElemento(c) && !esFicha(c)) recorrer(c)
    }
  }
  recorrer(raiz)
  return lista
}

/** Longitud que cuenta una ficha (un marcador) en las posiciones: 1, como un carácter. */
const fichas = (raiz) => [...raiz.querySelectorAll('[data-marcador]')]

const HOJAS = new Set(['P', 'H2', 'H3', 'LI', 'BLOCKQUOTE', 'DIV'])

/** El bloque «hoja» de un nodo: el párrafo, título, elemento de lista o cita más cercano (o la raíz). */
function hojaDe(nodo, raiz) {
  for (let n = nodo.parentNode; n && n !== raiz; n = n.parentNode) if (HOJAS.has(n.nodeName)) return n
  return raiz
}

/**
 * Unidades en orden (textos, fichas, imágenes y saltos) con su posición
 * inicial. Fichas, imágenes y saltos cuentan como un carácter; el paso de un
 * bloque a otro, también (como un salto de línea): así el final de un párrafo
 * y el principio del siguiente son posiciones distintas.
 */
function unidades(raiz) {
  const lista = []
  let pos = 0
  let hojaAnterior = null
  const anotar = (nodo, largo, atomo) => {
    const hoja = hojaDe(nodo, raiz)
    if (hojaAnterior && hoja !== hojaAnterior) pos += 1
    hojaAnterior = hoja
    lista.push({ nodo, ini: pos, largo, atomo, hoja })
    pos += largo
  }
  const recorrer = (n) => {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (esTexto(c)) {
        if (!esRelleno(c, raiz)) anotar(c, c.nodeValue.length, false)
      } else if (esFicha(c) || c.nodeName === 'IMG' || c.nodeName === 'BR') anotar(c, 1, true)
      else if (esElemento(c)) recorrer(c)
    }
  }
  recorrer(raiz)
  return lista
}

/** Posición en el texto de un punto del DOM (contenedor + desplazamiento). */
export function posicionDe(raiz, contenedor, desplazamiento) {
  const punto = raiz.ownerDocument.createRange()
  punto.setStart(contenedor, desplazamiento)
  punto.collapse(true)
  let pos = 0
  for (const u of unidades(raiz)) {
    if (u.nodo === contenedor && esTexto(contenedor)) return u.ini + Math.min(desplazamiento, u.largo)
    // ¿La unidad acaba antes del punto (o justo en él)?
    const padre = u.nodo.parentNode
    const i = Array.prototype.indexOf.call(padre.childNodes, u.nodo)
    if (punto.comparePoint(padre, i + 1) <= 0) { pos = u.ini + u.largo; continue }
    // La primera unidad que no está antes: si el punto está en su mismo bloque, es su principio.
    if (u.hoja === contenedor || u.hoja.contains(contenedor)) pos = Math.max(pos, u.ini)
    break
  }
  return pos
}

/** Posiciones { ini, fin } de un rango dentro de la caja. */
export function posiciones(raiz, rango) {
  const ini = posicionDe(raiz, rango.startContainer, rango.startOffset)
  const fin = rango.collapsed ? ini : posicionDe(raiz, rango.endContainer, rango.endOffset)
  return { ini: Math.min(ini, fin), fin: Math.max(ini, fin) }
}

/** Punto del DOM para una posición. `preferir`: 'despues' (inicio de lo siguiente) o 'antes' (final de lo anterior). */
function puntoDe(raiz, pos, preferir) {
  const lista = unidades(raiz)
  if (!lista.length) {
    const bloque = raiz.querySelector('p, h2, h3, li, blockquote') ?? raiz
    return [bloque, 0]
  }
  const elegir = preferir === 'antes'
    ? lista.find((u) => pos > u.ini && pos <= u.ini + u.largo) ?? lista.find((u) => pos <= u.ini + u.largo)
    : lista.find((u) => pos >= u.ini && pos < u.ini + u.largo) ?? lista.findLast((u) => pos >= u.ini)
  const u = elegir ?? lista.at(-1)
  if (!u.atomo) return [u.nodo, Math.max(0, Math.min(u.largo, pos - u.ini))]
  // Ficha, imagen o salto: antes o después del elemento.
  const padre = u.nodo.parentNode
  const i = [...padre.childNodes].indexOf(u.nodo)
  return [padre, pos > u.ini ? i + 1 : i]
}

/** Rango para unas posiciones. */
export function rangoDe(raiz, { ini, fin }) {
  const r = raiz.ownerDocument.createRange()
  const [c1, o1] = puntoDe(raiz, ini, ini === fin ? 'antes' : 'despues')
  r.setStart(c1, o1)
  if (fin === ini) { r.collapse(true); return r }
  const [c2, o2] = puntoDe(raiz, fin, 'antes')
  r.setEnd(c2, o2)
  return r
}

// ── Orden de la caja ────────────────────────────────────────────────
/**
 * Deja la caja «en limpio» sin cambiar su texto: lo que esté suelto en la raíz
 * (texto, negritas…) va dentro de un párrafo, los <div> del navegador pasan a
 * párrafos y se quita el espacio entre bloques. Si está vacía, un párrafo vacío
 * (para poder escribir dentro).
 */
export function ordenarRaiz(raiz) {
  const doc = raiz.ownerDocument
  for (const t of [...raiz.childNodes]) if (esTexto(t) && esRelleno(t, raiz)) t.remove()
  for (const div of [...raiz.querySelectorAll(':scope > div')]) renombrar(div, 'p')
  let suelto = null
  for (const n of [...raiz.childNodes]) {
    if (esElemento(n) && BLOQUES.has(n.nodeName)) { suelto = null; continue }
    if (!suelto) { suelto = doc.createElement('p'); raiz.insertBefore(suelto, n) }
    suelto.appendChild(n)
  }
  for (const lista of raiz.querySelectorAll('ul, ol')) {
    for (const t of [...lista.childNodes]) if (esTexto(t) && esRelleno(t, raiz)) t.remove()
  }
  if (!raiz.firstChild) {
    const p = doc.createElement('p')
    p.appendChild(doc.createElement('br'))
    raiz.appendChild(p)
  }
}

function renombrar(el, etiqueta) {
  const nuevo = el.ownerDocument.createElement(etiqueta)
  while (el.firstChild) nuevo.appendChild(el.firstChild)
  el.parentNode.replaceChild(nuevo, el)
  return nuevo
}

/** Une los elementos en línea iguales que han quedado juntos y quita los vacíos. */
export function fusionar(raiz) {
  let cambio = true
  let vueltas = 0
  while (cambio && vueltas++ < 20) {
    cambio = false
    for (const el of [...raiz.querySelectorAll('strong, b, em, i, a')]) {
      if (!el.isConnected) continue
      const vacio = !el.textContent.replace(new RegExp(ZWSP, 'g'), '') && !el.querySelector('img, br, [data-marcador]')
      if (vacio && !el.textContent.includes(ZWSP)) { el.remove(); cambio = true; continue }
      const sig = el.nextSibling
      if (esElemento(sig) && sig.nodeName === el.nodeName && (el.nodeName !== 'A' || sig.getAttribute('href') === el.getAttribute('href'))) {
        while (sig.firstChild) el.appendChild(sig.firstChild)
        sig.remove()
        cambio = true
      }
    }
  }
  // Textos vacíos (quedan al partir nodos).
  for (const t of textosTodos(raiz)) if (t.nodeValue === '') t.remove()
}

function textosTodos(raiz) {
  const lista = []
  const recorrer = (n) => { for (let c = n.firstChild; c; c = c.nextSibling) { if (esTexto(c)) lista.push(c); else if (esElemento(c)) recorrer(c) } }
  recorrer(raiz)
  return lista
}

/** El bloque de primer nivel (hijo de la raíz) que contiene un nodo. */
export function bloqueDe(nodo, raiz) {
  let n = nodo
  while (n && n.parentNode !== raiz) n = n.parentNode
  return n && n.parentNode === raiz ? n : null
}

/** El antepasado de un nodo, dentro de la raíz, con una de estas etiquetas. */
export function antepasado(nodo, raiz, etiquetas) {
  for (let n = esElemento(nodo) ? nodo : nodo?.parentNode; n && n !== raiz; n = n.parentNode) {
    if (etiquetas.includes(n.nodeName)) return n
  }
  return null
}

/**
 * Saca `nodo` de su antepasado `anc` (p. ej. un texto de su <strong>): `anc` se
 * parte en dos (lo de antes y lo de después) y lo del medio queda fuera, con
 * los demás elementos que tuviera alrededor.
 */
export function sacarDe(nodo, anc) {
  const doc = anc.ownerDocument
  const padre = anc.parentNode
  const tieneAlgo = (f) => f.textContent !== '' || f.querySelector?.('img, br, [data-marcador]')
  if (anc.firstChild !== nodo) {
    const r = doc.createRange()
    r.setStart(anc, 0)
    r.setEndBefore(nodo)
    const antes = r.extractContents()
    if (tieneAlgo(antes)) { const a = anc.cloneNode(false); a.appendChild(antes); padre.insertBefore(a, anc) }
  }
  if (anc.lastChild && anc.lastChild !== nodo) {
    const r = doc.createRange()
    r.setStartAfter(nodo)
    r.setEnd(anc, anc.childNodes.length)
    const despues = r.extractContents()
    if (tieneAlgo(despues)) { const a = anc.cloneNode(false); a.appendChild(despues); padre.insertBefore(a, anc.nextSibling) }
  }
  while (anc.firstChild) padre.insertBefore(anc.firstChild, anc)
  anc.remove()
}

/** Los textos que toca un rango, partidos justo en sus bordes. */
function textosDelRango(raiz, rango) {
  const { ini, fin } = posiciones(raiz, rango)
  if (ini === fin) return []
  const resultado = []
  for (const u of unidades(raiz)) {
    if (u.atomo) continue
    const a = Math.max(ini, u.ini)
    const b = Math.min(fin, u.ini + u.largo)
    if (a >= b) continue
    let t = u.nodo
    if (b - u.ini < u.largo) t.splitText(b - u.ini)
    if (a > u.ini) t = t.splitText(a - u.ini)
    resultado.push(t)
  }
  return resultado
}

/**
 * Envuelve los textos en elementos nuevos (crear()). Si un elemento en línea
 * (negrita, cursiva) queda entero dentro de la selección, se envuelve el
 * elemento en lugar de cada texto: «hola <em>mundo</em>» en negrita da
 * <strong>hola <em>mundo</em></strong>.
 */
function envolver(raiz, lista, crear, yaEsta) {
  const elegidos = new Set(lista)
  const hecho = new Set()
  for (const t of lista) {
    if (yaEsta?.(t)) continue
    let n = t
    while (EN_LINEA_FORMATO.has(n.parentNode?.nodeName) && n.parentNode !== raiz && textosTodos(n.parentNode).filter((x) => x.nodeValue !== '').every((x) => elegidos.has(x))) n = n.parentNode
    if (hecho.has(n)) continue
    hecho.add(n)
    const el = crear()
    n.parentNode.insertBefore(el, n)
    el.appendChild(n)
  }
}

/** Repite un trabajo y deja la selección donde estaba (por posiciones). */
function conPosiciones(raiz, rango, fn) {
  // Las posiciones se leen ANTES de ordenar: ordenar mueve nodos y el rango se perdería.
  const p = posiciones(raiz, rango)
  ordenarRaiz(raiz)
  const r = rangoDe(raiz, p)
  const nuevas = fn(r, p) ?? p
  fusionar(raiz)
  return rangoDe(raiz, nuevas)
}

// ── Estado (para los botones: aria-pressed) ─────────────────────────
/**
 * Qué formato tiene la selección: { negrita, cursiva, enlace (el <a> o null),
 * bloque: 'p'·'h2'·'h3'·'blockquote', lista: 'ul'·'ol'·null }.
 */
export function estado(raiz, rango) {
  const vacio = { negrita: false, cursiva: false, enlace: null, bloque: 'p', lista: null }
  if (!rango || !raiz.contains(rango.startContainer)) return vacio
  const lista = rango.collapsed ? [] : textosSinPartir(raiz, rango)
  const todos = (etiquetas) => (lista.length ? lista.every((t) => antepasado(t, raiz, etiquetas)) : Boolean(antepasado(rango.startContainer, raiz, etiquetas)))
  const bloque = bloqueDe(rango.startContainer, raiz)
  const nombre = bloque?.nodeName ?? 'P'
  return {
    negrita: todos(ALIAS.STRONG),
    cursiva: todos(ALIAS.EM),
    enlace: antepasado(rango.startContainer, raiz, ['A']) ?? (lista.length && lista.every((t) => antepasado(t, raiz, ['A']) === antepasado(lista[0], raiz, ['A'])) ? antepasado(lista[0], raiz, ['A']) : null),
    bloque: ['H2', 'H3', 'BLOCKQUOTE'].includes(nombre) ? nombre.toLowerCase() : 'p',
    lista: nombre === 'UL' || nombre === 'OL' ? nombre.toLowerCase() : null,
  }
}

/** Los textos que toca un rango, sin partirlos (para leer el estado sin cambiar nada). */
function textosSinPartir(raiz, rango) {
  const { ini, fin } = posiciones(raiz, rango)
  return unidades(raiz).filter((u) => !u.atomo && Math.max(ini, u.ini) < Math.min(fin, u.ini + u.largo)).map((u) => u.nodo)
}

// ── Negrita y cursiva ───────────────────────────────────────────────
/**
 * Pone o quita negrita (strong) o cursiva (em). Sin selección, la siguiente
 * letra que se escriba sale con ese formato (o sin él).
 * @returns {Range} la selección después de la orden
 */
export function alternarEnLinea(raiz, rango, etiqueta) {
  const nombres = ALIAS[etiqueta.toUpperCase()]
  const doc = raiz.ownerDocument
  if (rango.collapsed) {
    const p = posiciones(raiz, rango)
    ordenarRaiz(raiz)
    const r = rangoDe(raiz, p)
    const marca = doc.createTextNode(ZWSP)
    insertarEnPunto(r, marca)
    const anc = antepasado(marca, raiz, nombres)
    if (anc) sacarDe(marca, anc)
    else { const el = doc.createElement(etiqueta); marca.parentNode.insertBefore(el, marca); el.appendChild(marca) }
    const fin = doc.createRange()
    fin.setStart(marca, 1)
    fin.collapse(true)
    return fin
  }
  return conPosiciones(raiz, rango, (r) => {
    const lista = textosDelRango(raiz, r)
    const activo = lista.length > 0 && lista.every((t) => antepasado(t, raiz, nombres))
    if (activo) {
      for (const t of lista) {
        let anc
        while ((anc = antepasado(t, raiz, nombres))) sacarDe(t, anc)
      }
    } else {
      envolver(raiz, lista, () => doc.createElement(etiqueta), (t) => Boolean(antepasado(t, raiz, nombres)))
    }
  })
}

function insertarEnPunto(rango, nodo) {
  const c = rango.startContainer
  if (esTexto(c)) {
    const despues = c.splitText(rango.startOffset)
    c.parentNode.insertBefore(nodo, despues)
  } else {
    c.insertBefore(nodo, c.childNodes[rango.startOffset] ?? null)
  }
}

// ── Bloques: párrafo, títulos y cita ────────────────────────────────
/** Las «unidades» de bloque que toca un rango: los bloques de primer nivel o, en las listas, sus elementos. */
function unidadesDeBloque(raiz, rango) {
  const primero = bloqueDe(rango.startContainer, raiz) ?? raiz.firstElementChild
  const ultimo = bloqueDe(rango.endContainer, raiz) ?? primero
  const bloques = []
  for (let b = primero; b; b = b.nextElementSibling) {
    bloques.push(b)
    if (b === ultimo) break
  }
  const lista = []
  for (const b of bloques) {
    if (b.nodeName === 'UL' || b.nodeName === 'OL') {
      const lis = [...b.children].filter((li) => li.nodeName === 'LI' && rango.intersectsNode(li))
      lista.push(...(lis.length ? lis : [...b.children].slice(0, 1)))
    } else lista.push(b)
  }
  return lista.filter(Boolean)
}

/** Saca un elemento de su lista (la lista se parte en dos) y lo convierte en un bloque. */
function sacarDeLista(li, etiqueta = 'p') {
  const lista = li.parentNode
  const doc = li.ownerDocument
  const resto = lista.cloneNode(false)
  while (li.nextSibling) resto.appendChild(li.nextSibling)
  const bloque = doc.createElement(etiqueta)
  while (li.firstChild) bloque.appendChild(li.firstChild)
  li.remove()
  lista.parentNode.insertBefore(bloque, lista.nextSibling)
  if (resto.children.length) lista.parentNode.insertBefore(resto, bloque.nextSibling)
  if (!lista.children.length) lista.remove()
  return bloque
}

/** Convierte un bloque en otro (párrafo, título o cita). Una cita con párrafos dentro se deshace en párrafos. */
function convertir(unidad, etiqueta) {
  if (unidad.nodeName === 'LI') return [sacarDeLista(unidad, etiqueta)]
  if (unidad.nodeName === 'BLOCKQUOTE' && [...unidad.children].some((c) => BLOQUES.has(c.nodeName))) {
    const padre = unidad.parentNode
    const hechos = []
    for (const c of [...unidad.childNodes]) {
      const b = esElemento(c) && BLOQUES.has(c.nodeName) ? c : null
      padre.insertBefore(c, unidad)
      if (b && !['UL', 'OL'].includes(b.nodeName)) hechos.push(renombrar(b, etiqueta))
    }
    unidad.remove()
    return hechos
  }
  if (unidad.nodeName === etiqueta.toUpperCase()) return [unidad]
  return [renombrar(unidad, etiqueta)]
}

/**
 * Pone un tipo de bloque: 'p', 'h2', 'h3' o 'blockquote'. Si todo lo elegido
 * ya es de ese tipo, vuelve a párrafo (el botón funciona como interruptor).
 */
export function ponerBloque(raiz, rango, etiqueta) {
  return conPosiciones(raiz, rango, (r) => {
    const lista = unidadesDeBloque(raiz, r)
    const yaEs = etiqueta !== 'p' && lista.every((u) => u.nodeName === etiqueta.toUpperCase())
    const destino = yaEs ? 'p' : etiqueta
    for (const u of lista) convertir(u, destino)
  })
}

// ── Listas ──────────────────────────────────────────────────────────
/** Pone o quita una lista con viñetas ('ul') o numerada ('ol'). */
export function alternarLista(raiz, rango, tipo) {
  const doc = raiz.ownerDocument
  const T = tipo.toUpperCase()
  return conPosiciones(raiz, rango, (r) => {
    const lista = unidadesDeBloque(raiz, r)
    const todasEnEsta = lista.length && lista.every((u) => u.nodeName === 'LI' && u.parentNode.nodeName === T)
    if (todasEnEsta) {
      for (const li of lista) sacarDeLista(li, 'p')
      return
    }
    // Todo pasa a bloques sueltos y luego a una lista nueva.
    const bloques = []
    for (const u of lista) bloques.push(...convertir(u, u.nodeName === 'LI' ? 'p' : u.nodeName.toLowerCase()))
    if (!bloques.length) return
    const nueva = doc.createElement(tipo)
    bloques[0].parentNode.insertBefore(nueva, bloques[0])
    for (const b of bloques) {
      const li = doc.createElement('li')
      while (b.firstChild) li.appendChild(b.firstChild)
      nueva.appendChild(li)
      b.remove()
    }
    // Se une con las listas del mismo tipo que tenga justo encima o debajo.
    let l = nueva
    const ant = l.previousElementSibling
    if (ant?.nodeName === T) { while (l.firstChild) ant.appendChild(l.firstChild); l.remove(); l = ant }
    const sig = l.nextElementSibling
    if (sig?.nodeName === T) { while (sig.firstChild) l.appendChild(sig.firstChild); sig.remove() }
  })
}

// ── Enlaces ─────────────────────────────────────────────────────────
/**
 * Pone un enlace en la selección. Sin selección, inserta `texto` enlazado.
 * Si la selección ya tenía enlaces, se sustituyen por este.
 */
export function ponerEnlace(raiz, rango, href, texto) {
  const doc = raiz.ownerDocument
  if (rango.collapsed) {
    const p = posiciones(raiz, rango)
    ordenarRaiz(raiz)
    const r = rangoDe(raiz, p)
    const contenido = String(texto || href)
    const a = doc.createElement('a')
    a.setAttribute('href', href)
    a.textContent = contenido
    const fuera = antepasado(r.startContainer, raiz, ['A'])
    insertarEnPunto(r, a)
    if (fuera) sacarDe(a, fuera)
    fusionar(raiz)
    return rangoDe(raiz, { ini: p.ini + contenido.length, fin: p.ini + contenido.length })
  }
  return conPosiciones(raiz, rango, (r) => {
    const lista = textosDelRango(raiz, r)
    for (const t of lista) {
      let anc
      while ((anc = antepasado(t, raiz, ['A']))) sacarDe(t, anc)
    }
    envolver(raiz, lista, () => { const a = doc.createElement('a'); a.setAttribute('href', href); return a })
  })
}

/** Cambia la dirección (y el texto, si se da) de un enlace que ya existe. */
export function cambiarEnlace(raiz, a, href, texto) {
  a.setAttribute('href', href)
  if (texto && texto !== a.textContent) a.textContent = texto
  fusionar(raiz)
  const r = raiz.ownerDocument.createRange()
  r.selectNodeContents(a)
  return r
}

/** Quita un enlace y deja su texto. */
export function quitarEnlace(raiz, a) {
  const doc = raiz.ownerDocument
  const r = doc.createRange()
  r.selectNodeContents(a)
  const p = posiciones(raiz, r)
  const padre = a.parentNode
  while (a.firstChild) padre.insertBefore(a.firstChild, a)
  a.remove()
  fusionar(raiz)
  return rangoDe(raiz, p)
}

// ── Insertar ────────────────────────────────────────────────────────
/**
 * Inserta un nodo (una imagen, una ficha, un salto de línea) donde está el
 * cursor; si hay texto elegido, lo sustituye. Devuelve el cursor justo después.
 */
export function insertar(raiz, rango, nodo) {
  const p = posiciones(raiz, rango)
  ordenarRaiz(raiz)
  const doc = raiz.ownerDocument
  let r = rangoDe(raiz, p)
  if (!r.collapsed) { r.deleteContents(); r.collapse(true) }
  // Nunca dentro de una ficha.
  const ficha = antepasado(r.startContainer, raiz, ['SPAN'])
  if (ficha && esFicha(ficha)) { r = doc.createRange(); r.setStartAfter(ficha); r.collapse(true) }
  // Una imagen no va dentro de un enlace.
  if (nodo.nodeName === 'IMG') {
    const a = antepasado(r.startContainer, raiz, ['A'])
    if (a) { r = doc.createRange(); r.setStartAfter(a); r.collapse(true) }
  }
  insertarEnPunto(r, nodo)
  // Un salto de línea al final de un bloque necesita otro detrás para verse.
  if (nodo.nodeName === 'BR' && esUltimo(nodo)) nodo.parentNode.insertBefore(doc.createElement('br'), nodo.nextSibling)
  fusionar(raiz)
  const fin = doc.createRange()
  fin.setStartAfter(nodo)
  fin.collapse(true)
  return fin
}

/**
 * Inserta lo pegado (un fragmento ya saneado) donde está el cursor. Si trae
 * bloques (párrafos, títulos, listas…), el bloque donde está el cursor se
 * parte en dos y lo pegado va en medio. Devuelve el cursor al final de lo pegado.
 */
export function insertarFragmento(raiz, rango, fragmento) {
  const doc = raiz.ownerDocument
  const p = posiciones(raiz, rango)
  ordenarRaiz(raiz)
  let r = rangoDe(raiz, p)
  if (!r.collapsed) { r.deleteContents(); r.collapse(true) }
  const ficha = antepasado(r.startContainer, raiz, ['SPAN'])
  if (ficha && esFicha(ficha)) { r = doc.createRange(); r.setStartAfter(ficha); r.collapse(true) }
  const nodos = [...fragmento.childNodes]
  if (!nodos.length) return r
  const conBloques = nodos.some((n) => esElemento(n) && BLOQUES.has(n.nodeName))
  const ultimo = nodos.at(-1)
  if (!conBloques) {
    insertarEnPunto(r, fragmento)
  } else {
    const bloque = bloqueDe(r.startContainer, raiz) ?? raiz.lastElementChild
    const resto = doc.createRange()
    resto.setStart(r.startContainer, r.startOffset)
    resto.setEnd(bloque, bloque.childNodes.length)
    const despues = bloque.cloneNode(false)
    despues.appendChild(resto.extractContents())
    // Lo suelto de lo pegado va en párrafos.
    const caja = doc.createElement('div')
    caja.appendChild(fragmento)
    ordenarRaiz(caja)
    const nuevos = [...caja.childNodes]
    let ref = bloque.nextSibling
    for (const n of nuevos) raiz.insertBefore(n, ref)
    if (despues.textContent !== '' || despues.querySelector('img, [data-marcador]')) raiz.insertBefore(despues, ref)
    if (bloque.textContent === '' && !bloque.querySelector('img, [data-marcador]')) bloque.remove()
    fusionar(raiz)
    const fin = doc.createRange()
    const ultimoBloque = nuevos.at(-1)
    fin.selectNodeContents(ultimoBloque)
    fin.collapse(false)
    return fin
  }
  fusionar(raiz)
  const fin = doc.createRange()
  if (ultimo.isConnected) { fin.setStartAfter(ultimo) } else fin.setStart(raiz, raiz.childNodes.length)
  fin.collapse(true)
  return fin
}

function esUltimo(nodo) {
  for (let n = nodo.nextSibling; n; n = n.nextSibling) if (!(esTexto(n) && n.nodeValue === '')) return false
  return true
}

export const _internos = { unidades, textosDelRango, fichas }

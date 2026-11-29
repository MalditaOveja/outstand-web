// Texto del manual del panel (fase 3, parte 6). JavaScript puro, sin React:
// lo usan la pantalla «Manual», el panel lateral del «?» y las pruebas.
//
// Los textos de los apartados llevan unas marcas mínimas:
//   **negrita**
//   [[clave]]  ·  [[clave|texto]]  ·  [[clave#parte|texto]]   enlace a otro apartado
//   {Ctrl+Z}  ·  {↑}                                          teclas
// Todo lo demás es texto normal.

const RE_MARCAS = /\*\*(.+?)\*\*|\[\[([a-z0-9-]+)(?:#([a-z0-9-]+))?(?:\|([^\]]+))?\]\]|\{([^{}]+)\}/g

/**
 * Trocea un texto con marcas.
 * @param {string} s
 * @returns {Array<{ t: 'texto'|'negrita', v: string } | { t: 'enlace', a: string, parte?: string, v?: string } | { t: 'teclas', v: string[] }>}
 */
export function trocearMarcas(s) {
  const fuera = []
  const texto = String(s ?? '')
  let ultimo = 0
  for (const m of texto.matchAll(RE_MARCAS)) {
    if (m.index > ultimo) fuera.push({ t: 'texto', v: texto.slice(ultimo, m.index) })
    if (m[1] !== undefined) fuera.push({ t: 'negrita', v: m[1] })
    else if (m[2] !== undefined) fuera.push({ t: 'enlace', a: m[2], ...(m[3] ? { parte: m[3] } : {}), ...(m[4] ? { v: m[4] } : {}) })
    else fuera.push({ t: 'teclas', v: m[5].split('+').map((x) => x.trim()).filter(Boolean) })
    ultimo = m.index + m[0].length
  }
  if (ultimo < texto.length) fuera.push({ t: 'texto', v: texto.slice(ultimo) })
  return fuera
}

/**
 * El texto sin marcas (para buscar y para las pruebas).
 * @param {string} s
 * @param {(clave: string) => string} [tituloDe]  título de un apartado, para los enlaces sin texto
 */
export function textoPlano(s, tituloDe = (c) => c) {
  return trocearMarcas(s).map((p) => {
    if (p.t === 'enlace') return p.v ?? tituloDe(p.a)
    if (p.t === 'teclas') return p.v.join('+')
    return p.v
  }).join('')
}

// ── Buscar sin tildes ni mayúsculas ─────────────────────────────────

/** «Ajustes FINOS», «ajústes finos» → «ajustes finos». */
export const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * Raíz sencilla de una palabra, para que «ocultar» encuentre «oculta» y
 * «secciones», «sección»: quita una terminación verbal o de plural.
 */
export function raiz(p) {
  if (p.length <= 4) return p
  const m = p.match(/^(.{4,}?)(es|ar|er|ir|s|r)$/)
  return m ? m[1] : p
}

/** Palabras de una búsqueda, ya normalizadas, reducidas a su raíz y sin repetir. */
export function palabrasDe(consulta) {
  return [...new Set(normalizar(consulta).split(/[^\p{L}\p{N}]+/u).filter((p) => p.length >= 2).map(raiz))]
}

/** Texto normalizado y, para cada letra, su posición en el original. */
function mapaNormal(s) {
  let norm = ''
  const pos = []
  for (let i = 0; i < s.length; i++) {
    const n = normalizar(s[i])
    for (let k = 0; k < n.length; k++) { norm += n[k]; pos.push(i) }
  }
  return { norm, pos }
}

/**
 * Trozos de un texto con lo encontrado marcado (para resaltarlo).
 * @param {string} texto  texto normal, sin marcas
 * @param {string[]} palabras  de palabrasDe()
 * @returns {Array<{ v: string, marca: boolean }>}
 */
export function resaltar(texto, palabras) {
  const s = String(texto ?? '')
  if (!palabras?.length || !s) return [{ v: s, marca: false }]
  const { norm, pos } = mapaNormal(s)
  const marcado = new Array(s.length).fill(false)
  for (const p of palabras) {
    let i = norm.indexOf(p)
    while (i !== -1) {
      const desde = pos[i]
      const hasta = pos[i + p.length - 1]
      // Se resalta la palabra entera («ocult» → «Oculta»).
      let a = desde
      let b = hasta
      while (a > 0 && /[\p{L}\p{N}]/u.test(s[a - 1])) a--
      while (b < s.length - 1 && /[\p{L}\p{N}]/u.test(s[b + 1])) b++
      for (let k = a; k <= b; k++) marcado[k] = true
      i = norm.indexOf(p, i + p.length)
    }
  }
  const trozos = []
  for (let i = 0; i < s.length; i++) {
    const ultimo = trozos.at(-1)
    if (ultimo && ultimo.marca === marcado[i]) ultimo.v += s[i]
    else trozos.push({ v: s[i], marca: marcado[i] })
  }
  return trozos
}

/** ¿Contiene el texto alguna de las palabras? */
export const contiene = (texto, palabras) => {
  const n = normalizar(texto)
  return palabras.some((p) => n.includes(p))
}

/**
 * Busca en los apartados.
 * @param {Array<{ clave: string, titulo: string, grupo: string }>} apartados
 * @param {string} consulta
 * @param {(apartado: object) => Array<{ texto: string, parte?: string }>} trozosDe  textos de un apartado (sin marcas)
 * @returns {Array<{ clave: string, titulo: string, grupo: string, parte?: string, extracto: string, puntos: number }>}
 */
export function buscar(apartados, consulta, trozosDe) {
  const palabras = palabrasDe(consulta)
  if (!palabras.length) return []
  const fuera = []
  for (const a of apartados) {
    const trozos = trozosDe(a)
    const titulo = normalizar(a.titulo)
    const claves = normalizar(a.palabras ?? '')
    const todo = `${titulo} ${claves} ${trozos.map((t) => normalizar(t.texto)).join(' ')}`
    if (!palabras.every((p) => todo.includes(p))) continue
    let puntos = 0
    for (const p of palabras) {
      if (titulo.includes(p)) puntos += titulo.startsWith(p) ? 40 : 25
      if (claves.includes(p)) puntos += 10
      puntos += Math.min(todo.split(p).length - 1, 10)
    }
    // Extracto: el primer trozo con más palabras encontradas.
    let mejor = null
    let cuantas = 0
    for (const t of trozos) {
      const n = normalizar(t.texto)
      const c = palabras.filter((p) => n.includes(p)).length
      if (c > cuantas) { mejor = t; cuantas = c }
      if (c === palabras.length) break
    }
    fuera.push({
      clave: a.clave, titulo: a.titulo, grupo: a.grupo, puntos,
      ...(mejor?.parte ? { parte: mejor.parte } : {}),
      extracto: mejor ? recortar(mejor.texto, palabras) : '',
    })
  }
  return fuera.sort((x, y) => y.puntos - x.puntos || x.titulo.localeCompare(y.titulo, 'es'))
}

/** Unas 150 letras alrededor de lo encontrado, cortando por palabras. */
export function recortar(texto, palabras, largo = 150) {
  const s = String(texto ?? '').replace(/\s+/g, ' ').trim()
  if (s.length <= largo) return s
  const { norm, pos } = mapaNormal(s)
  let i = -1
  for (const p of palabras) {
    const j = norm.indexOf(p)
    if (j !== -1 && (i === -1 || j < i)) i = j
  }
  const centro = i === -1 ? 0 : pos[i]
  let desde = Math.max(0, centro - Math.round(largo / 3))
  let hasta = Math.min(s.length, desde + largo)
  desde = Math.max(0, hasta - largo)
  if (desde > 0) { const e = s.indexOf(' ', desde); if (e !== -1 && e < centro) desde = e + 1 }
  if (hasta < s.length) { const e = s.lastIndexOf(' ', hasta); if (e > centro) hasta = e }
  return `${desde > 0 ? '… ' : ''}${s.slice(desde, hasta)}${hasta < s.length ? ' …' : ''}`
}

/** Identificador de un título para enlazarlo dentro de la página («Qué llega» → «que-llega»). */
export const idDe = (s) => normalizar(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)

// Los estilos de la web y los del panel no se mezclan (especificación §2.2):
// la web va bajo .os-site y el panel usa el prefijo op-. Como la vista previa
// en vivo dibuja la web DENTRO del panel, se comprueba en los archivos:
//  - site.css: cada regla empieza por una clase os- (no toca nada del panel);
//  - admin.css: ninguna regla general del panel («.op-panel a», «.op-panel *»…)
//    entra en .os-site.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8')
const cssWeb = leer('../../src/site/site.css')
const cssPanel = leer('../../src/admin/admin.css')

/** Selectores de una hoja de estilos (también los de dentro de @media y @container). */
function selectores(css) {
  const limpio = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const lista = []
  const pila = []
  let actual = ''
  for (const c of limpio) {
    if (c === '{') {
      const cabeza = actual.trim()
      actual = ''
      if (cabeza.startsWith('@')) { pila.push('@'); continue }
      pila.push('regla')
      // Dentro de @keyframes los «selectores» son 0 %, from, to: no cuentan.
      if (!/^(from|to|\d+%)(\s*,\s*(from|to|\d+%))*$/.test(cabeza)) {
        for (const s of separar(cabeza)) lista.push(s.trim())
      }
    } else if (c === '}') {
      pila.pop()
      actual = ''
    } else if (c === ';' && pila.at(-1) !== 'regla') {
      actual = '' // @import, @charset…
    } else if (pila.at(-1) !== 'regla') {
      actual += c
    }
  }
  return lista.filter(Boolean)
}

/** Separa «a, b:is(c, d)» por las comas de fuera de los paréntesis. */
function separar(cabeza) {
  const partes = []
  let nivel = 0
  let trozo = ''
  for (const c of cabeza) {
    if (c === '(') nivel++
    if (c === ')') nivel--
    if (c === ',' && nivel === 0) { partes.push(trozo); trozo = '' } else trozo += c
  }
  partes.push(trozo)
  return partes
}

/** Partes de un selector separadas por combinadores (espacio, >, +, ~), fuera de los paréntesis. */
function compuestos(selector) {
  const partes = []
  let nivel = 0
  let trozo = ''
  for (const c of selector) {
    if (c === '(') nivel++
    if (c === ')') nivel--
    if (nivel === 0 && /[\s>+~]/.test(c)) {
      if (trozo) partes.push(trozo)
      trozo = ''
    } else trozo += c
  }
  if (trozo) partes.push(trozo)
  return partes
}

/** Clases de un compuesto, sin contar las de dentro de :where(), :not(), :is()… */
function clases(compuesto) {
  let nivel = 0
  let fuera = ''
  for (const c of compuesto) {
    if (c === '(') nivel++
    else if (c === ')') nivel--
    else if (nivel === 0) fuera += c
  }
  return [...fuera.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1])
}

// Elementos del panel que contienen la web en la vista previa (en vivo o a pantalla completa).
const CONTIENEN_LA_WEB = new Set([
  'op-panel', 'op-cuerpo', 'op-contenido', 'op-editor', 'op-editor--bloque', 'op-editor__vista', 'op-editor__vista--abierta',
  'op-previa', 'op-previa__marco', 'op-previa__escala', 'op-previa__lienzo', 'op-previa__lienzo--elegible', 'op-vista-previa',
])
const GUARDA = ':where(:not(.os-site, .os-site *))'

/**
 * ¿La regla se queda fuera de .os-site? Sí si acaba en una clase op- (los
 * elementos de la web no las tienen), lleva la guarda, es el propio body o
 * ninguno de sus antepasados puede contener la web.
 */
function noEntra(s) {
  const partes = compuestos(s)
  const sujeto = partes.at(-1)
  if (clases(sujeto).some((c) => c.startsWith('op-'))) return true
  if (s.includes(GUARDA)) return true
  if (partes.length === 1 && /^body(:|$)/.test(sujeto)) return true
  const antepasados = partes.slice(0, -1).flatMap(clases)
  return antepasados.length > 0 && antepasados.every((c) => c.startsWith('op-') && !CONTIENEN_LA_WEB.has(c))
}

describe('la comprobación sabe distinguir', () => {
  it.each([
    ['.op-panel a', false], ['.op-panel *', false], ['.op-editor__vista p', false], ['.op-contenido > * + *', false], ['h2', false],
    ['.op-panel a:where(:not(.os-site, .os-site *))', true], ['.op-boton:hover', true], ['.op-modal__cuerpo p', true], ['body:has(.op-panel)', true],
  ])('%s → %s', (s, esperado) => expect(noEntra(s)).toBe(esperado))
})

describe('estilos de la web (site.css)', () => {
  const lista = selectores(cssWeb)
  it('hay reglas', () => expect(lista.length).toBeGreaterThan(100))
  it('cada regla empieza por una clase os-', () => {
    expect(lista.filter((s) => !/^\.os-/.test(compuestos(s)[0]))).toEqual([])
  })
  it('no toca nada del panel ni de la página (html, body, :root, @font-face)', () => {
    expect(cssWeb).not.toMatch(/\.op-/)
    expect(cssWeb).not.toMatch(/@font-face|:root|(^|[\s,}])(html|body)\s*[{,]/)
  })
})

describe('estilos del panel (admin.css)', () => {
  const lista = selectores(cssPanel)
  it('hay reglas', () => expect(lista.length).toBeGreaterThan(100))
  it('no tiene reglas de la web (os-) salvo la guarda :not(.os-site *)', () => {
    for (const s of lista) expect(s.replaceAll(GUARDA, '')).not.toMatch(/\.os-/)
  })
  it('ninguna regla entra en la web de la vista previa', () => {
    expect(lista.filter((s) => !noEntra(s))).toEqual([])
  })
  it('la caja de la vista previa parte de los valores iniciales (all: initial)', () => {
    expect(cssPanel).toMatch(/\.op-previa__lienzo\s*\{[^}]*all:\s*initial/)
  })
})

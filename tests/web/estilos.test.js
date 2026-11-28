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

// ── Contraste del texto de los botones (fase 3, parte 4) ────────────
// Un botón que es un enlace (<a class="op-boton op-boton--principal">, el
// componente Enlace del panel) tiene que verse igual que un <button>: antes, la
// regla general de los enlaces del panel (texto oscuro) ganaba a la del botón y
// el texto salía negro sobre negro («Editar el menú» en Menú y pie). Aquí se
// calculan con los estilos de verdad (admin.css en el navegador simulado) el
// color del texto y del fondo de cada variante, como enlace y como botón, en
// las zonas claras del panel y en la barra oscura, y se exige 4,5:1.
import { contraste } from '../../src/shared/theme.js'

describe('contraste del texto de los botones del panel (admin.css)', () => {
  const variantes = ['', ...new Set([...cssPanel.matchAll(/\.op-boton--([a-z-]+)/g)].map((m) => m[1]))]
  // La variante «fantasma» es transparente con texto claro: solo va sobre la barra oscura.
  const SOLO_OSCURO = new Set(['fantasma'])
  const ZONAS = [
    { nombre: 'panel', html: (b) => `<div class="op-panel">${b}</div>`, oscura: false },
    { nombre: 'tarjeta', html: (b) => `<div class="op-panel"><div class="op-tarjeta">${b}</div></div>`, oscura: false },
    { nombre: 'ventana', html: (b) => `<div class="op-panel"><div class="op-modal" aria-modal="true"><div class="op-modal__cuerpo">${b}</div></div></div>`, oscura: false },
    { nombre: 'barra oscura', html: (b) => `<div class="op-panel"><header class="op-barra">${b}</header></div>`, oscura: true },
  ]

  const aHex = (color) => {
    const c = String(color).trim()
    if (/^#[0-9a-f]{6}$/i.test(c)) return c.toUpperCase()
    if (/^#[0-9a-f]{3}$/i.test(c)) return `#${[...c.slice(1)].map((x) => x + x).join('')}`.toUpperCase()
    const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(c)
    if (!m) return null
    if (m[4] !== undefined && parseFloat(m[4]) === 0) return null
    return `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
  }
  const transparente = (c) => !c || c === 'transparent' || /rgba\([^)]*,\s*0\s*\)$/.test(c) || aHex(c) === null

  /** Color de fondo que se ve detrás de un elemento (el primero no transparente hacia arriba). */
  const fondoDe = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor
      if (!transparente(c)) return aHex(c)
    }
    return '#FFFFFF'
  }

  const casos = []
  for (const v of variantes) {
    for (const zona of ZONAS) {
      if (SOLO_OSCURO.has(v) && !zona.oscura) continue
      for (const etiqueta of ['a', 'button']) casos.push({ v, zona, etiqueta })
    }
  }

  let estilo
  const montar = () => {
    estilo = document.createElement('style')
    estilo.textContent = cssPanel
    document.head.append(estilo)
  }

  it('hay variantes de botón que comprobar (también «principal»)', () => {
    expect(variantes).toContain('principal')
    expect(casos.length).toBeGreaterThan(40)
  })

  it.each(casos.map((c) => [`${c.etiqueta}${c.v ? `.op-boton--${c.v}` : '.op-boton'} en ${c.zona.nombre}`, c]))('%s: texto ≥ 4,5:1', (_, { v, zona, etiqueta }) => {
    if (!estilo) montar()
    const clase = `op-boton${v ? ` op-boton--${v}` : ''}`
    const boton = etiqueta === 'a' ? `<a href="/admin/bloques" class="${clase}">Editar el menú</a>` : `<button type="button" class="${clase}">Editar el menú</button>`
    const caja = document.createElement('div')
    caja.innerHTML = zona.html(boton)
    document.body.append(caja)
    try {
      const el = caja.querySelector('.op-boton')
      const texto = aHex(getComputedStyle(el).color)
      const fondo = fondoDe(el)
      expect(texto, `color del texto (${getComputedStyle(el).color})`).not.toBeNull()
      expect(contraste(texto, fondo), `${texto} sobre ${fondo}`).toBeGreaterThanOrEqual(4.5)
    } finally {
      caja.remove()
    }
  })

  it('un botón que es un enlace tiene el mismo color de texto que un <button> de la misma clase', () => {
    if (!estilo) montar()
    for (const v of variantes) {
      for (const zona of ZONAS) {
        if (SOLO_OSCURO.has(v) && !zona.oscura) continue
        const clase = `op-boton${v ? ` op-boton--${v}` : ''}`
        const caja = document.createElement('div')
        caja.innerHTML = zona.html(`<a href="/x" class="${clase}">A</a><button type="button" class="${clase}">B</button>`)
        document.body.append(caja)
        const [a, b] = [caja.querySelector('a'), caja.querySelector('button')]
        expect(getComputedStyle(a).color, `${clase} en ${zona.nombre}`).toBe(getComputedStyle(b).color)
        caja.remove()
      }
    }
  })
})

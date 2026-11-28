// El editor de texto con botones (fase 3, parte 4; EditorTexto.jsx) en un
// navegador simulado (happy-dom):
//  - barra con role="toolbar", nombre, flechas, Inicio y Fin, un solo botón en
//    el orden del Tab, botones con nombre y aria-pressed;
//  - Ctrl+B, Ctrl+I y Ctrl+K; cada botón es un paso de deshacer y escribir no;
//  - Ctrl+Z nunca usa el deshacer del navegador; en Legal, la caja lleva el suyo;
//  - pegar se limpia al momento (y avisa de las imágenes quitadas);
//  - la ventana del enlace (anexo B.2): página por id, https://, correo,
//    teléfono, errores junto al campo, editar y quitar;
//  - el botón «Marcador» de Legal: menú con flechas y Esc, y las fichas;
//  - en el formulario: la referencia en español al traducir.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ContextoPanel } from '../../src/admin/contexto.js'
import EditorTexto from '../../src/admin/componentes/EditorTexto.jsx'
import Formulario from '../../src/admin/componentes/Formulario.jsx'
import { rico, ricoLargo } from '../../src/shared/schemas/campos.js'
import * as dom from '../../src/admin/editor/dom.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const PAGINAS = [
  { id: 'pag_retail', internal_name: 'Retail', path: { es: '/retail' }, title: { es: 'Retail' } },
  { id: 'pag_contacto', internal_name: 'Contacto', path: { es: '/contacto' }, title: { es: 'Contacto' } },
]

let raiz
let cambios
let consola
let errores
beforeEach(() => {
  document.body.innerHTML = '<div id="raiz"></div>'
  cambios = []
  errores = []
  consola = vi.spyOn(console, 'error').mockImplementation((...a) => errores.push(a.map(String).join(' ')))
})
afterEach(async () => {
  if (raiz) await act(async () => raiz.unmount())
  raiz = null
  consola.mockRestore()
  expect(errores.filter((e) => !/not wrapped in act/.test(e))).toEqual([])
})

function Prueba({ inicial, perfil, marcadores, historialPropio, fuera }) {
  const [valor, setValor] = useState(inicial)
  fuera.poner = setValor
  return (
    <ContextoPanel.Provider value={{ idioma: 'es', cliente: {} }}>
      <div className="op-panel">
        <p id="etq">Párrafos</p>
        <EditorTexto id="caja" idEtiqueta="etq" nombre="Párrafos" valor={valor} perfil={perfil} marcadores={marcadores} historialPropio={historialPropio}
          referencias={{ paginas: PAGINAS, medios: [] }}
          alCambiar={(h, o) => { cambios.push([h, o]); setValor(h) }} />
      </div>
    </ContextoPanel.Provider>
  )
}

async function montar(inicial = '<p>Hola mundo</p>', { perfil = 'rico', marcadores = false, historialPropio = false } = {}) {
  const fuera = {}
  await act(async () => {
    raiz = createRoot(document.getElementById('raiz'))
    raiz.render(<Prueba inicial={inicial} perfil={perfil} marcadores={marcadores} historialPropio={historialPropio} fuera={fuera} />)
  })
  return fuera
}

const cajaEd = () => document.getElementById('caja')
const barra = () => document.querySelector('[role="toolbar"]')
const botonEd = (nombre) => barra().querySelector(`button[aria-label="${nombre}"]`)
const ventana = () => document.querySelector('[aria-modal="true"]')
const boton = (texto, dentro = document) => [...dentro.querySelectorAll('button')].find((b) => b.textContent.trim() === texto)

/** Elige un texto de la caja (como el ratón). */
function elegir(aguja) {
  const c = cajaEd()
  const w = document.createTreeWalker(c, 4)
  let t
  while ((t = w.nextNode()) && !t.nodeValue.includes(aguja));
  if (!t) throw new Error(`No está «${aguja}»`)
  const i = t.nodeValue.indexOf(aguja)
  const r = document.createRange()
  r.setStart(t, i)
  r.setEnd(t, i + aguja.length)
  c.focus()
  const s = document.getSelection()
  s.removeAllRanges()
  s.addRange(r)
}
function cursorAlFinal() {
  const c = cajaEd()
  const r = document.createRange()
  r.selectNodeContents(c.lastElementChild)
  r.collapse(false)
  c.focus()
  document.getSelection().removeAllRanges()
  document.getSelection().addRange(r)
}
async function tecla(key, { ctrl = false, shift = false, en = document.activeElement } = {}) {
  let ev
  await act(async () => {
    ev = new window.KeyboardEvent('keydown', { key, ctrlKey: ctrl, shiftKey: shift, bubbles: true, cancelable: true })
    en.dispatchEvent(ev)
  })
  return ev
}
async function clic(el) {
  await act(async () => {
    el.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }))
  })
}
/** Escribe como el navegador: cambia la caja y lanza «input». */
async function escribir(fn) {
  await act(async () => {
    fn(cajaEd())
    cajaEd().dispatchEvent(new window.Event('input', { bubbles: true }))
  })
}
async function pegar(datos) {
  let ev
  await act(async () => {
    ev = new window.Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(ev, 'clipboardData', { value: { getData: (t) => (t === 'text/html' ? datos.html ?? '' : datos.texto ?? '') } })
    cajaEd().dispatchEvent(ev)
  })
  return ev
}
async function valorDe(control, v) {
  const proto = control.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(control, v)
    control.dispatchEvent(new window.Event(control.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  })
}
const dormir = (ms) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })

describe('la barra de herramientas', () => {
  it('«rico»: toolbar con nombre, que controla la caja; Negrita, Cursiva y Enlace con su estado', async () => {
    await montar()
    expect(barra().getAttribute('aria-label')).toBe('Formato de «Párrafos»')
    expect(barra().getAttribute('aria-controls')).toBe('caja')
    const bs = [...barra().querySelectorAll('button')]
    expect(bs.map((b) => b.getAttribute('aria-label'))).toEqual(['Negrita', 'Cursiva', 'Enlace'])
    expect(bs.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false'])
    expect(bs.map((b) => b.title)).toEqual(['Negrita (Ctrl+B)', 'Cursiva (Ctrl+I)', 'Enlace (Ctrl+K)'])
    expect(bs.every((b) => b.type === 'button' && b.classList.contains('op-boton'))).toBe(true)
  })

  it('«rico_largo»: además títulos, listas, cita, salto de línea e imagen; Legal: «Marcador»', async () => {
    await montar('<p>x</p>', { perfil: 'rico_largo', marcadores: true })
    expect([...barra().querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))).toEqual([
      'Negrita', 'Cursiva', 'Enlace', 'Título (H2)', 'Subtítulo (H3)', 'Lista con viñetas', 'Lista numerada', 'Cita', 'Salto de línea', 'Imagen', 'Insertar marcador',
    ])
    expect(botonEd('Insertar marcador').getAttribute('aria-haspopup')).toBe('menu')
  })

  it('un solo botón en el orden del Tab; flechas, Inicio y Fin para moverse (y vuelta al principio)', async () => {
    await montar('<p>x</p>', { perfil: 'rico_largo' })
    const bs = () => [...barra().querySelectorAll('button')]
    expect(bs().filter((b) => b.tabIndex === 0)).toHaveLength(1)
    await act(async () => bs()[0].focus())
    await tecla('ArrowRight')
    expect(document.activeElement.getAttribute('aria-label')).toBe('Cursiva')
    expect(bs()[1].tabIndex).toBe(0)
    expect(bs()[0].tabIndex).toBe(-1)
    await tecla('End')
    expect(document.activeElement.getAttribute('aria-label')).toBe('Imagen')
    await tecla('ArrowRight')
    expect(document.activeElement.getAttribute('aria-label')).toBe('Negrita')
    await tecla('ArrowLeft')
    expect(document.activeElement.getAttribute('aria-label')).toBe('Imagen')
    await tecla('Home')
    expect(document.activeElement.getAttribute('aria-label')).toBe('Negrita')
  })

  it('la caja es un textbox de varias líneas con su etiqueta', async () => {
    await montar()
    const c = cajaEd()
    expect(c.getAttribute('role')).toBe('textbox')
    expect(c.getAttribute('aria-multiline')).toBe('true')
    expect(c.getAttribute('aria-labelledby')).toBe('etq')
    expect(c.getAttribute('contenteditable')).toBe('true')
    expect(c.innerHTML).toBe('<p>Hola mundo</p>')
  })
})

describe('órdenes, escribir y deshacer', () => {
  it('Ctrl+B pone negrita, es un paso de deshacer y el botón queda pulsado', async () => {
    await montar()
    elegir('Hola')
    const ev = await tecla('b', { ctrl: true, en: cajaEd() })
    expect(ev.defaultPrevented).toBe(true)
    expect(cambios.at(-1)).toEqual(['<p><strong>Hola</strong> mundo</p>', { etiqueta: 'Negrita', paso: true }])
    expect(botonEd('Negrita').getAttribute('aria-pressed')).toBe('true')
    await tecla('i', { ctrl: true, en: cajaEd() })
    expect(cambios.at(-1)).toEqual(['<p><em><strong>Hola</strong></em> mundo</p>', { etiqueta: 'Cursiva', paso: true }])
    expect(botonEd('Cursiva').getAttribute('aria-pressed')).toBe('true')
  })

  it('con el botón (el clic no se lleva el foco de la caja)', async () => {
    await montar()
    elegir('mundo')
    const md = new window.MouseEvent('mousedown', { bubbles: true, cancelable: true })
    botonEd('Negrita').dispatchEvent(md)
    expect(md.defaultPrevented).toBe(true)
    await clic(botonEd('Negrita'))
    expect(cambios.at(-1)[0]).toBe('<p>Hola <strong>mundo</strong></p>')
  })

  it('escribir avisa con el HTML saneado y sin «paso» (cada pausa es un paso del historial de la pantalla)', async () => {
    await montar()
    await escribir((c) => { c.querySelector('p').append(' nuevo <span style="color:red">rojo</span>') })
    expect(cambios.at(-1)).toEqual(['<p>Hola mundo nuevo &lt;span style="color:red"&gt;rojo&lt;/span&gt;</p>', undefined])
    await escribir((c) => { c.querySelector('p').innerHTML = 'Hola <font color="red">mundo</font>' })
    expect(cambios.at(-1)[0]).toBe('<p>Hola mundo</p>')
  })

  it('un cambio que llega de fuera (deshacer, recargar) se pinta en la caja; lo propio no la vuelve a pintar', async () => {
    const fuera = await montar()
    const p = cajaEd().querySelector('p')
    await escribir((c) => { c.querySelector('p').append('!') })
    expect(cajaEd().querySelector('p')).toBe(p) // el mismo nodo: el cursor no salta
    await act(async () => fuera.poner('<p>Otro <em>texto</em></p>'))
    expect(cajaEd().innerHTML).toBe('<p>Otro <em>texto</em></p>')
  })

  it('Ctrl+Z y Ctrl+Y nunca usan el deshacer del navegador (lo hace el editor)', async () => {
    await montar()
    cursorAlFinal()
    expect((await tecla('z', { ctrl: true, en: cajaEd() })).defaultPrevented).toBe(true)
    expect((await tecla('y', { ctrl: true, en: cajaEd() })).defaultPrevented).toBe(true)
    expect((await tecla('u', { ctrl: true, en: cajaEd() })).defaultPrevented).toBe(true) // subrayado: no
  })

  it('formatos que no se admiten (subrayado, colores…) no se aplican', async () => {
    await montar()
    for (const inputType of ['formatUnderline', 'formatFontColor', 'formatStrikeThrough']) {
      const ev = new window.Event('beforeinput', { bubbles: true, cancelable: true })
      Object.defineProperty(ev, 'inputType', { value: inputType })
      await act(async () => cajaEd().dispatchEvent(ev))
      expect(ev.defaultPrevented, inputType).toBe(true)
    }
  })

  it('en Legal (pantallas con Guardar) la caja lleva su propio historial: Ctrl+Z y Ctrl+Mayús+Z', async () => {
    await montar('<p>Hola</p>', { historialPropio: true })
    elegir('Hola')
    await tecla('b', { ctrl: true, en: cajaEd() })
    expect(cajaEd().innerHTML).toBe('<p><strong>Hola</strong></p>')
    await tecla('z', { ctrl: true, en: cajaEd() })
    expect(cajaEd().innerHTML).toBe('<p>Hola</p>')
    expect(cambios.at(-1)[0]).toBe('<p>Hola</p>')
    await tecla('z', { ctrl: true, shift: true, en: cajaEd() })
    expect(cajaEd().innerHTML).toBe('<p><strong>Hola</strong></p>')
  })
})

describe('pegar', () => {
  it('se limpia al momento con el saneador y avisa de las imágenes quitadas', async () => {
    await montar('<p>Hola</p>', { perfil: 'rico_largo' })
    cursorAlFinal()
    const ev = await pegar({ html: '<p style="font-family:Comic Sans"><b>Word</b> <img src="https://otra.web/x.png"><script>alert(1)</script></p><h1>Título</h1>' })
    expect(ev.defaultPrevented).toBe(true)
    expect(cambios.at(-1)).toEqual(['<p>Hola</p><p><strong>Word</strong></p><h2>Título</h2>', { etiqueta: 'Pegar', paso: true }])
    expect(document.querySelector('.op-et__aviso').textContent).toMatch(/Se ha quitado una imagen de lo pegado\. Súbela con el botón Imagen/)
    expect(cajaEd().getAttribute('aria-describedby')).toContain(document.querySelector('.op-et__aviso').id)
  })

  it('texto sin formato en un campo «rico»', async () => {
    await montar('<p>Hola</p>')
    cursorAlFinal()
    await pegar({ texto: ' y <adiós>' })
    expect(cambios.at(-1)[0]).toBe('<p>Hola y &lt;adiós&gt;</p>')
  })
})

describe('la ventana del enlace', () => {
  it('Ctrl+K abre «Poner un enlace» con el foco dentro; Esc la cierra sin cambiar nada', async () => {
    await montar()
    elegir('mundo')
    await tecla('k', { ctrl: true, en: cajaEd() })
    expect(ventana()).not.toBeNull()
    expect(ventana().textContent).toContain('Poner un enlace')
    expect(ventana().contains(document.activeElement)).toBe(true)
    await tecla('Escape')
    expect(ventana()).toBeNull()
    expect(cambios).toEqual([])
  })

  it('a una página de la web: se guarda por id (pagina:<id>); sin elegir página, error junto al campo', async () => {
    await montar()
    elegir('mundo')
    await clic(botonEd('Enlace'))
    await clic(boton('Poner el enlace', ventana()))
    const select = ventana().querySelector('select')
    expect(select.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(select.getAttribute('aria-describedby')).textContent).toBe('Elige una página.')
    await valorDe(select, 'pag_retail')
    await clic(boton('Poner el enlace', ventana()))
    await dormir(5)
    expect(ventana()).toBeNull()
    expect(cambios.at(-1)).toEqual(['<p>Hola <a href="pagina:pag_retail">mundo</a></p>', { etiqueta: 'Enlace', paso: true }])
    expect(document.activeElement).toBe(cajaEd())
  })

  it('a una dirección web: solo https:// (con su error); sin texto elegido, pide el texto del enlace', async () => {
    await montar()
    cursorAlFinal()
    await clic(botonEd('Enlace'))
    const radio = [...ventana().querySelectorAll('input[type="radio"]')].find((r) => r.value === 'url')
    await act(async () => { radio.click() })
    const url = ventana().querySelector('input[type="url"]')
    await valorDe(url, 'http://ejemplo.com')
    await clic(boton('Poner el enlace', ventana()))
    expect(url.getAttribute('aria-invalid')).toBe('true')
    expect(ventana().querySelector('[role="alert"]').textContent).toMatch(/https:\/\//)
    await valorDe(url, 'https://ejemplo.com')
    await clic(boton('Poner el enlace', ventana()))
    expect(ventana().querySelector('[role="alert"]').textContent).toMatch(/texto que se verá/)
    await valorDe(ventana().querySelector('input[type="text"]'), 'su web')
    await clic(boton('Poner el enlace', ventana()))
    await dormir(5)
    expect(cambios.at(-1)[0]).toBe('<p>Hola mundo<a href="https://ejemplo.com" rel="noopener noreferrer" target="_blank">su web</a></p>')
  })

  it('correo y teléfono', async () => {
    await montar()
    for (const [tipo, valor, href] of [['correo', 'hola@outstandesign.com', 'mailto:hola@outstandesign.com'], ['telefono', '+34 600 000 000', 'tel:+34600000000']]) {
      elegir(tipo === 'correo' ? 'Hola' : 'mundo')
      await tecla('k', { ctrl: true, en: cajaEd() })
      const radio = [...ventana().querySelectorAll('input[type="radio"]')].find((r) => r.value === tipo)
      await act(async () => { radio.click() })
      await valorDe(ventana().querySelector('input.op-entrada'), valor)
      await clic(boton('Poner el enlace', ventana()))
      await dormir(5)
      expect(cajaEd().innerHTML).toContain(`href="${href}"`)
    }
  })

  it('con el cursor en un enlace: «Editar el enlace», dice a dónde lleva, y «Quitar el enlace»', async () => {
    await montar('<p>Ver <a href="pagina:pag_retail">retail</a> ya</p>')
    elegir('reta')
    expect(botonEd('Enlace').getAttribute('aria-pressed')).toBe('false') // aún sin leer la selección
    await tecla('k', { ctrl: true, en: cajaEd() })
    expect(ventana().textContent).toContain('Editar el enlace')
    expect(ventana().textContent).toContain('Ahora lleva a: Retail (/retail)')
    expect(ventana().querySelector('select').value).toBe('pag_retail')
    await valorDe(ventana().querySelector('select'), 'pag_contacto')
    await clic(boton('Guardar el enlace', ventana()))
    await dormir(5)
    expect(cambios.at(-1)).toEqual(['<p>Ver <a href="pagina:pag_contacto">retail</a> ya</p>', { etiqueta: 'Cambiar enlace', paso: true }])
    elegir('reta')
    await tecla('k', { ctrl: true, en: cajaEd() })
    await clic(boton('Quitar el enlace', ventana()))
    await dormir(5)
    expect(cambios.at(-1)).toEqual(['<p>Ver retail ya</p>', { etiqueta: 'Quitar enlace', paso: true }])
  })
})

describe('marcadores de Legal', () => {
  it('se ven como fichas que no se pueden editar; se guardan como {{texto}}', async () => {
    await montar('<p>Titulares: {{titulares}}</p>', { perfil: 'rico_largo', marcadores: true })
    const ficha = cajaEd().querySelector('[data-marcador="titulares"]')
    expect(ficha.getAttribute('contenteditable')).toBe('false')
    expect(ficha.textContent).toBe('Titulares')
  })

  it('el botón abre un menú (flechas, Esc vuelve al botón) e inserta la ficha donde estaba el cursor', async () => {
    await montar('<p>Escríbenos a </p>', { perfil: 'rico_largo', marcadores: true })
    cursorAlFinal()
    await clic(botonEd('Insertar marcador'))
    const menu = document.querySelector('[role="menu"]')
    expect(botonEd('Insertar marcador').getAttribute('aria-expanded')).toBe('true')
    const items = [...menu.querySelectorAll('[role="menuitem"]')]
    expect(items.map((i) => i.querySelector('.op-ficha').textContent)).toEqual(['Titulares', 'Correo de privacidad', 'Tabla de cookies', 'Fecha de actualización'])
    expect(document.activeElement).toBe(items[0])
    await tecla('ArrowDown')
    expect(document.activeElement).toBe(items[1])
    await tecla('ArrowUp'); await tecla('ArrowUp')
    expect(document.activeElement).toBe(items[3])
    await tecla('Escape')
    expect(document.querySelector('[role="menu"]')).toBeNull()
    expect(document.activeElement).toBe(botonEd('Insertar marcador'))
    await clic(botonEd('Insertar marcador'))
    await clic(document.querySelectorAll('[role="menuitem"]')[1])
    expect(cambios.at(-1)).toEqual(['<p>Escríbenos a {{correo}}</p>', { etiqueta: 'Marcador «Correo de privacidad»', paso: true }])
    expect(cajaEd().querySelector('[data-marcador="correo"]')).not.toBeNull()
  })
})

describe('en el formulario', () => {
  it('cada texto con formato usa el editor (sin caja de HTML) y, al traducir, enseña el español con su formato', async () => {
    await act(async () => {
      raiz = createRoot(document.getElementById('raiz'))
      raiz.render(
        <ContextoPanel.Provider value={{ idioma: 'en', cliente: {} }}>
          <div className="op-panel">
            <Formulario campos={{ texto: rico({ etiqueta: 'Párrafos', obligatorio: true }), cuerpo: ricoLargo({ etiqueta: 'Texto' }) }}
              valor={{ texto: { es: '<p><strong>Hola</strong> <a href="pagina:pag_retail">mundo</a></p>' } }} alCambiar={(v) => cambios.push(v)} />
          </div>
        </ContextoPanel.Provider>,
      )
    })
    expect(document.querySelectorAll('textarea')).toHaveLength(0)
    const cajas = document.querySelectorAll('.op-et__caja')
    expect(cajas).toHaveLength(2)
    const etq = document.getElementById(cajas[0].getAttribute('aria-labelledby'))
    expect(etq.textContent).toBe('Párrafos *EN')
    const ref = document.querySelector('.op-referencia--rica')
    expect(ref.querySelector('strong').textContent).toBe('Hola')
    expect(ref.querySelector('a')).toBeNull() // sin enlaces que lleven a ningún sitio
    expect(ref.textContent).toContain('sin traducir: se verá el español')
    expect(cajas[0].getAttribute('data-placeholder')).toBe('Escribe aquí la traducción…')
    // Lo escrito se guarda en inglés.
    cajas[0].querySelector('p').textContent = 'Hello'
    await act(async () => cajas[0].dispatchEvent(new window.Event('input', { bubbles: true })))
    expect(cambios.at(-1).texto).toEqual({ es: '<p><strong>Hola</strong> <a href="pagina:pag_retail">mundo</a></p>', en: '<p>Hello</p>' })
  })
})

describe('las órdenes conservan el texto', () => {
  it('poner y quitar todo vuelve exactamente al principio', () => {
    document.body.innerHTML = '<div id="c"><p>Uno <em>dos</em> tres</p><p>cuatro</p></div>'
    const c = document.getElementById('c')
    const antes = c.innerHTML
    const todo = () => dom.rangoDe(c, { ini: 0, fin: 20 })
    for (const [fn, arg] of [[dom.alternarEnLinea, 'strong'], [dom.ponerBloque, 'h2'], [dom.alternarLista, 'ol'], [dom.ponerBloque, 'blockquote']]) {
      fn(c, todo(), arg)
      fn(c, todo(), arg)
    }
    expect(c.innerHTML).toBe(antes)
  })
})

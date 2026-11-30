// Ventana «Cambiar imagen» y su encuadre (§3.10; fase 3, parte 3) en un
// navegador simulado (happy-dom):
//  - paso 1: la biblioteca con buscador, elegir otra foto y subir una nueva ahí mismo;
//  - paso 2: el punto focal (arrastrando y con las flechas), el zoom, «Volver al
//    centro y 100 %» y las vistas de escritorio y móvil con la proporción real;
//  - «Imagen decorativa», el texto alternativo con «Editar en Medios» y «Quitar»;
//  - cada cambio es UN paso (al soltar), Cancelar vuelve a como estaba, y la
//    ventana sigue el anexo B.2 (foco dentro, Esc cierra, el foco vuelve);
//  - en el editor de página: desde el formulario y con un clic en la foto de la
//    vista previa, con guardado automático y deshacer.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, useCallback, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ContextoPanel } from '../../src/admin/contexto.js'
import { leerRuta } from '../../src/admin/rutas.js'
import { construirSitio } from '../../src/shared/sitio.js'
import { proporcionesDe } from '../../src/shared/encuadre.js'
import { filasSeed } from '../ayuda/sitio-seed.js'
import { readFileSync } from 'node:fs'
import { conTurnoTuyo } from '../ayuda/turno-de-prueba.js'

vi.mock('../../src/admin/medios/preparar.js', () => ({
  prepararArchivo: vi.fn(async (file, { alPaso }) => {
    if (file.name.endsWith('.pdf')) throw new Error('No es una imagen. Sube fotos en JPEG, PNG o WebP, o logos en SVG.')
    alPaso({ hecho: 0, total: 1 })
    return { datos: { title: file.name.replace(/\.[a-z]+$/, ''), width: 2400, height: 1600, dominant_color: '#8c7a62' }, archivos: [{ campo: 'w480', blob: new Blob(['x'], { type: 'image/webp' }), nombre: '480.webp' }], avisos: [], formato: 'WEBP' }
  }),
}))

const { default: CambiarImagen } = await import('../../src/admin/componentes/CambiarImagen.jsx')
const { default: EditorPagina } = await import('../../src/admin/pantallas/EditorPagina.jsx')

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const variantes = (id, anchos) => anchos.map((w) => ({ w, key: `media/${id}/${w}.webp`, bytes: 1000 }))
const medio = (id, extra = {}) => ({
  id, kind: 'image', width: 1500, height: 1000, variants: variantes(id, [480, 960, 1440]), alt: {}, title: id, dominant_color: '#8c7a62', usos: 0, ...extra,
})
const MEDIOS = () => [
  medio('natura', { title: 'stand-natura-sens', alt: { es: 'Stand de Natura Sens', en: 'Natura Sens booth' }, usos: 2 }),
  medio('oasis', { title: 'stand-oasis-climatico', alt: { es: 'Stand con jardín vertical' } }),
  medio('bici', { title: 'bici-necesito-suiza' }),
  medio('logo', { title: 'logo-lima', kind: 'svg', width: 300, height: 80, variants: [{ w: 300, key: 'media/logo/logo.svg', bytes: 900 }], alt: { es: 'Outstand' } }),
]
const GALERIA = { tipo: 'imagen', etiqueta: 'Imagen', obligatorio: true }

let raiz
let cambios
let cerrada
let cliente
let referencias

/** La ventana abierta desde un botón, con el valor en un estado (como el formulario). */
function Arnes({ campo, inicial, proporciones, donde, pausaTeclas = 30 }) {
  const [valor, setValor] = useState(inicial)
  const [abierta, setAbierta] = useState(false)
  const contexto = useMemo(() => ({ cliente, idioma: 'es', navegar: () => {}, registrarSalida: () => {}, nombres: {}, yo: { email: 'dev@outstand.local' } }), [])
  return (
    <ContextoPanel.Provider value={contexto}>
      <div className="op-panel">
        <button type="button" id="abrir" onClick={() => setAbierta(true)}>Cambiar imagen</button>
        <output id="valor">{JSON.stringify(valor ?? null)}</output>
        {abierta ? (
          <CambiarImagen campo={campo} valor={valor} proporciones={proporciones} donde={donde} referencias={referencias} idioma="es" pausaTeclas={pausaTeclas}
            alCambiar={(v, o) => { cambios.push({ v, o }); setValor(v) }}
            alCerrar={() => { cerrada++; setAbierta(false) }} />
        ) : null}
      </div>
    </ContextoPanel.Provider>
  )
}

const $ = (s) => document.querySelector(s)
const $$ = (s) => [...document.querySelectorAll(s)]
const boton = (texto, dentro = document) => [...dentro.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(texto))
const valor = () => JSON.parse($('#valor').textContent)
const fotos = () => $$('.op-cambiar__foto:not(.op-cambiar__subir)').map((b) => b.title)
async function clic(el) { await act(async () => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })) }) }
async function escribir(el, v) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, v)
    el.dispatchEvent(new window.Event('input', { bubbles: true }))
  })
}
async function tecla(el, key, { shift = false, arriba = true } = {}) {
  await act(async () => { el.dispatchEvent(new window.KeyboardEvent('keydown', { key, shiftKey: shift, bubbles: true, cancelable: true })) })
  if (arriba) await act(async () => { el.dispatchEvent(new window.KeyboardEvent('keyup', { key, shiftKey: shift, bubbles: true, cancelable: true })) })
}
const puntero = (el, tipo, x, y) => act(async () => { el.dispatchEvent(new window.PointerEvent(tipo, { bubbles: true, cancelable: true, button: 0, pointerId: 1, clientX: x, clientY: y })) })
const dormir = (ms) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
/** Espera por tiempo (Date.now, no por vueltas) hasta que se cumpla la condición. */
async function esperarHasta(condicion, ms = 3000) {
  const fin = Date.now() + ms
  while (!condicion()) {
    if (Date.now() > fin) throw new Error('No ha llegado a tiempo')
    await dormir(20)
  }
}

async function abrir({ campo = GALERIA, inicial = { media: 'natura', x: 50, y: 50, zoom: 1, decorativa: false }, proporciones = proporcionesDe({ tipo: 'galeria', design: { columnas: 3, proporcion: 'libre' } }), donde = 'Stands › 2. Galería › Imagen 1 de 3', pausaTeclas } = {}) {
  await act(async () => {
    raiz = createRoot(document.getElementById('raiz'))
    raiz.render(<Arnes campo={campo} inicial={inicial} proporciones={proporciones} donde={donde} pausaTeclas={pausaTeclas} />)
  })
  $('#abrir').focus()
  await clic($('#abrir'))
}

beforeEach(() => {
  document.body.innerHTML = '<div id="raiz"></div>'
  cambios = []
  cerrada = 0
  const medios = MEDIOS()
  cliente = {
    subir: vi.fn(async (ruta, form) => {
      const datos = JSON.parse(form.get('datos'))
      const nuevo = medio('nueva', { title: datos.title, width: datos.width, height: datos.height })
      return { ok: true, medio: nuevo }
    }),
  }
  referencias = { paginas: [], medios, anadirMedio: vi.fn((m) => medios.unshift(m)), recargarMedios: vi.fn() }
})
afterEach(async () => {
  if (raiz) await act(async () => raiz.unmount())
  raiz = null
})

describe('La ventana (anexo B.2)', () => {
  it('título, dónde está la imagen, el foco en el buscador y la foto actual marcada', async () => {
    await abrir()
    const v = $('[role="dialog"]')
    expect(v.getAttribute('aria-modal')).toBe('true')
    expect($('.op-modal__titulo').textContent).toBe('Cambiar imagen')
    expect($('.op-modal__subtitulo').textContent).toBe('Stands › 2. Galería › Imagen 1 de 3')
    expect(v.getAttribute('aria-describedby')).toBe($('.op-modal__subtitulo').id)
    expect(document.activeElement).toBe($('input[type="search"]'))
    expect(fotos()).toEqual(['stand-natura-sens', 'stand-oasis-climatico', 'bici-necesito-suiza', 'logo-lima'])
    expect($('.op-cambiar__foto[aria-pressed="true"]').title).toBe('stand-natura-sens')
  })
  it('Tab no sale de la ventana; Esc la cierra y el foco vuelve al botón que la abrió', async () => {
    await abrir()
    const enfocables = $$('[role="dialog"] button:not([disabled]), [role="dialog"] input:not([disabled]):not([tabindex="-1"]), [role="dialog"] a[href]')
    enfocables.at(-1).focus()
    await act(async () => { document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })) })
    expect($('[role="dialog"]').contains(document.activeElement)).toBe(true)
    await act(async () => { document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) })
    expect($('[role="dialog"]')).toBeNull()
    expect(cerrada).toBe(1)
    expect(document.activeElement).toBe($('#abrir'))
    expect(cambios).toEqual([]) // cerrar sin tocar nada no cambia nada
  })
})

describe('Paso 1: elegir o subir una foto', () => {
  it('busca por el nombre y por el texto alternativo de cualquier idioma, sin tildes ni mayúsculas', async () => {
    await abrir()
    await escribir($('input[type="search"]'), 'BOOTH')
    expect(fotos()).toEqual(['stand-natura-sens'])
    await escribir($('input[type="search"]'), 'jardín')
    expect(fotos()).toEqual(['stand-oasis-climatico'])
    await escribir($('input[type="search"]'), 'nada')
    expect(fotos()).toEqual([])
    expect($('.op-vacio').textContent).toMatch(/Ninguna foto con «nada»/)
  })
  it('elegir otra foto es un paso: encuadre al centro y al 100 %, «decorativa» se conserva', async () => {
    await abrir({ inicial: { media: 'natura', x: 20, y: 70, zoom: 1.5, decorativa: true } })
    await clic(boton('', $$('.op-cambiar__foto').find((b) => b.title === 'bici-necesito-suiza').parentElement))
    expect(cambios).toEqual([{ v: { media: 'bici', x: 50, y: 50, zoom: 1, decorativa: true }, o: { etiqueta: 'Cambiar imagen', paso: true } }])
    expect($('.op-cambiar__foto[aria-pressed="true"]').title).toBe('bici-necesito-suiza')
  })
  it('subir una nueva ahí mismo (con el botón): se sube con la cola de Medios, entra en la biblioteca y se elige', async () => {
    await abrir()
    const input = $('.op-modal--imagen input[type="file"]')
    expect(input.getAttribute('accept')).toMatch(/image\/webp/)
    const archivo = new File(['x'], 'stand-nuevo.jpg', { type: 'image/jpeg' })
    Object.defineProperty(input, 'files', { value: [archivo], configurable: true })
    await act(async () => { input.dispatchEvent(new window.Event('change', { bubbles: true })) })
    for (let i = 0; i < 50 && !cambios.length; i++) await dormir(5)
    expect(cliente.subir).toHaveBeenCalledTimes(1)
    expect(cliente.subir.mock.calls[0][0]).toBe('/media')
    expect(referencias.anadirMedio).toHaveBeenCalledWith(expect.objectContaining({ id: 'nueva', title: 'stand-nuevo' }))
    expect(cambios.at(-1)).toEqual({ v: { media: 'nueva', x: 50, y: 50, zoom: 1, decorativa: false }, o: { etiqueta: 'Cambiar imagen', paso: true } })
    expect($('.op-cambiar__subida').textContent).toMatch(/stand-nuevo\.jpg.*Lista/)
  })
  it('soltar varias a la vez: se suben de una en una y solo la primera que queda lista se elige; un error no para las demás', async () => {
    await abrir()
    const dialogo = $('[role="dialog"]')
    const archivos = [new File(['x'], 'plano.pdf', { type: 'application/pdf' }), new File(['x'], 'uno.jpg', { type: 'image/jpeg' }), new File(['x'], 'dos.jpg', { type: 'image/jpeg' })]
    const dt = { types: ['Files'], files: archivos }
    await act(async () => {
      const ev = new window.Event('dragenter', { bubbles: true, cancelable: true })
      ev.dataTransfer = dt
      dialogo.dispatchEvent(ev)
    })
    expect($('.op-cambiar__soltar').textContent).toBe('Suelta la foto para subirla')
    await act(async () => {
      const ev = new window.Event('drop', { bubbles: true, cancelable: true })
      ev.dataTransfer = dt
      dialogo.dispatchEvent(ev)
    })
    for (let i = 0; i < 80 && $$('.op-cambiar__subida--lista, .op-cambiar__subida--error').length < 3; i++) await dormir(5)
    expect($$('.op-cambiar__subida').map((li) => li.className.split('--')[1])).toEqual(['error', 'lista', 'lista'])
    expect($('.op-cambiar__subida--error').textContent).toMatch(/No es una imagen/)
    expect(cliente.subir).toHaveBeenCalledTimes(2)
    expect(cambios.filter((c) => c.o.etiqueta === 'Cambiar imagen')).toHaveLength(1)
  })
})

describe('Paso 2: encuadre', () => {
  it('arrastrar el punto focal: la ventana lo sigue y al soltar es UN paso', async () => {
    await abrir()
    const lienzo = $('.op-cambiar__lienzo')
    lienzo.getBoundingClientRect = () => ({ left: 100, top: 100, width: 400, height: 200, right: 500, bottom: 300, x: 100, y: 100 })
    await puntero(lienzo, 'pointerdown', 300, 200)
    await puntero(lienzo, 'pointermove', 340, 180)
    await puntero(lienzo, 'pointermove', 380, 170)
    expect($('.op-cambiar__foco').style.left).toBe('70%')
    expect(cambios).toEqual([]) // mientras se arrastra, solo cambia la ventana
    await puntero(lienzo, 'pointerup', 380, 170)
    expect(cambios).toEqual([{ v: { media: 'natura', x: 70, y: 35, zoom: 1, decorativa: false }, o: { etiqueta: 'Mover el punto focal', paso: true } }])
    expect($('.op-cambiar__foco').getAttribute('aria-label')).toMatch(/^Punto focal: 70 % horizontal, 35 % vertical/)
  })
  it('con el teclado: las flechas mueven el punto (Mayús, de 10 en 10); las pulsaciones seguidas son UN paso', async () => {
    // Pausa larga (400 ms): en Windows, con todas las pruebas a la vez, entre dos
    // pulsaciones pueden pasar más de 40 ms y el paso se cerraba antes de tiempo.
    const PAUSA = 400
    await abrir({ pausaTeclas: PAUSA })
    const foco = $('.op-cambiar__foco')
    await tecla(foco, 'ArrowRight')
    await tecla(foco, 'ArrowRight')
    await tecla(foco, 'ArrowRight')
    expect(cambios).toEqual([]) // sigue pulsando: todavía no hay paso
    expect($('.op-cambiar__foco').style.left).toBe('53%')
    await esperarHasta(() => cambios.length === 1)
    expect(cambios).toEqual([{ v: { media: 'natura', x: 53, y: 50, zoom: 1, decorativa: false }, o: { etiqueta: 'Mover el punto focal', paso: true } }])
    await tecla(foco, 'ArrowDown', { shift: true })
    await esperarHasta(() => cambios.length === 2)
    expect(cambios.at(-1).v).toMatchObject({ x: 53, y: 60 })
    await tecla(foco, '+')
    await esperarHasta(() => cambios.length === 3)
    expect(cambios.at(-1).v.zoom).toBe(1.05)
    expect(cambios.at(-1).o.etiqueta).toBe('Cambiar el zoom')
    await tecla(foco, 'Home')
    // Al salir del punto (Tab), el paso se cierra ya, sin esperar.
    await act(async () => { foco.dispatchEvent(new window.FocusEvent('blur', { bubbles: false })); foco.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true })) })
    expect(cambios.at(-1).v).toMatchObject({ x: 50, y: 50, zoom: 1.05 })
    expect(cambios).toHaveLength(4)
  })
  it('un paso a medias con las flechas se cierra antes del siguiente (no se mezclan)', async () => {
    await abrir()
    await tecla($('.op-cambiar__foco'), 'ArrowLeft')
    await clic($('.op-cambiar__decorativa input'))
    expect(cambios.map((c) => c.o.etiqueta)).toEqual(['Mover el punto focal', 'Marcar como decorativa'])
    expect(cambios[0].v).toEqual({ media: 'natura', x: 49, y: 50, zoom: 1, decorativa: false })
    expect(cambios[1].v).toEqual({ media: 'natura', x: 49, y: 50, zoom: 1, decorativa: true })
  })
  it('el zoom va del 100 al 200 % de 5 en 5; es un paso al soltar el deslizador', async () => {
    await abrir()
    const zoom = $('.op-cambiar__zoom input[type="range"]')
    expect([zoom.min, zoom.max, zoom.step]).toEqual(['100', '200', '5'])
    expect($('label[for="' + zoom.id + '"]').textContent).toBe('Zoom')
    await escribir(zoom, '135')
    await escribir(zoom, '140')
    expect($('.op-cambiar__cifra').textContent).toBe('140 %')
    expect(cambios).toEqual([])
    await act(async () => { zoom.dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true })) })
    expect(cambios).toEqual([{ v: { media: 'natura', x: 50, y: 50, zoom: 1.4, decorativa: false }, o: { etiqueta: 'Cambiar el zoom', paso: true } }])
  })
  it('las dos vistas tienen la proporción real de la sección y el mismo encuadre que la web', async () => {
    await abrir({ inicial: { media: 'natura', x: 72, y: 35, zoom: 1.4 } })
    const [esc, mov] = $$('.op-cambiar__muestra')
    expect(esc.querySelector('figcaption').textContent).toBe('Así se verá en escritorio · 3 columnas')
    expect(esc.querySelector('.op-cambiar__recorte').style.aspectRatio).toBe('444 / 400')
    expect(mov.querySelector('figcaption').textContent).toBe('En móvil · 4:3')
    expect(mov.querySelector('.op-cambiar__recorte').style.aspectRatio).toBe('4 / 3')
    for (const img of [esc, mov].map((f) => f.querySelector('img'))) {
      expect(img.style.objectPosition).toBe('72% 35%')
      expect(img.style.transform).toBe('scale(1.4)')
      expect(img.style.transformOrigin).toBe('72% 35%')
    }
  })
  it('«Volver al centro y 100 %»: desactivado si ya lo está; si no, un paso', async () => {
    await abrir()
    expect(boton('↺ Volver al centro').disabled).toBe(true)
    await raizCon({ media: 'natura', x: 10, y: 80, zoom: 1.8 })
    await clic(boton('↺ Volver al centro'))
    expect(cambios.at(-1)).toEqual({ v: { media: 'natura', x: 50, y: 50, zoom: 1 }, o: { etiqueta: 'Volver al centro y 100 %', paso: true } })
  })
  it('los logos se ven enteros: sin punto focal ni zoom', async () => {
    await abrir({ campo: { tipo: 'imagen', etiqueta: 'Logo', encuadre: false }, inicial: { media: 'logo' }, proporciones: { recorta: false, nota: 'Los logos se ven siempre enteros: no tienen encuadre.' } })
    expect($('.op-cambiar__foco')).toBeNull()
    expect($('.op-cambiar__zoom')).toBeNull()
    expect($('.op-cambiar__entera').textContent).toMatch(/no tienen encuadre/)
  })
})

/** Vuelve a abrir la ventana con otro valor inicial. */
async function raizCon(inicial) {
  await act(async () => raiz.unmount())
  cambios = []
  await abrir({ inicial })
}

describe('Imagen decorativa y texto alternativo', () => {
  it('la casilla es un paso; con ella marcada no hace falta texto alternativo', async () => {
    await abrir()
    expect($('.op-cambiar__alt').textContent).toMatch(/«Stand de Natura Sens» · Editar en Medios/)
    const enlace = [...$('.op-cambiar__alt').querySelectorAll('a')].find((a) => a.textContent.startsWith('Editar en Medios'))
    expect(enlace.getAttribute('href')).toBe('/admin/medios?imagen=natura')
    expect(enlace.getAttribute('target')).toBe('_blank')
    const casilla = $('.op-cambiar__decorativa input')
    expect($('label[for="' + casilla.id + '"]').textContent).toMatch(/^Imagen decorativa/)
    await clic(casilla)
    expect(cambios).toEqual([{ v: { media: 'natura', x: 50, y: 50, zoom: 1, decorativa: true }, o: { etiqueta: 'Marcar como decorativa', paso: true } }])
    expect($('.op-cambiar__alt').textContent).toMatch(/No hace falta: en la web sale con alt=""/)
    await clic($('.op-cambiar__decorativa input'))
    expect(cambios.at(-1).o.etiqueta).toBe('Quitar «decorativa»')
  })
  it('sin texto alternativo y sin marcar como decorativa: aviso (§8.4)', async () => {
    await abrir({ inicial: { media: 'bici', x: 50, y: 50, zoom: 1 } })
    expect($('.op-cambiar__alt .op-aviso--ambar').textContent).toMatch(/no tiene texto alternativo.*márcala como decorativa/)
  })
  it('en las píldoras la foto es siempre decorativa: casilla marcada y desactivada', async () => {
    await abrir({ campo: { tipo: 'imagen', etiqueta: 'Imagen (decorativa)', decorativa: 'siempre' }, inicial: { media: 'bici' } })
    const casilla = $('.op-cambiar__decorativa input')
    expect(casilla.checked).toBe(true)
    expect(casilla.disabled).toBe(true)
    expect($('.op-cambiar__alt .op-aviso--ambar')).toBeNull()
  })
  it('al volver de Medios (otra pestaña), el texto alternativo se lee otra vez', async () => {
    await abrir()
    await act(async () => { window.dispatchEvent(new window.Event('focus')) })
    expect(referencias.recargarMedios).toHaveBeenCalled()
  })
})

describe('Quitar, Cancelar y Usar esta imagen', () => {
  it('«Quitar la imagen» solo si el campo no es obligatorio', async () => {
    await abrir()
    expect(boton('Quitar la imagen')).toBeUndefined()
    await act(async () => raiz.unmount())
    await abrir({ campo: { tipo: 'imagen', etiqueta: 'Imagen para compartir' } })
    await clic(boton('Quitar la imagen'))
    expect(cambios).toEqual([{ v: undefined, o: { etiqueta: 'Quitar imagen', paso: true } }])
    expect(valor()).toBeNull()
    expect($('[role="dialog"]')).toBeNull()
  })
  it('Cancelar devuelve el campo a como estaba al abrir (un paso) y cierra', async () => {
    await abrir()
    await clic(boton('', $$('.op-cambiar__foto').find((b) => b.title === 'bici-necesito-suiza').parentElement))
    await clic($('.op-cambiar__decorativa input'))
    await clic(boton('Cancelar'))
    expect(cambios.at(-1)).toEqual({ v: { media: 'natura', x: 50, y: 50, zoom: 1, decorativa: false }, o: { etiqueta: 'Cancelar el cambio de imagen', paso: true } })
    expect(valor()).toEqual({ media: 'natura', x: 50, y: 50, zoom: 1, decorativa: false })
    expect(cerrada).toBe(1)
  })
  it('«Usar esta imagen» cierra y se queda con lo que hay', async () => {
    await abrir()
    await clic(boton('', $$('.op-cambiar__foto').find((b) => b.title === 'stand-oasis-climatico').parentElement))
    await clic(boton('Usar esta imagen'))
    expect(valor()).toMatchObject({ media: 'oasis' })
    expect(cerrada).toBe(1)
    expect(document.activeElement).toBe($('#abrir'))
  })
  it('un campo sin imagen: «Elegir imagen», sin paso 2 y con «Cerrar»', async () => {
    await abrir({ campo: { tipo: 'imagen', etiqueta: 'Imagen para compartir' }, inicial: null })
    expect($('.op-modal__titulo').textContent).toBe('Elegir imagen')
    expect($('.op-cambiar__encuadre .op-vacio').textContent).toMatch(/Elige una foto/)
    expect(boton('Cerrar', $('.op-modal__pie'))).toBeTruthy()
  })
  it('un campo «medio» (logos y favicon de Marca): guarda solo el id', async () => {
    await abrir({ campo: { tipo: 'medio', etiqueta: 'Favicon' }, inicial: 'logo', proporciones: { recorta: false } })
    expect($('.op-cambiar__decorativa')).toBeNull()
    await clic(boton('', $$('.op-cambiar__foto').find((b) => b.title === 'bici-necesito-suiza').parentElement))
    expect(cambios).toEqual([{ v: 'bici', o: { etiqueta: 'Cambiar imagen', paso: true } }])
  })
})

describe('Accesible: tamaños y contraste', () => {
  const css = readFileSync('src/admin/admin.css', 'utf8')
  const regla = (sel) => css.match(new RegExp(`\\n${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? ''
  it('el punto focal, las fotos, el zoom y la cifra miden 44 px como mínimo', () => {
    expect(regla('.op-cambiar__foco')).toMatch(/width: 44px; height: 44px/)
    expect(regla('.op-cambiar__foto')).toMatch(/min-height: 44px/)
    expect(regla(".op-cambiar__zoom input[type='range']")).toMatch(/min-height: 44px/)
    expect(regla('.op-cambiar__cifra')).toMatch(/min-height: 44px/)
  })
  it('todos los botones de la ventana son botones de verdad con nombre', async () => {
    await abrir()
    for (const b of $$('[role="dialog"] button')) expect((b.getAttribute('aria-label') || b.textContent).trim(), b.outerHTML).not.toBe('')
  })
})

// ── En el editor de página ──────────────────────────────────────────
function crearApi() {
  const filas = filasSeed()
  let reloj = 0
  const nueva = () => `2026-11-28T10:00:${String(reloj++).padStart(2, '0')}.000Z`
  for (const x of [...filas.paginas, ...filas.secciones, ...filas.bloques]) { x.updated_at = nueva(); x.updated_by = null }
  const pagina = (id) => {
    const p = filas.paginas.find((x) => x.id === id)
    const secciones = filas.secciones.filter((s) => s.page_id === id).sort((a, b) => a.sort_order - b.sort_order)
    return structuredClone({ ...p, secciones })
  }
  const get = vi.fn(async (ruta) => {
    if (ruta === '/vista-previa') return { ok: true, sitio: construirSitio(structuredClone(filas)) }
    if (ruta === '/paginas') return { ok: true, paginas: structuredClone(filas.paginas) }
    if (ruta === '/media') return { ok: true, medios: structuredClone(filas.medios).map((m) => ({ ...m, usos: 1 })) }
    const m = ruta.match(/^\/paginas\/([a-z0-9_]+)$/)
    if (m) return { ok: true, pagina: pagina(m[1]) }
    throw new Error(`Ruta sin preparar: ${ruta}`)
  })
  const guardar = vi.fn(async (ruta, c, version) => {
    const m = ruta.match(/^\/secciones\/([a-z0-9_]+)$/)
    if (!m) throw new Error(`Guardado sin preparar: ${ruta}`)
    const s = filas.secciones.find((x) => x.id === m[1])
    if (s.updated_at !== version) throw new Error('409 inesperado')
    Object.assign(s, structuredClone(c), { updated_at: nueva() })
    return { ok: true, seccion: structuredClone(s) }
  })
  return { get, guardar, put: vi.fn(), post: vi.fn(), del: vi.fn(), subir: vi.fn(), filas }
}

function Editor({ api }) {
  const [ruta] = useState(() => leerRuta('/admin/paginas/pag_stands', '?seccion=pag_stands_s02'))
  const salida = useRef(null)
  const registrarSalida = useCallback((fn) => { salida.current = fn }, [])
  const contexto = useMemo(() => ({
    cliente: conTurnoTuyo(api), idioma: 'es', navegar: () => {}, ruta, registrarSalida, modulos: { blog: true, trabajos: true, newsletter: false },
    nombres: {}, yo: { email: 'dev@outstand.local' }, idiomas: [], setIdioma: () => {}, esperaGuardado: 30,
  }), [api, ruta, registrarSalida])
  return <ContextoPanel.Provider value={contexto}><div className="op-panel"><EditorPagina params={ruta.params} /></div></ContextoPanel.Provider>
}

describe('En el editor de página', () => {
  let api
  let medida
  const fotoGaleria = () => document.querySelector('.op-previa [data-seccion="pag_stands_s02"] img')
  const guardada = () => api.filas.secciones.find((s) => s.id === 'pag_stands_s02').content.imagenes[0].imagen
  async function montar() {
    api = crearApi()
    await act(async () => {
      raiz = createRoot(document.getElementById('raiz'))
      raiz.render(<Editor api={api} />)
    })
    for (let i = 0; i < 100 && !fotoGaleria(); i++) await dormir(10)
    for (let i = 0; i < 100 && !document.querySelector('.op-imagen__acciones'); i++) await dormir(10)
  }
  beforeEach(() => {
    // happy-dom no calcula medidas: las fotos de la vista previa miden 200 × 100.
    medida = vi.spyOn(window.Element.prototype, 'getBoundingClientRect').mockImplementation(function () {
      const foto = this.hasAttribute?.('data-os-imagen') || this.querySelector?.(':scope > [data-os-imagen]')
      return foto ? { top: 10, left: 10, bottom: 110, right: 210, width: 200, height: 100, x: 10, y: 10 } : { top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0, x: 0, y: 0 }
    })
  })
  afterEach(() => medida.mockRestore())

  it('desde el formulario: elegir otra foto se ve al momento en la vista previa, se guarda solo y se deshace', async () => {
    await montar()
    const otra = api.filas.medios.find((m) => m.id !== guardada().media && m.kind !== 'svg')
    const antes = structuredClone(guardada())
    const campo = document.querySelector('.op-imagen')
    expect(campo.textContent).toMatch(/Texto alternativo|Sin texto alternativo|Decorativa/)
    await clic(boton('Cambiar imagen y encuadre', campo))
    expect($('.op-modal__subtitulo').textContent).toBe('Stands › 2. Galería › Imagen 1 de 3')
    await clic(boton('', $$('.op-cambiar__foto').find((b) => b.title === otra.title).parentElement))
    expect(fotoGaleria().getAttribute('src')).toContain(`/media/${otra.id}/`)
    await clic(boton('Usar esta imagen'))
    for (let i = 0; i < 50 && guardada().media !== otra.id; i++) await dormir(10)
    expect(guardada()).toEqual({ media: otra.id, x: 50, y: 50, zoom: 1, decorativa: antes.decorativa === true })
    const deshacer = document.querySelector('button[aria-label^="Deshacer"]')
    expect(deshacer.getAttribute('aria-label')).toBe('Deshacer: Cambiar imagen en «2. Galería»')
    await clic(deshacer)
    expect(fotoGaleria().getAttribute('src')).toContain(`/media/${antes.media}/`)
    for (let i = 0; i < 50 && guardada().media !== antes.media; i++) await dormir(10)
    expect(guardada()).toEqual(antes)
  })

  it('con un clic en la foto de la vista previa: abre esa imagen y cada cambio de encuadre es un paso', async () => {
    await montar()
    for (let i = 0; i < 50 && !document.querySelector('.op-previa__imagen'); i++) await dormir(10)
    const sobre = $$('.op-previa__imagen')
    expect(sobre).toHaveLength(api.filas.secciones.find((s) => s.id === 'pag_stands_s02').content.imagenes.length)
    expect(sobre[1].getAttribute('aria-label')).toBe('Cambiar imagen 2 de 3')
    expect(sobre[1].textContent).toBe('Imagen · clic para cambiar')
    await clic(sobre[1])
    expect($('.op-modal__subtitulo').textContent).toBe('Stands › 2. Galería › Imagen 2 de 3')
    const foco = $('.op-cambiar__foco')
    await tecla(foco, 'ArrowLeft', { shift: true })
    await dormir(700)
    await tecla(foco, 'ArrowLeft', { shift: true })
    await dormir(700)
    const zoom = $('.op-cambiar__zoom input[type="range"]')
    await escribir(zoom, '150')
    await act(async () => { zoom.dispatchEvent(new window.KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true })) })
    await clic($('.op-cambiar__decorativa input'))
    // La vista previa (detrás) ya lo enseña.
    const img = $$('.op-previa [data-seccion="pag_stands_s02"] img')[1]
    expect(img.style.objectPosition).toBe('30% 50%')
    expect(img.style.transform).toBe('scale(1.5)')
    expect(img.getAttribute('alt')).toBe('')
    await act(async () => { document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) })
    expect($('.op-modal--imagen')).toBeNull()
    const segunda = () => api.filas.secciones.find((s) => s.id === 'pag_stands_s02').content.imagenes[1].imagen
    for (let i = 0; i < 50 && segunda().decorativa !== true; i++) await dormir(10)
    expect(segunda()).toMatchObject({ x: 30, y: 50, zoom: 1.5, decorativa: true })
    // Cuatro pasos (dos de las flechas, el zoom y la casilla): deshacer quita solo el último.
    const deshacer = () => document.querySelector('button[aria-label^="Deshacer"]')
    expect(deshacer().getAttribute('aria-label')).toBe('Deshacer: Marcar como decorativa en «2. Galería»')
    await clic(deshacer())
    expect(deshacer().getAttribute('aria-label')).toBe('Deshacer: Cambiar el zoom en «2. Galería»')
    expect($$('.op-previa [data-seccion="pag_stands_s02"] img')[1].getAttribute('alt')).not.toBe('')
    await clic(deshacer())
    expect($$('.op-previa [data-seccion="pag_stands_s02"] img')[1].style.transform).toBe('')
    await clic(deshacer())
    expect($$('.op-previa [data-seccion="pag_stands_s02"] img')[1].style.objectPosition).toBe('40% 50%')
  })

  it('las fotos de otras secciones no se pueden cambiar desde la vista previa (primero se elige la sección)', async () => {
    await montar()
    for (let i = 0; i < 50 && !document.querySelector('.op-previa__imagen'); i++) await dormir(10)
    const marcadas = $$('.op-previa__imagen').length
    const todas = $$('.op-previa [data-os-imagen]').length
    expect(todas).toBeGreaterThan(marcadas)
  })
})

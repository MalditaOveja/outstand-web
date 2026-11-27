// Los componentes funcionan igual con renderToString (build) y con
// hydrateRoot (navegador), sin avisos de React de que el HTML no coincide
// (especificación §8.5). Se prueba en un navegador simulado (happy-dom).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act } from 'react'
import { hydrateRoot } from 'react-dom/client'
import Sitio from '../../src/site/Sitio.jsx'
import { render } from '../../src/entry-server.jsx'
import { leerDatosPagina, jsonParaScript, ID_RAIZ } from '../../src/site/arranque.js'
import { sitioSeed, PAGINAS } from '../ayuda/sitio-seed.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const sitio = sitioSeed()

let raiz
let errores
let consola
beforeEach(() => {
  document.body.innerHTML = ''
  errores = []
  consola = vi.spyOn(console, 'error').mockImplementation((...a) => errores.push(a.map(String).join(' ')))
})
afterEach(async () => {
  if (raiz) await act(async () => raiz.unmount())
  raiz = null
  consola.mockRestore()
})

/** Dibuja como el build, carga los datos como el navegador y arranca con hydrateRoot. */
async function arrancar(s, ruta) {
  const { html, datos } = render(ruta, { sitio: s })
  document.body.innerHTML = `<div id="${ID_RAIZ}">${html}</div>${datos}`
  const leidos = leerDatosPagina(document)
  expect(leidos.ruta).toBe(ruta)
  const contenedor = document.getElementById(ID_RAIZ)
  const antes = contenedor.innerHTML
  await act(async () => {
    raiz = hydrateRoot(contenedor, <Sitio sitio={leidos.sitio} ruta={leidos.ruta} baseMedios={leidos.baseMedios} />, {
      onRecoverableError: (e) => errores.push(`recuperable: ${e.message}`),
    })
  })
  return { contenedor, antes }
}

describe('hydrateRoot sobre el HTML del build', () => {
  const rutas = [...PAGINAS.map((p) => sitio.paginas[p.id].path.es), '/en/stands', '/legal/privacidad', '/no-existe']
  it.each(rutas)('%s: sin diferencias ni errores', async (ruta) => {
    const { contenedor, antes } = await arrancar(sitio, ruta)
    expect(errores).toEqual([])
    expect(contenedor.innerHTML).toBe(antes)
  })
  it('también con todos los idiomas encendidos (selector de idioma)', async () => {
    const s = sitioSeed((f) => { for (const i of f.idiomas) i.enabled = true })
    await arrancar(s, '/ca/retail')
    expect(errores).toEqual([])
    expect(document.querySelectorAll('.os-cab__idiomas a')).toHaveLength(3)
  })
})

describe('después de arrancar, lo interactivo funciona', () => {
  it('la hamburguesa abre el menú a pantalla completa y se vuelve ✕; Escape lo cierra', async () => {
    await arrancar(sitio, '/stands')
    const boton = document.querySelector('.os-cab__barra .os-cab__boton')
    const panel = document.querySelector('.os-cab__panel')
    expect(panel.hidden).toBe(true)
    await act(async () => boton.click())
    expect(boton.getAttribute('aria-expanded')).toBe('true')
    expect(panel.hidden).toBe(false)
    expect(boton.textContent).toBe('Cerrar')
    expect(boton.querySelector('.os-icono-menu--cerrar')).not.toBeNull()
    expect(document.activeElement?.closest('.os-cab__panel')).toBe(panel)
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
    expect(panel.hidden).toBe(true)
    expect(document.activeElement).toBe(boton)
    expect(boton.textContent).toBe('Menú')
    expect(boton.querySelector('.os-icono-menu--cerrar')).toBeNull()
  })
  it('el filtro de trabajos por servicio', async () => {
    const s = sitioSeed((f) => { f.paginas.find((p) => p.id === 'pag_trabajo_oasis').meta.servicios = ['pag_retail'] })
    await arrancar(s, '/trabajos')
    const botones = [...document.querySelectorAll('.os-filtro__boton')]
    expect(botones.map((b) => b.textContent)).toEqual(['Todos', 'Stands', 'Diseño de espacios retail'])
    expect(document.querySelectorAll('.os-trabajo')).toHaveLength(3)
    await act(async () => botones[2].click())
    expect(document.querySelectorAll('.os-trabajo')).toHaveLength(1)
    expect(botones[2].getAttribute('aria-pressed')).toBe('true')
  })
})

describe('datos de la página dentro del HTML', () => {
  it('el JSON no puede cerrar la etiqueta <script>', () => {
    const j = jsonParaScript({ texto: '</script><script>alert(1)</script>' })
    expect(j).not.toContain('</script')
    expect(JSON.parse(j).texto).toBe('</script><script>alert(1)</script>')
  })
  it('sin datos (la página provisional de ahora) no hay nada que arrancar', () => {
    document.body.innerHTML = '<div id="root"></div>'
    expect(leerDatosPagina(document)).toBeNull()
    document.body.innerHTML = '<script type="application/json" id="datos-pagina">{roto</script>'
    expect(leerDatosPagina(document)).toBeNull()
  })
})

// Publicar en el panel (especificación §3.0, §8.3 y §8.4; boceto: tableros I y J):
// el botón de la barra, la ventana con la revisión, «Publicando… / Publicado ✓»,
// el aviso si la web no se actualiza, Inicio con la revisión y el contraste.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { ContextoPanel } from '../../src/admin/contexto.js'
import {
  BotonPublicar, EstadoPublicacion, AvisoPublicacion, VentanaPublicar, ListaRevision, usePublicacion, resumenCambios, minutosSegundos, LUGARES_A_LA_VISTA,
} from '../../src/admin/componentes/Publicar.jsx'
import Inicio from '../../src/admin/pantallas/Inicio.jsx'
import { ErrorPanel } from '../../src/admin/api.js'
import { contraste } from '../../src/shared/theme.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const cssPanel = readFileSync('src/admin/admin.css', 'utf8')

let montados = []
function dibujar(jsx, valor = {}) {
  const caja = document.createElement('div')
  caja.className = 'op-panel'
  document.body.append(caja)
  const raiz = createRoot(caja)
  const contexto = { ruta: { pantalla: 'inicio', params: {} }, abrirAyuda: vi.fn(), navegar: vi.fn(), ...valor }
  act(() => raiz.render(<ContextoPanel.Provider value={contexto}>{jsx}</ContextoPanel.Provider>))
  const m = { caja, raiz, contexto, quitar: () => { act(() => raiz.unmount()); caja.remove() }, volver: (j) => act(() => raiz.render(<ContextoPanel.Provider value={contexto}>{j}</ContextoPanel.Provider>)) }
  montados.push(m)
  return m
}
afterEach(() => { for (const m of montados) { try { m.quitar() } catch { /* ya quitado */ } } montados = []; vi.useRealTimers() })
const esperar = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
const pulsar = (el) => act(() => { el.click() })
const boton = (caja, texto) => [...caja.ownerDocument.querySelectorAll('button')].find((b) => b.textContent.replace(/\s+/g, ' ').trim().startsWith(texto))

const AMBAR = { ok: true, rojos: [], ambar: [
  { clave: 'relleno', nivel: 'ambar', titulo: 'Textos de relleno', texto: 'Quedan «lorem ipsum».', total: 20, elementos: Array.from({ length: 12 }, (_, i) => ({ texto: `Stands › ${i + 1}. Texto`, enlace: `/admin/paginas/pag_stands?seccion=s${i}` })) },
  { clave: 'legal', nivel: 'ambar', titulo: 'Datos legales incompletos', texto: 'Faltan.', total: 1, elementos: [{ texto: 'Faltan los titulares.', enlace: '/admin/legal' }] },
] }
const ROJO = { ok: false, rojos: [{ clave: 'enlaces_borrados', nivel: 'rojo', titulo: 'Enlaces a páginas que ya no existen', texto: 'Cambia el enlace.', total: 1, elementos: [{ texto: 'Stands › 3. Texto', enlace: '/admin/paginas/pag_stands?seccion=pag_stands_s03' }] }], ambar: AMBAR.ambar }
const LIMPIO = { ok: true, rojos: [], ambar: [] }
const ESTADO = { cambios_sin_publicar: true, publicado: { id: 3, fecha: '2026-11-28T17:05:00.000Z' }, cambios: { paginas: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], bloques: [{ id: 'x' }], ajustes: ['general'], otros: [] }, espera_publicar: 0 }
const REPOSO = { fase: 'reposo', version: null, espera: 0, esperar: vi.fn(), comprobarOtraVez: vi.fn(), cerrarAviso: vi.fn() }

function cliente({ revision = AMBAR, publicar } = {}) {
  return {
    get: vi.fn(async (ruta) => (ruta === '/revision' ? { ok: true, revision, espera: 0 } : { ok: true })),
    post: vi.fn(publicar ?? (async () => ({ ok: true, publicacion: { id: 4, fecha: 'x', tipo: 'publicar' }, construccion: 'lanzada', espera: 120 }))),
  }
}

describe('botón Publicar de la barra', () => {
  it('en lima si hay cambios; sin destacar si está todo publicado', () => {
    const { caja, volver } = dibujar(<BotonPublicar estado={ESTADO} publicacion={REPOSO} abierta={false} alAbrir={() => {}} />)
    const b = caja.querySelector('button')
    expect(b.textContent).toBe('Publicar')
    expect(b.className).not.toMatch(/sin-cambios/)
    expect(b.getAttribute('aria-haspopup')).toBe('dialog')
    volver(<BotonPublicar estado={{ ...ESTADO, cambios_sin_publicar: false }} publicacion={REPOSO} abierta={false} alAbrir={() => {}} />)
    expect(caja.querySelector('button').className).toMatch(/op-publicar--sin-cambios/)
    expect(caja.querySelector('button').disabled).toBe(false)
  })
  it('mientras no han pasado los 2 minutos: «Publicar en 1:23», apagado y con el porqué', () => {
    const { caja } = dibujar(<BotonPublicar estado={ESTADO} publicacion={{ ...REPOSO, espera: 83 }} abierta={false} alAbrir={() => {}} />)
    const b = caja.querySelector('button')
    expect(b.disabled).toBe(true)
    expect(b.textContent).toBe('Publicar en 1:23')
    expect(document.getElementById(b.getAttribute('aria-describedby')).textContent).toBe('Se puede publicar una vez cada 2 minutos.')
    expect(minutosSegundos(120)).toBe('2:00')
  })
  it('publicando: apagado; publicado: «Ver la web» en otra pestaña', () => {
    const { caja, volver } = dibujar(<BotonPublicar estado={ESTADO} publicacion={{ ...REPOSO, fase: 'publicando' }} abierta={false} alAbrir={() => {}} />)
    expect(caja.querySelector('button').disabled).toBe(true)
    volver(<BotonPublicar estado={ESTADO} publicacion={{ ...REPOSO, fase: 'publicado', version: 4 }} abierta={false} alAbrir={() => {}} />)
    const a = caja.querySelector('a')
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.textContent).toMatch(/Ver la web.*otra pestaña/)
  })
})

describe('estado de la barra', () => {
  it.each([
    [{ ...REPOSO }, ESTADO, 'Cambios sin publicar'],
    [{ ...REPOSO }, { ...ESTADO, cambios_sin_publicar: false }, 'Todo publicado'],
    [{ ...REPOSO, fase: 'publicando' }, ESTADO, 'Publicando… la web cambia en 1–3 minutos'],
    [{ ...REPOSO, fase: 'publicado', version: 4 }, ESTADO, 'Publicado ✓ · versión 4'],
    [{ ...REPOSO, fase: 'sin_actualizar' }, { ...ESTADO, cambios_sin_publicar: false }, 'La web no está al día'],
  ])('%#', (publicacion, estado, texto) => {
    const { caja } = dibujar(<EstadoPublicacion estado={estado} publicacion={publicacion} />)
    expect(caja.textContent.replace(/ /g, ' ')).toContain(texto)
  })
  it('en local, el chip dice «en unos segundos», no «1–3 minutos»', () => {
    const { caja } = dibujar(<EstadoPublicacion estado={ESTADO} publicacion={{ ...REPOSO, fase: 'publicando', local: true }} />)
    expect(caja.textContent).toContain('Publicando… la web cambia en unos segundos')
    expect(caja.textContent).not.toContain('1–3')
  })
  it('sin aviso a Cloudflare: el chip «La web no está al día» y el aviso, al momento, sin «Comprobar otra vez»', () => {
    const p = { ...REPOSO, fase: 'sin_aviso', version: 14, comprobarOtraVez: vi.fn(), cerrarAviso: vi.fn() }
    expect(dibujar(<EstadoPublicacion estado={ESTADO} publicacion={p} />).caja.textContent).toContain('La web no está al día')
    const { caja } = dibujar(<AvisoPublicacion publicacion={p} />)
    const aviso = caja.querySelector('[role="alert"]')
    expect(aviso.textContent).toContain('Está publicado (versión 14), pero no se ha podido avisar para generar la web. Avisa a Adrián.')
    expect([...caja.querySelectorAll('button')].some((b) => b.textContent.includes('Comprobar otra vez'))).toBe(false)
    pulsar(caja.querySelector('button[aria-label="Cerrar el aviso"]'))
    expect(p.cerrarAviso).toHaveBeenCalled()
  })
  it('aviso si la web no se actualiza: role=alert, «Comprobar otra vez» y cerrar', () => {
    const p = { ...REPOSO, fase: 'sin_actualizar', comprobarOtraVez: vi.fn(), cerrarAviso: vi.fn() }
    const { caja } = dibujar(<AvisoPublicacion publicacion={p} />)
    const aviso = caja.querySelector('[role="alert"]')
    expect(aviso.textContent).toContain('La web aún no se ha actualizado. Sigue en línea la versión anterior; avisa a Adrián.')
    pulsar(boton(caja, 'Comprobar otra vez'))
    expect(p.comprobarOtraVez).toHaveBeenCalled()
    pulsar(caja.querySelector('button[aria-label="Cerrar el aviso"]'))
    expect(p.cerrarAviso).toHaveBeenCalled()
  })
  it('qué se publica, en una frase', () => {
    expect(resumenCambios(ESTADO)).toMatch(/^Cambios desde la última publicación \(.+\): 3 páginas, 1 bloque global y los ajustes\.$/)
    expect(resumenCambios({ ...ESTADO, publicado: null })).toBe('Es la primera publicación: sale toda la web.')
    expect(resumenCambios({ ...ESTADO, cambios_sin_publicar: false })).toMatch(/^No hay cambios/)
  })
})

describe('ventana «Publicar en la web»', () => {
  it('es una ventana con título y descripción; Esc la cierra', async () => {
    const alCerrar = vi.fn()
    const c = cliente()
    dibujar(<VentanaPublicar cliente={c} estado={ESTADO} publicacion={REPOSO} alCerrar={alCerrar} alPublicado={() => {}} />)
    const v = document.querySelector('[role="dialog"]')
    expect(v.getAttribute('aria-modal')).toBe('true')
    expect(document.getElementById(v.getAttribute('aria-labelledby')).textContent).toBe('Publicar en la web')
    expect(document.getElementById(v.getAttribute('aria-describedby')).textContent).toMatch(/^Cambios desde la última publicación/)
    expect(v.textContent).toContain('Revisando la web…')
    await esperar()
    expect(c.get).toHaveBeenCalledWith('/revision')
    act(() => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(alCerrar).toHaveBeenCalled()
  })
  it('con avisos ámbar: hay que marcar la casilla; publica con la nota', async () => {
    const alPublicado = vi.fn()
    const c = cliente()
    const { caja } = dibujar(<VentanaPublicar cliente={c} estado={ESTADO} publicacion={REPOSO} alCerrar={() => {}} alPublicado={alPublicado} />)
    await esperar()
    const publicar = document.querySelector('.op-publicar__confirmar')
    expect(publicar.disabled).toBe(true)
    expect(document.getElementById(publicar.getAttribute('aria-describedby')).textContent).toBe('Marca la casilla para publicar con los avisos.')
    expect(document.body.textContent).toContain('Conviene revisar (21)')
    // Cada aviso enseña 3 lugares y «Ver 9 más» (devuelve 12 de 20).
    expect(document.querySelectorAll('.op-revision__aviso')[0].querySelectorAll('.op-revision__elementos li')).toHaveLength(LUGARES_A_LA_VISTA)
    const ver = boton(caja, 'Ver 9 más')
    expect(ver.getAttribute('aria-expanded')).toBe('false')
    pulsar(ver)
    expect(document.querySelectorAll('.op-revision__aviso')[0].querySelectorAll('.op-revision__elementos li')).toHaveLength(12)
    expect(document.body.textContent).toContain('y 8 más')
    const nota = document.querySelector('.op-modal input:not([type])')
    act(() => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(nota, 'Nuevo subservicio')
      nota.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(document.body.textContent).toContain('opcional · 17 / 200')
    pulsar(document.querySelector('.op-publicar__casilla input'))
    expect(publicar.disabled).toBe(false)
    pulsar(publicar)
    await esperar()
    expect(c.post).toHaveBeenCalledWith('/publicar', { nota: 'Nuevo subservicio', confirmar_avisos: true })
    expect(alPublicado).toHaveBeenCalledWith(expect.objectContaining({ publicacion: expect.objectContaining({ id: 4 }) }))
  })
  it('con algo rojo: no se puede publicar, dice por qué y lo ámbar queda plegado', async () => {
    const c = cliente({ revision: ROJO })
    dibujar(<VentanaPublicar cliente={c} estado={ESTADO} publicacion={REPOSO} alCerrar={() => {}} alPublicado={() => {}} />)
    await esperar()
    const publicar = document.querySelector('.op-publicar__confirmar')
    expect(publicar.disabled).toBe(true)
    expect(document.getElementById(publicar.getAttribute('aria-describedby')).textContent).toBe('Arregla lo rojo para poder publicar.')
    expect(document.querySelector('.op-revision__grupo--rojo').textContent).toContain('Hay que arreglar (1)')
    expect(document.querySelector('.op-revision__grupo--ambar .op-revision__ver').getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('.op-publicar__casilla')).toBe(null)
    expect(document.querySelector('.op-modal input')).toBe(null)
  })
  it('«Arreglar» lleva a su sitio (con su nombre para el lector de pantalla) y cierra la ventana', async () => {
    const alCerrar = vi.fn()
    const { contexto } = dibujar(<VentanaPublicar cliente={cliente({ revision: ROJO })} estado={ESTADO} publicacion={REPOSO} alCerrar={alCerrar} alPublicado={() => {}} />)
    await esperar()
    const a = document.querySelector('.op-revision__grupo--rojo .op-revision__arreglar')
    expect(a.getAttribute('href')).toBe('/admin/paginas/pag_stands?seccion=pag_stands_s03')
    expect(a.textContent).toBe('Arreglar: Stands › 3. Texto')
    pulsar(a)
    expect(contexto.navegar).toHaveBeenCalledWith('/admin/paginas/pag_stands?seccion=pag_stands_s03')
    expect(alCerrar).toHaveBeenCalled()
  })
  it('sin avisos: «Todo en orden» y se publica directamente', async () => {
    const c = cliente({ revision: LIMPIO })
    dibujar(<VentanaPublicar cliente={c} estado={ESTADO} publicacion={REPOSO} alCerrar={() => {}} alPublicado={() => {}} />)
    await esperar()
    expect(document.body.textContent).toContain('Todo en orden')
    const publicar = document.querySelector('.op-publicar__confirmar')
    expect(publicar.disabled).toBe(false)
    pulsar(publicar)
    await esperar()
    expect(c.post).toHaveBeenCalledWith('/publicar', { nota: '', confirmar_avisos: false })
  })
  it('si al publicar aparece algo rojo (409), lo enseña; si se acaba de publicar (429), espera', async () => {
    const c = cliente({ revision: LIMPIO, publicar: async () => { throw new ErrorPanel({ tipo: 'rechazo', status: 409, mensaje: 'x', revision: ROJO }) } })
    dibujar(<VentanaPublicar cliente={c} estado={ESTADO} publicacion={REPOSO} alCerrar={() => {}} alPublicado={() => {}} />)
    await esperar()
    pulsar(document.querySelector('.op-publicar__confirmar'))
    await esperar()
    expect(document.querySelector('[role="alert"]').textContent).toMatch(/Algo ha cambiado/)
    expect(document.querySelector('.op-revision__grupo--rojo')).not.toBe(null)
    expect(document.querySelector('.op-publicar__confirmar').disabled).toBe(true)

    const p = { ...REPOSO, esperar: vi.fn() }
    const c2 = cliente({ revision: LIMPIO, publicar: async () => { throw new ErrorPanel({ tipo: 'rechazo', status: 429, mensaje: 'Se acaba de publicar.', espera: 90 }) } })
    montados.forEach((m) => m.quitar()); montados = []
    dibujar(<VentanaPublicar cliente={c2} estado={ESTADO} publicacion={p} alCerrar={() => {}} alPublicado={() => {}} />)
    await esperar()
    pulsar(document.querySelector('.op-publicar__confirmar'))
    await esperar()
    expect(p.esperar).toHaveBeenCalledWith(90)
    expect(document.querySelector('[role="alert"]').textContent).toContain('Se acaba de publicar.')
  })
})

describe('«Publicando…» → «Publicado ✓»', () => {
  function Prueba({ leerVersion, refrescar, salida }) {
    const p = usePublicacion({ estado: null, refrescarEstado: refrescar, leerVersion, intervalo: 1000, limite: 5000, duracion: 3000 })
    salida.current = p
    return <span>{p.fase}</span>
  }
  const montar = (leerVersion) => {
    const salida = { current: null }
    const refrescar = vi.fn()
    const m = dibujar(<Prueba leerVersion={leerVersion} refrescar={refrescar} salida={salida} />)
    return { ...m, p: () => salida.current, refrescar }
  }
  const pasar = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

  it('mira la versión de la web hasta que es la nueva; «Publicado ✓» un rato y vuelta al reposo', async () => {
    vi.useFakeTimers()
    let enWeb = 3
    const leer = vi.fn(async () => enWeb)
    const { caja, p, refrescar } = montar(leer)
    act(() => p().empezar({ publicacion: { id: 4 }, construccion: 'lanzada', espera: 120 }))
    expect(caja.textContent).toBe('publicando')
    expect(p().espera).toBe(120)
    await pasar(1000)
    expect(leer).toHaveBeenCalledTimes(1)
    expect(caja.textContent).toBe('publicando')
    enWeb = 4
    await pasar(1000)
    expect(caja.textContent).toBe('publicado')
    expect(refrescar).toHaveBeenCalled()
    await pasar(3000)
    expect(caja.textContent).toBe('reposo')
    expect(p().espera).toBeLessThanOrEqual(115)
  })
  it('si no cambia a tiempo: el aviso; «Comprobar otra vez» vuelve a mirar', async () => {
    vi.useFakeTimers()
    let enWeb = 3
    const { caja, p } = montar(async () => enWeb)
    act(() => p().empezar({ publicacion: { id: 4 }, construccion: 'lanzada', espera: 120 }))
    await pasar(6000)
    expect(caja.textContent).toBe('sin_actualizar')
    enWeb = 4
    act(() => p().comprobarOtraVez())
    expect(caja.textContent).toBe('publicando')
    await pasar(1000)
    expect(caja.textContent).toBe('publicado')
  })
  it('si Cloudflare no aceptó el aviso, se dice enseguida', () => {
    const { caja, p } = montar(async () => 3)
    act(() => p().empezar({ publicacion: { id: 4 }, construccion: 'fallo', espera: 120 }))
    expect(caja.textContent).toBe('sin_actualizar')
  })
  it('si no hay a quién avisar (sin_aviso), se dice al momento y no se espera a la web', async () => {
    vi.useFakeTimers()
    const leer = vi.fn(async () => 3)
    const { caja, p } = montar(leer)
    act(() => p().empezar({ publicacion: { id: 4 }, construccion: 'sin_aviso', espera: 120 }))
    expect(caja.textContent).toBe('sin_aviso')
    await pasar(10_000)
    expect(leer).not.toHaveBeenCalled()
    expect(caja.textContent).toBe('sin_aviso')
  })
})

describe('Inicio: la revisión de verdad', () => {
  it('enseña los avisos con «Arreglar» y «Revisar otra vez»', async () => {
    const c = {
      get: vi.fn(async (r) => (r === '/revision' ? { ok: true, revision: ROJO, espera: 0 } : r.startsWith('/mensajes') ? { ok: true, mensajes: [] } : { ok: true })),
    }
    const { caja } = dibujar(<Inicio />, { cliente: c, estado: ESTADO, nombres: {}, yo: { name: 'Silvana' }, modulos: { trabajos: true }, ruta: { pantalla: 'inicio', params: {} } })
    await esperar()
    const panel = caja.querySelector('#ini-revision').closest('section')
    expect(panel.textContent).toContain('Revisión antes de publicar')
    expect(panel.textContent).toContain('Hay que arreglar (1)')
    expect(panel.querySelector('.op-revision__grupo--ambar .op-revision__ver').getAttribute('aria-expanded')).toBe('true')
    expect(caja.textContent).not.toMatch(/Todavía no está disponible/)
    pulsar(boton(caja, 'Revisar otra vez'))
    await esperar()
    expect(c.get.mock.calls.filter(([r]) => r === '/revision')).toHaveLength(2)
  })
  it('sin avisos: «Todo en orden»', async () => {
    const c = { get: vi.fn(async (r) => (r === '/revision' ? { ok: true, revision: LIMPIO, espera: 0 } : { ok: true, mensajes: [] })) }
    const { caja } = dibujar(<Inicio />, { cliente: c, estado: ESTADO, nombres: {}, yo: null, modulos: {}, ruta: { pantalla: 'inicio', params: {} } })
    await esperar()
    expect(caja.querySelector('#ini-revision').closest('section').textContent).toContain('Todo en orden')
  })
})

describe('lista de la revisión', () => {
  it('rojo arriba, ámbar debajo; los totales en el título', () => {
    const { caja } = dibujar(<ListaRevision revision={ROJO} />)
    const grupos = [...caja.querySelectorAll('.op-revision__grupo')].map((g) => g.querySelector('h3').textContent)
    expect(grupos).toEqual(['Hay que arreglar (1)Mientras esté, no se puede publicar.', 'Conviene revisar (21)Se puede publicar igualmente.'])
  })
})

describe('contraste (≥ 4,5:1) y tamaño (44 px) de los controles nuevos', () => {
  const aHex = (c) => {
    const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(String(c).trim())
    if (m) return m[4] !== undefined && parseFloat(m[4]) === 0 ? null : `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
    return /^#[0-9a-f]{6}$/i.test(String(c).trim()) ? String(c).trim().toUpperCase() : null
  }
  const fondoDe = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const c = aHex(getComputedStyle(n).backgroundColor)
      if (c) return c
    }
    return '#FFFFFF'
  }
  const BARRA = (x) => `<header class="op-barra"><div class="op-barra__estado">${x}</div></header>`
  const MODAL = (x) => `<div class="op-modal op-modal--publicar"><div class="op-modal__pie">${x}</div></div>`
  const AMBAR_G = (x) => `<section class="op-revision__grupo op-revision__grupo--ambar">${x}</section>`
  const ROJO_G = (x) => `<section class="op-revision__grupo op-revision__grupo--rojo">${x}</section>`
  const CASOS = [
    ['Publicar (con cambios)', BARRA('<button data-o class="op-boton op-publicar">Publicar</button>'), true],
    ['Publicar (todo publicado)', BARRA('<button data-o class="op-boton op-publicar op-publicar--sin-cambios">Publicar</button>'), true],
    ['Publicar en 1:23', BARRA('<button data-o disabled class="op-boton op-publicar op-publicar--apagado">Publicar en 1:23</button>'), true],
    ['Publicando…', BARRA('<span class="op-estado op-estado--neutro" data-o>Publicando…</span>')],
    ['Publicado ✓', BARRA('<span class="op-estado op-estado--publicado" data-o>Publicado ✓</span>')],
    ['Ver la web', BARRA('<a data-o class="op-barra__ver-web" href="/">Ver la web</a>'), true],
    ['aviso de la web sin actualizar', '<div class="op-aviso-barra"><p data-o>La web aún no se ha actualizado.</p></div>'],
    ['Comprobar otra vez', '<div class="op-aviso-barra"><button data-o class="op-boton">Comprobar otra vez</button></div>', true],
    ['motivo', MODAL('<p data-o class="op-publicar__motivo">Marca la casilla…</p>')],
    ['motivo en rojo', MODAL('<p data-o class="op-publicar__motivo op-publicar__motivo--rojo">Arregla lo rojo…</p>')],
    ['Publicar apagado en la ventana', MODAL('<button data-o disabled class="op-boton op-boton--lima op-publicar__confirmar">Publicar</button>'), true],
    ['Publicar en la ventana', MODAL('<button data-o class="op-boton op-boton--lima op-publicar__confirmar">Publicar</button>'), true],
    ['nota opcional', '<div class="op-modal"><label class="op-campo__etiqueta">Nota <span data-o class="op-publicar__opcional">opcional · 0 / 200</span></label></div>'],
    ['casilla', '<div class="op-modal"><label data-o class="op-casilla op-publicar__casilla">He visto los avisos</label></div>'],
    ['título ámbar', AMBAR_G('<div class="op-revision__cab"><h3 data-o class="op-revision__h">Conviene revisar</h3></div>')],
    ['Ver / Ocultar', AMBAR_G('<div class="op-revision__cab"><button data-o class="op-revision__ver">Ocultar</button></div>'), true],
    ['título rojo', ROJO_G('<div class="op-revision__cab"><h3 data-o class="op-revision__h">Hay que arreglar</h3></div>')],
    ['texto de un aviso', AMBAR_G('<div class="op-revision__texto"><span data-o>Quedan «lorem ipsum».</span></div>')],
    ['lugar de un aviso (ámbar)', AMBAR_G('<ul class="op-revision__elementos"><li><span data-o class="op-revision__donde">Stands › 3. Texto</span></li></ul>')],
    ['lugar de un aviso (rojo)', ROJO_G('<ul class="op-revision__elementos"><li><span data-o class="op-revision__donde">Stands › 3. Texto</span></li></ul>')],
    ['Arreglar (ámbar)', AMBAR_G('<ul class="op-revision__elementos"><li><a data-o class="op-revision__arreglar" href="#">Arreglar</a></li></ul>'), true],
    ['Arreglar (rojo)', ROJO_G('<ul class="op-revision__elementos"><li><a data-o class="op-revision__arreglar" href="#">Arreglar</a></li></ul>'), true],
    ['Ver 9 más', AMBAR_G('<div class="op-revision__texto"><button data-o class="op-revision__ver op-revision__todos">Ver 9 más</button></div>'), true],
    ['y 8 más', AMBAR_G('<div class="op-revision__texto"><p data-o class="op-revision__mas">y 8 más</p></div>')],
  ]
  it.each(CASOS)('%s', (_, html, control) => {
    if (!document.getElementById('css-panel')) {
      const s = document.createElement('style')
      s.id = 'css-panel'
      s.textContent = cssPanel
      document.head.append(s)
    }
    const caja = document.createElement('div')
    caja.className = 'op-panel'
    caja.innerHTML = html
    document.body.append(caja)
    try {
      const o = caja.querySelector('[data-o]')
      const e = getComputedStyle(o)
      const texto = aHex(e.color)
      expect(texto, e.color).not.toBe(null)
      expect(contraste(texto, fondoDe(o)), `${texto} sobre ${fondoDe(o)}`).toBeGreaterThanOrEqual(4.5)
      if (control) expect(parseFloat(e.minHeight), `min-height ${e.minHeight}`).toBeGreaterThanOrEqual(44)
    } finally {
      caja.remove()
    }
  })
})

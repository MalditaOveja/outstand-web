// Ajustes › Historial de publicaciones y Redirecciones en el panel
// (especificación §3.17, §8.2 y §8.3; boceto: tableros K y L, tira 7 del J):
// la lista, «Ver», la confirmación de «Volver a esta versión» (B.2), la espera
// de 2 minutos, el chip «Lo publicado no coincide con el borrador», la vista
// previa de una versión, las redirecciones y el contraste de lo nuevo.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { ContextoPanel, ContextoPublicacion } from '../../src/admin/contexto.js'
import Historial from '../../src/admin/componentes/Historial.jsx'
import Redirecciones from '../../src/admin/componentes/Redirecciones.jsx'
import Ajustes from '../../src/admin/pantallas/Ajustes.jsx'
import VistaPrevia from '../../src/admin/pantallas/VistaPrevia.jsx'
import { EstadoPublicacion, BotonPublicar, resumenCambios, usePublicacion } from '../../src/admin/componentes/Publicar.jsx'
import { leerRuta, rutaDe, leerVersionVistaPrevia, rutaVistaPreviaVersion } from '../../src/admin/rutas.js'
import { fechaCorta } from '../../src/admin/formato.js'
import { ErrorPanel } from '../../src/admin/api.js'
import { contraste } from '../../src/shared/theme.js'
import { construirSitio } from '../../src/shared/sitio.js'
import { filasSeed } from '../ayuda/sitio-seed.js'
import { APARTADOS, hayApartado } from '../../src/admin/manual/indice.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const cssPanel = readFileSync('src/admin/admin.css', 'utf8')

const VERSIONES = [
  { id: 13, fecha: new Date().toISOString(), por: 'silvana@outstand.test', nombre: 'Silvana', nota: 'Nuevo subservicio Pop-up', tipo: 'publicar', desde: null, actual: true },
  { id: 12, fecha: '2026-11-20T16:05:00.000Z', por: 'mireia@outstand.test', nombre: 'Mireia', nota: 'Fotos nuevas de Retail', tipo: 'publicar', desde: null, actual: false },
  { id: 11, fecha: '2026-11-19T11:30:00.000Z', por: 'silvana@outstand.test', nombre: null, nota: '', tipo: 'republicar', desde: 9, actual: false },
]
const REPOSO = { fase: 'reposo', version: null, vuelta: null, espera: 0, empezar: vi.fn(), esperar: vi.fn() }
const LISTA_REDIR = [
  { id: 'r1', desde: '/escenografia', hacia: '/eventos', automatica: true, fecha: '2026-11-27T18:58:00.000Z', version: 10 },
  { id: 'r2', desde: '/servicios-antiguos', hacia: '/stands', automatica: false, fecha: '2026-11-26T10:00:00.000Z', version: 9 },
  { id: 'r3', desde: '/blog-viejo', hacia: '/', automatica: false, fecha: '2026-11-29T10:00:00.000Z', version: null },
]
const DESTINOS = [{ direccion: '/', nombre: 'Inicio' }, { direccion: '/stands', nombre: 'Stands' }]

let montados = []
function dibujar(jsx, { contexto = {}, publicacion = REPOSO } = {}) {
  const caja = document.createElement('div')
  caja.className = 'op-panel'
  document.body.append(caja)
  const raiz = createRoot(caja)
  const valor = { ruta: { pantalla: 'ajustes', params: {} }, abrirAyuda: vi.fn(), navegar: vi.fn(), nombres: {}, yo: { email: 'dev@outstand.local' }, recargarModulos: vi.fn(), ...contexto }
  const envolver = (j, p) => <ContextoPanel.Provider value={valor}><ContextoPublicacion.Provider value={p}>{j}</ContextoPublicacion.Provider></ContextoPanel.Provider>
  act(() => raiz.render(envolver(jsx, publicacion)))
  const m = { caja, raiz, quitar: () => { act(() => raiz.unmount()); caja.remove() }, volver: (j, p = publicacion) => act(() => raiz.render(envolver(j, p))) }
  montados.push(m)
  return m
}
afterEach(() => { for (const m of montados) { try { m.quitar() } catch { /* ya quitado */ } } montados = []; vi.useRealTimers(); document.body.innerHTML = '' })
const esperar = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
/** Espera (por tiempo, no por vueltas) hasta que se cumpla la condición. */
async function hasta(condicion, ms = 2000) {
  const fin = Date.now() + ms
  while (Date.now() < fin) {
    if (condicion()) return
    await esperar(10)
  }
  throw new Error('No ha llegado a tiempo')
}
const pulsar = (el) => act(() => { el.click() })
const boton = (raiz, texto) => [...raiz.querySelectorAll('button')].find((b) => b.textContent.replace(/\s+/g, ' ').trim().startsWith(texto))
const teclear = (tecla, o = {}) => act(() => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: tecla, bubbles: true, ...o })) })
function escribir(input, valor) {
  const fijar = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => { fijar.call(input, valor); input.dispatchEvent(new Event('input', { bubbles: true })) })
}

function clienteHistorial({ versiones = VERSIONES, publicar } = {}) {
  return {
    get: vi.fn(async (ruta) => (ruta === '/historial' ? { ok: true, versiones, espera: 0 } : { ok: true })),
    post: vi.fn(publicar ?? (async () => ({ ok: true, publicacion: { id: 14, tipo: 'republicar' }, construccion: 'lanzada', espera: 120 }))),
  }
}

describe('Historial: la lista (tablero K)', () => {
  it('cada versión con su número, fecha, quién y nota; «En la web» en la actual y «Vuelta a la 9»', async () => {
    const { caja } = dibujar(<Historial />, { contexto: { cliente: clienteHistorial(), nombres: { 'silvana@outstand.test': 'Silvana' } } })
    await hasta(() => caja.querySelector('.op-historial'))
    const filas = [...caja.querySelectorAll('.op-historial__fila')].map((f) => f.textContent.replace(/\s+/g, ' '))
    expect(filas[0]).toMatch(/^Versión 13En la webHoy, \d\d:\d\dSilvana«Nuevo subservicio Pop-up»Ver/)
    expect(filas[1]).toContain('Mireia')
    expect(filas[1]).toContain('«Fotos nuevas de Retail»')
    expect(filas[2]).toContain('Vuelta a la 9')
    expect(filas[2]).toContain('Sin nota')
    expect(filas[2]).toContain('Silvana')
    // La actual no tiene «Volver a esta versión»; las demás sí.
    const volver = [...caja.querySelectorAll('.op-historial__fila')].map((f) => Boolean(boton(f, 'Volver a esta versión')))
    expect(volver).toEqual([false, true, true])
  })
  it('«Ver» abre esa versión en otra pestaña, con un nombre claro para el lector de pantalla', async () => {
    const { caja } = dibujar(<Historial />, { contexto: { cliente: clienteHistorial() } })
    await hasta(() => caja.querySelector('.op-historial'))
    const ver = caja.querySelectorAll('.op-historial__fila')[1].querySelector('a')
    expect(ver.getAttribute('href')).toBe('/admin/vista-previa/version/12/es')
    expect(ver.getAttribute('target')).toBe('_blank')
    expect(ver.getAttribute('rel')).toBe('noopener')
    expect(ver.textContent.replace(/\s+/g, ' ').trim()).toBe('Ver la versión 12 (se abre en otra pestaña)')
  })
  it('con una sola versión (la de la web) no hay a cuál volver, y lo explica', async () => {
    const { caja } = dibujar(<Historial />, { contexto: { cliente: clienteHistorial({ versiones: [VERSIONES[0]] }) } })
    await hasta(() => caja.querySelector('.op-historial'))
    expect(boton(caja, 'Volver')).toBeUndefined()
    expect(caja.textContent).toContain('«Volver a esta versión» sale en las versiones anteriores: cuando vuelvas a publicar, podrás volver a esta desde aquí.')
  })
  it('con dos o más, no sale esa explicación', async () => {
    const { caja } = dibujar(<Historial />, { contexto: { cliente: clienteHistorial() } })
    await hasta(() => caja.querySelector('.op-historial'))
    expect(caja.textContent).not.toContain('sale en las versiones anteriores')
  })
  it('sin publicaciones, lo dice', async () => {
    const { caja } = dibujar(<Historial />, { contexto: { cliente: clienteHistorial({ versiones: [] }) } })
    await hasta(() => caja.querySelector('.op-vacio'))
    expect(caja.textContent).toContain('Todavía no se ha publicado nada')
  })
  it('con la espera de 2 minutos: «Volver en 1:23», apagado y con el porqué', async () => {
    const { caja } = dibujar(<Historial />, { contexto: { cliente: clienteHistorial() }, publicacion: { ...REPOSO, espera: 83 } })
    await hasta(() => caja.querySelector('.op-historial'))
    const b = boton(caja, 'Volver en')
    expect(b.disabled).toBe(true)
    expect(b.textContent).toMatch(/^Volver en 1:23 a la versión 12$/)
    expect(document.getElementById(b.getAttribute('aria-describedby')).textContent).toBe('Se puede publicar una vez cada 2 minutos.')
  })
  it('mientras se publica y aún no han pasado los 2 minutos: la cuenta atrás (no un botón apagado sin más)', async () => {
    const { caja } = dibujar(<Historial />, { contexto: { cliente: clienteHistorial() }, publicacion: { ...REPOSO, fase: 'publicando', espera: 95 } })
    await hasta(() => caja.querySelector('.op-historial'))
    const b = boton(caja, 'Volver en')
    expect(b.disabled).toBe(true)
    expect(b.textContent).toMatch(/^Volver en 1:35 a la versión 12$/)
    expect(document.getElementById(b.getAttribute('aria-describedby')).textContent).toBe('Se puede publicar una vez cada 2 minutos.')
  })
  it('si pasan los 2 minutos y aún se está publicando, apagado y con el porqué', async () => {
    const { caja } = dibujar(<Historial />, { contexto: { cliente: clienteHistorial() }, publicacion: { ...REPOSO, fase: 'publicando', espera: 0 } })
    await hasta(() => caja.querySelector('.op-historial'))
    const b = boton(caja, 'Volver a esta versión')
    expect(b.disabled).toBe(true)
    expect(document.getElementById(b.getAttribute('aria-describedby')).textContent).toBe('Se está publicando: espera a que termine.')
  })
})

describe('«Volver a esta versión» (tablero L, 3)', () => {
  async function abrir(opciones = {}) {
    const cliente = clienteHistorial(opciones)
    const publicacion = { ...REPOSO, empezar: vi.fn(), esperar: vi.fn() }
    const m = dibujar(<Historial />, { contexto: { cliente }, publicacion })
    await hasta(() => m.caja.querySelector('.op-historial'))
    const disparador = boton(m.caja.querySelectorAll('.op-historial__fila')[1], 'Volver a esta versión')
    disparador.focus()
    await pulsar(disparador)
    const ventana = document.querySelector('[role="dialog"]')
    return { ...m, cliente, publicacion, disparador, ventana }
  }
  it('confirmación en negro con lo que pasa; el foco empieza en Cancelar', async () => {
    const { ventana } = await abrir()
    expect(ventana.querySelector('h2').textContent).toBe('¿Volver a la versión 12?')
    const texto = ventana.textContent
    expect(texto).toContain('Publicada por Mireia el 20/11 a las 17:05 · «Fotos nuevas de Retail».')
    expect(texto).toContain('La web enseñará otra vez esa versión, en 1–3 minutos.')
    expect(texto).toContain('Se guarda como versión 14: el historial no se borra y puedes volver a la 13.')
    expect(texto).toContain('El borrador no cambia.')
    expect(document.activeElement.textContent).toBe('Cancelar')
    const confirmar = boton(ventana, 'Volver a la versión 12')
    expect(confirmar.className).toContain('op-boton--principal')
    expect(confirmar.className).not.toContain('peligro')
    const ver = ventana.querySelector('a[target="_blank"]')
    expect(ver.getAttribute('href')).toBe('/admin/vista-previa/version/12/es')
    expect(ver.textContent.replace(/\s+/g, ' ').trim()).toBe('Ver la versión 12 antes (se abre en otra pestaña)')
  })
  it('B.2: Tab no sale de la ventana; Escape la cierra y el foco vuelve al botón', async () => {
    const { ventana, disparador } = await abrir()
    const enfocables = [...ventana.querySelectorAll('a[href], button:not([disabled])')]
    enfocables.at(-1).focus()
    await teclear('Tab')
    expect(ventana.contains(document.activeElement)).toBe(true)
    await teclear('Escape')
    expect(document.querySelector('[role="dialog"]')).toBe(null)
    expect(document.activeElement).toBe(disparador)
  })
  it('al confirmar: POST /publicar con { from }, y la barra empieza «Publicando la versión 12…»', async () => {
    const { ventana, cliente, publicacion } = await abrir()
    await pulsar(boton(ventana, 'Volver a la versión 12'))
    await hasta(() => publicacion.empezar.mock.calls.length > 0)
    expect(cliente.post).toHaveBeenCalledWith('/publicar', { from: 12 })
    expect(publicacion.empezar).toHaveBeenCalledWith(expect.objectContaining({ publicacion: { id: 14, tipo: 'republicar' } }), { vuelta: 12 })
    expect(document.querySelector('[role="dialog"]')).toBe(null)
  })
  it('si se acaba de publicar (429): lo dice en la ventana y la espera se pone en marcha', async () => {
    const { ventana, publicacion } = await abrir({ publicar: async () => { throw new ErrorPanel({ tipo: 'rechazo', status: 429, mensaje: 'Se acaba de publicar. Espera un poco y vuelve a intentarlo.', espera: 75 }) } })
    await pulsar(boton(ventana, 'Volver a la versión 12'))
    await hasta(() => ventana.querySelector('[role="alert"]'))
    expect(ventana.querySelector('[role="alert"]').textContent).toContain('Se acaba de publicar')
    expect(publicacion.esperar).toHaveBeenCalledWith(75)
    expect(publicacion.empezar).not.toHaveBeenCalled()
  })
})

describe('«Lo publicado no coincide con el borrador» (tablero J, tira 7)', () => {
  const ESTADO = { cambios_sin_publicar: false, no_coincide: true, publicado: { id: 14, fecha: '2026-11-29T18:00:00.000Z' }, cambios: { paginas: [], bloques: [], ajustes: [], otros: [] }, espera_publicar: 0 }
  it('el chip lo dice (y no «Todo publicado»), en ámbar, con la versión corta para el móvil', () => {
    const { caja, volver } = dibujar(<EstadoPublicacion estado={ESTADO} publicacion={REPOSO} />)
    const chip = caja.querySelector('.op-estado')
    expect(chip.className).toContain('op-estado--pendiente')
    expect(chip.querySelector('.op-estado__largo').textContent).toBe('Lo publicado no coincide con el borrador')
    expect(chip.querySelector('.op-estado__corto').textContent).toBe('No coincide')
    expect(caja.textContent).not.toContain('Todo publicado')
    // Aunque se siga cambiando el borrador, sigue diciendo lo mismo.
    volver(<EstadoPublicacion estado={{ ...ESTADO, cambios_sin_publicar: true }} publicacion={REPOSO} />)
    expect(caja.querySelector('.op-estado__largo').textContent).toBe('Lo publicado no coincide con el borrador')
    volver(<EstadoPublicacion estado={{ ...ESTADO, no_coincide: false }} publicacion={REPOSO} />)
    expect(caja.querySelector('.op-estado__largo').textContent).toBe('Todo publicado')
  })
  it('Publicar va en lima, y la ventana dice que la web enseña una versión anterior', () => {
    const { caja } = dibujar(<BotonPublicar estado={ESTADO} publicacion={REPOSO} abierta={false} alAbrir={() => {}} />)
    expect(caja.querySelector('button').className).not.toMatch(/sin-cambios/)
    expect(resumenCambios(ESTADO)).toBe('La web enseña una versión anterior: al publicar, enseñará otra vez el borrador.')
  })
  it('al volver a una versión, el chip dice «Publicando la versión 12…»', () => {
    const { caja } = dibujar(<EstadoPublicacion estado={ESTADO} publicacion={{ ...REPOSO, fase: 'publicando', vuelta: 12 }} />)
    expect(caja.querySelector('.op-estado__largo').textContent).toBe('Publicando la versión 12… la web cambia en 1–3 minutos')
    expect(caja.querySelector('.op-estado__corto').textContent).toBe('Publicando la versión 12…')
  })
  it('usePublicacion guarda la versión que vuelve', async () => {
    let p
    function Prueba() { p = usePublicacion({ estado: null, refrescarEstado: () => {}, leerVersion: async () => null, intervalo: 10_000 }); return null }
    dibujar(<Prueba />)
    await act(() => { p.empezar({ publicacion: { id: 14 }, construccion: 'lanzada', espera: 120 }, { vuelta: 12 }) })
    expect(p).toMatchObject({ fase: 'publicando', version: 14, vuelta: 12 })
    await act(() => { p.empezar({ publicacion: { id: 15 }, construccion: 'lanzada', espera: 120 }) })
    expect(p.vuelta).toBe(null)
  })
})

describe('«Ver»: la vista previa de una versión', () => {
  const sitio = construirSitio(filasSeed())
  it('direcciones: /admin/vista-previa/version/12/…', () => {
    expect(leerVersionVistaPrevia('version/12/es/stands')).toEqual({ version: 12, resto: 'es/stands' })
    expect(leerVersionVistaPrevia('es/stands')).toEqual({ version: null, resto: 'es/stands' })
    expect(leerVersionVistaPrevia('version/0/es')).toEqual({ version: null, resto: 'version/0/es' })
    expect(rutaVistaPreviaVersion(12, '/stands')).toBe('/admin/vista-previa/version/12/es/stands')
    expect(rutaVistaPreviaVersion(12, '/en/stands')).toBe('/admin/vista-previa/version/12/en/stands')
    expect(leerRuta('/admin/vista-previa/version/12/es/stands')).toEqual({ pantalla: 'vista_previa', params: { ruta: 'version/12/es/stands' } })
    expect(leerRuta('/admin/ajustes', '?abrir=historial')).toEqual({ pantalla: 'ajustes', params: { abrir: 'historial' } })
    expect(leerRuta('/admin/ajustes', '?abrir=otra')).toEqual({ pantalla: 'ajustes', params: {} })
    expect(rutaDe('ajustes', { abrir: 'historial' })).toBe('/admin/ajustes?abrir=historial')
  })
  it('carga esa versión (no el borrador), con su banda y los enlaces dentro de la versión', async () => {
    const cliente = { get: vi.fn(async (ruta) => (ruta === '/historial/12'
      ? { ok: true, sitio, version: { id: 12, fecha: '2026-11-20T16:05:00.000Z', por: 'm@x', nombre: 'Mireia', actual: false } }
      : { ok: true, sitio: null })) }
    const navegar = vi.fn()
    const { caja } = dibujar(<VistaPrevia params={{ ruta: 'version/12/es/stands' }} />, { contexto: { cliente, navegar } })
    await hasta(() => caja.querySelector('.op-banda-previa'))
    expect(cliente.get).toHaveBeenCalledWith('/historial/12')
    expect(cliente.get).not.toHaveBeenCalledWith('/vista-previa')
    const banda = caja.querySelector('.op-banda-previa')
    expect(banda.textContent).toContain('Versión 12 · publicada el 20/11 a las 17:05 por Mireia · no es el borrador ni la web de ahora')
    expect(banda.textContent).not.toContain('Vista previa del borrador')
    expect(boton(banda, 'Actualizar')).toBeUndefined()
    // Solo el español estaba encendido en esa versión: sin selector de idioma.
    expect(banda.querySelector('.op-banda-previa__idiomas')).toBe(null)
    expect(banda.querySelector('a.op-banda-previa__boton').getAttribute('href')).toBe('/admin/ajustes?abrir=historial')
    expect(caja.querySelector('.os-site h1')).toBeTruthy()
    // Un enlace interno de la web se queda dentro de la versión.
    const enlace = [...caja.querySelectorAll('.os-site a[href]')].find((a) => a.getAttribute('href').startsWith('/admin/vista-previa/'))
    expect(enlace.getAttribute('href')).toMatch(/^\/admin\/vista-previa\/version\/12\//)
    await pulsar(enlace)
    expect(navegar).toHaveBeenCalledWith(expect.stringMatching(/^\/admin\/vista-previa\/version\/12\//))
  })
})

describe('Ajustes: Historial y Redirecciones en su sitio', () => {
  const ajustes = { ajustes: { general: { value: {} }, contacto: { value: {} }, seo: { value: {} }, modulos: { value: {} }, interfaz: { value: {} } } }
  const cliente = () => ({ get: vi.fn(async (ruta) => {
    if (ruta === '/ajustes') return { ok: true, ...ajustes }
    if (ruta === '/historial') return { ok: true, versiones: VERSIONES, espera: 0 }
    if (ruta === '/redirecciones') return { ok: true, redirecciones: LISTA_REDIR, destinos: DESTINOS }
    if (ruta === '/paginas') return { ok: true, paginas: [] }
    if (ruta === '/media') return { ok: true, medios: [] }
    return { ok: true }
  }) })
  it('ya no dicen «Todavía no está disponible»; se abren y se cierran con su botón', async () => {
    const { caja } = dibujar(<Ajustes params={{}} />, { contexto: { cliente: cliente() } })
    await hasta(() => caja.querySelector('#aj-historial'))
    expect(caja.textContent).not.toContain('Todavía no está disponible')
    const abrir = caja.querySelector('#aj-historial').closest('section').querySelector('button[aria-expanded]')
    expect(abrir.getAttribute('aria-expanded')).toBe('false')
    expect(abrir.textContent).toBe('Abrir Historial de publicaciones')
    await pulsar(abrir)
    await hasta(() => caja.querySelector('.op-historial'))
    expect(abrir.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(abrir.getAttribute('aria-controls'))).toBeTruthy()
  })
  it('con ?abrir=historial (desde «Volver al panel»), el Historial abierto', async () => {
    const { caja } = dibujar(<Ajustes params={{ abrir: 'historial' }} />, { contexto: { cliente: cliente() } })
    await hasta(() => caja.querySelector('.op-historial'))
    expect(caja.querySelector('.op-redir')).toBe(null)
  })
})

describe('Redirecciones (tablero K)', () => {
  function clienteRedir({ post, del } = {}) {
    let lista = [...LISTA_REDIR]
    return {
      get: vi.fn(async () => ({ ok: true, redirecciones: lista, destinos: DESTINOS, ocupadas: ['/', '/stands', '/retail/oculta'], no_publicadas: ['/retail/oculta'] })),
      post: vi.fn(post ?? (async (_ruta, d) => {
        const r = { id: 'n1', desde: d.desde, hacia: d.hacia, automatica: false, fecha: new Date().toISOString(), version: null }
        lista = [...lista, r]
        return { ok: true, redireccion: r, acortadas: 0, quitadas: 0 }
      })),
      del: vi.fn(del ?? (async (ruta) => { const id = ruta.split('/').pop(); const r = lista.find((x) => x.id === id); lista = lista.filter((x) => x.id !== id); return { ok: true, borrada: r } })),
    }
  }
  it('la lista: desde, lleva a, tipo, desde cuándo; las automáticas sin botón', async () => {
    const { caja } = dibujar(<Redirecciones />, { contexto: { cliente: clienteRedir() } })
    await hasta(() => caja.querySelector('.op-redir'))
    const filas = [...caja.querySelectorAll('.op-redir__fila')]
    const dia = (iso) => fechaCorta(iso).replace(/, \d\d:\d\d$/, '')
    expect(filas[0].textContent).toBe(`Desde /escenografia→lleva a /eventosAutomática${dia(LISTA_REDIR[0].fecha)} · versión 10Se quita sola si vuelve a existir`)
    expect(filas[0].querySelector('button')).toBe(null)
    expect(filas[1].textContent).toContain('A mano')
    expect(filas[1].textContent).toContain(`${dia(LISTA_REDIR[1].fecha)} · versión 9`)
    expect(filas[2].textContent).toContain('· sin publicar')
    expect(boton(filas[1], 'Quitar').textContent).toBe('Quitar la redirección de /servicios-antiguos')
  })
  it('añadir: avisa del formato al salir del campo, sin llamar a la API', async () => {
    const cliente = clienteRedir()
    const { caja } = dibujar(<Redirecciones />, { contexto: { cliente } })
    await hasta(() => caja.querySelector('.op-redir__nueva'))
    const [desde, hacia] = caja.querySelectorAll('.op-redir__nueva input')
    escribir(desde, 'servicios antiguos')
    await act(() => { desde.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
    expect(desde.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(desde.getAttribute('aria-describedby')).textContent).toMatch(/empieza por \//)
    escribir(hacia, '/stands')
    await pulsar(boton(caja, 'Añadir'))
    expect(cliente.post).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(desde)
    expect(hacia.getAttribute('list')).toBeTruthy()
    expect([...document.getElementById(hacia.getAttribute('list')).options].map((o) => o.value)).toEqual(['/', '/stands'])
  })
  it('añadir: la guarda, limpia los campos y lo dice; los errores de la API van junto a su campo', async () => {
    let llamadas = 0
    const cliente = clienteRedir({ post: async (_r, d) => {
      llamadas += 1
      if (llamadas === 1) throw new ErrorPanel({ tipo: 'validacion', status: 400, mensaje: 'x', errores: [{ campo: 'desde', mensaje: 'Esa dirección es una página de la web: si la redirigieras, nadie podría verla.' }] })
      return { ok: true, redireccion: { id: 'n1', desde: d.desde, hacia: d.hacia, automatica: false, fecha: '', version: null }, acortadas: 1, quitadas: 0 }
    } })
    const { caja } = dibujar(<Redirecciones />, { contexto: { cliente } })
    await hasta(() => caja.querySelector('.op-redir__nueva'))
    const [desde, hacia] = caja.querySelectorAll('.op-redir__nueva input')
    escribir(desde, '/pagina-nueva-de-otra'); escribir(hacia, '/stands')
    await pulsar(boton(caja, 'Añadir'))
    await hasta(() => desde.getAttribute('aria-invalid') === 'true')
    expect(caja.textContent).toContain('nadie podría verla')
    expect(document.activeElement).toBe(desde)
    escribir(desde, 'https://outstandesign.com/vieja/')
    await pulsar(boton(caja, 'Añadir'))
    await hasta(() => caja.querySelector('.op-redir__aviso .op-aviso'))
    expect(cliente.post).toHaveBeenLastCalledWith('/redirecciones', { desde: '/vieja', hacia: '/stands' })
    expect(caja.querySelector('.op-redir__aviso').textContent).toBe('Añadida: /vieja lleva a /stands. Además, otra que llegaba a /vieja ahora va directa a /stands. Llegará a la web al publicar.')
    expect(desde.value).toBe('')
    expect(caja.querySelector('.op-redir__aviso').getAttribute('role')).toBe('status')
  })
  it('antes de enviar avisa de lo que no vale (sin llamar a la API): página real, oculta, a sí misma, repetida', async () => {
    const cliente = clienteRedir()
    const { caja } = dibujar(<Redirecciones />, { contexto: { cliente } })
    await hasta(() => caja.querySelector('.op-redir__nueva'))
    const [desde, hacia] = caja.querySelectorAll('.op-redir__nueva input')
    const casos = [
      ['/stands', '/', 'desde', /página de la web/],
      ['/vieja', '/vieja', 'hacia', /sí misma/],
      ['/vieja', '/retail/oculta', 'hacia', /oculta/],
      ['/vieja', '/no-existe', 'hacia', /no es una página/],
      ['/servicios-antiguos', '/', 'desde', /Ya hay una redirección/],
      ['/escenografia', '/', 'desde', /automática/],
    ]
    for (const [d, h, campo, texto] of casos) {
      escribir(desde, d); escribir(hacia, h)
      await pulsar(boton(caja, 'Añadir'))
      const input = campo === 'desde' ? desde : hacia
      expect(input.getAttribute('aria-invalid'), d).toBe('true')
      expect(caja.querySelector('.op-redir__nueva').textContent, d).toMatch(texto)
    }
    expect(cliente.post).not.toHaveBeenCalled()
  })
  it('quitar: al momento, con «Deshacer» (el foco va a él) que la vuelve a poner', async () => {
    const cliente = clienteRedir()
    const { caja } = dibujar(<Redirecciones />, { contexto: { cliente } })
    await hasta(() => caja.querySelector('.op-redir'))
    await pulsar(boton(caja, 'Quitar la redirección de /servicios-antiguos'))
    await hasta(() => boton(caja, 'Deshacer'))
    expect(cliente.del).toHaveBeenCalledWith('/redirecciones/r2')
    await hasta(() => document.activeElement === boton(caja, 'Deshacer'))
    expect(caja.querySelector('.op-redir__aviso').textContent).toContain('Quitada: /servicios-antiguos ya no lleva a /stands.')
    await hasta(() => !caja.textContent.includes('/servicios-antiguos →'))
    await pulsar(boton(caja, 'Deshacer'))
    await hasta(() => cliente.post.mock.calls.length === 1)
    expect(cliente.post).toHaveBeenCalledWith('/redirecciones', { desde: '/servicios-antiguos', hacia: '/stands' })
    await hasta(() => caja.querySelector('.op-redir__aviso').textContent.startsWith('Recuperada'))
  })
})

describe('fechas cortas', () => {
  const ahora = new Date('2026-11-29T20:00:00.000Z')
  it('«Hoy, 18:42», «Ayer», «28/11, 17:05» y de otro año con el año', () => {
    expect(fechaCorta('2026-11-29T17:42:00.000Z', { ahora })).toBe('Hoy, 18:42')
    expect(fechaCorta('2026-11-28T08:05:00.000Z', { ahora })).toBe('Ayer, 09:05')
    expect(fechaCorta('2026-11-27T16:05:00.000Z', { ahora })).toBe('27/11, 17:05')
    expect(fechaCorta('2025-11-27T16:05:00.000Z', { ahora })).toBe('27/11/2025, 17:05')
    expect(fechaCorta('2026-11-27T16:05:00.000Z', { ahora, conDe: true })).toBe('el 27/11 a las 17:05')
    expect(fechaCorta('2026-11-29T17:42:00.000Z', { ahora, conDe: true })).toBe('hoy a las 18:42')
    expect(fechaCorta(null)).toBe('—')
  })
})

describe('contraste (≥ 4,5:1) y tamaño (44 px) de lo nuevo', () => {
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
  const FILA = (x, actual = false) => `<ol class="op-historial"><li class="op-historial__fila${actual ? ' op-historial__fila--actual' : ''}">${x}</li></ol>`
  const REDIR = (x) => `<ul class="op-redir"><li class="op-redir__fila">${x}</li></ul>`
  const CASOS = [
    ['número de versión', FILA('<div class="op-historial__version"><span data-o class="op-historial__numero">Versión 13</span></div>', true)],
    ['En la web', FILA('<div class="op-historial__version"><span data-o class="op-insignia op-insignia--web">En la web</span></div>', true)],
    ['Vuelta a la 9', FILA('<div class="op-historial__version"><span data-o class="op-insignia op-insignia--gris">Vuelta a la 9</span></div>')],
    ['fecha', FILA('<div class="op-historial__datos"><span data-o class="op-historial__fecha">Hoy, 18:42</span></div>', true)],
    ['quién', FILA('<div class="op-historial__datos"><span data-o class="op-historial__quien">Silvana</span></div>')],
    ['Sin nota', FILA('<div class="op-historial__datos"><span data-o class="op-historial__nota op-historial__nota--sin">Sin nota</span></div>', true)],
    ['Ver', FILA('<div class="op-historial__acciones"><a data-o class="op-boton" href="#">Ver</a></div>'), true],
    ['Volver a esta versión', FILA('<div class="op-historial__acciones"><button data-o class="op-boton op-historial__volver">Volver a esta versión</button></div>'), true],
    ['Volver en 1:23', FILA('<div class="op-historial__acciones"><button data-o disabled class="op-boton op-historial__volver">Volver en 1:23</button></div>'), true],
    ['Volver a la versión (confirmación)', '<div class="op-modal"><div class="op-modal__pie"><button data-o class="op-boton op-boton--principal">Volver a la versión 12</button></div></div>', true],
    ['Ver la versión antes', '<div class="op-modal"><p><a data-o class="op-volver__ver" href="#">Ver la versión 12 antes</a></p></div>', true],
    ['chip «no coincide»', '<header class="op-barra"><div class="op-barra__estado"><span class="op-estado op-estado--pendiente" data-o>Lo publicado no coincide con el borrador</span></div></header>'],
    ['dirección', REDIR('<span class="op-redir__desde"><code data-o>/servicios-antiguos</code></span>')],
    ['flecha', REDIR('<span data-o class="op-redir__flecha">→</span>')],
    ['Automática', REDIR('<span class="op-redir__tipo"><span data-o class="op-insignia op-insignia--verde">Automática</span></span>')],
    ['A mano', REDIR('<span class="op-redir__tipo"><span data-o class="op-insignia op-insignia--gris">A mano</span></span>')],
    ['desde cuándo', REDIR('<span data-o class="op-redir__cuando">27/11 · versión 10</span>')],
    ['Se quita sola', REDIR('<span class="op-redir__acciones"><span data-o class="op-redir__sola">Se quita sola si vuelve a existir</span></span>')],
    ['Quitar', REDIR('<span class="op-redir__acciones"><button data-o class="op-boton">Quitar</button></span>'), true],
    ['cabecera de la lista', '<div class="op-redir__cabecera"><span data-o>Desde</span></div>'],
    ['Sin nota', FILA('<div class="op-historial__datos"><span data-o class="op-historial__nota op-historial__nota--sin">Sin nota</span></div>')],
    ['aviso con Deshacer', '<div class="op-redir__aviso"><div class="op-aviso op-aviso--verde"><p data-o>Quitada: /a ya no lleva a /b.</p></div></div>'],
    ['Deshacer', '<div class="op-redir__aviso"><div class="op-aviso op-aviso--verde"><button data-o class="op-boton">Deshacer</button></div></div>', true],
    ['etiqueta del formulario', '<form class="op-redir__nueva"><label data-o class="op-campo__etiqueta">Dirección antigua</label></form>'],
    ['ayuda del formulario', '<form class="op-redir__nueva"><div class="op-redir__campos"><p data-o class="op-ayuda">Una página de la web, por ejemplo /stands.</p></div></form>'],
    ['error del formulario', '<form class="op-redir__nueva"><p data-o class="op-error-campo">La dirección empieza por /.</p></form>'],
    ['campo', '<form class="op-redir__nueva"><input data-o class="op-entrada" value="/stands"></form>', true],
    ['Añadir', '<form class="op-redir__nueva"><button data-o class="op-boton op-boton--principal op-redir__anadir">Añadir</button></form>', true],
    ['banda de la versión', '<div class="op-banda-previa op-banda-previa--version"><p data-o class="op-banda-previa__texto">Versión 12</p></div>'],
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
    caja.innerHTML = `<div class="op-tarjeta">${html}</div>`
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

describe('Historial: «Ver» y «Volver a esta versión» caben en una línea', () => {
  it('la columna de los botones mide lo mismo en todas las filas y no parte los botones (escritorio)', () => {
    const reglas = cssPanel.slice(0, cssPanel.lastIndexOf('@media (max-width: 900px)'))
    expect(reglas).toMatch(/\.op-historial \{ --op-historial-acciones: 340px; \}/)
    expect(reglas).toMatch(/\.op-historial__acciones \{ width: var\(--op-historial-acciones\); \}/)
    expect(reglas).toMatch(/\.op-historial__acciones \.op-boton \{ white-space: nowrap; \}/)
  })
})

describe('menú lateral plegado: el nombre que sale al pasar el ratón no queda tapado', () => {
  it('el menú tiene su capa por encima del contenido y de la barra, y por debajo de las ventanas', () => {
    if (!document.getElementById('css-panel-menu')) {
      const s = document.createElement('style')
      s.id = 'css-panel-menu'
      s.textContent = cssPanel
      document.head.append(s)
    }
    const caja = document.createElement('div')
    caja.className = 'op-panel'
    caja.innerHTML = '<header class="op-barra"></header><div class="op-cuerpo op-cuerpo--plegado"><nav class="op-menu op-menu--plegado"></nav><main class="op-contenido"></main></div><div class="op-modal-fondo"></div>'
    document.body.append(caja)
    const z = (sel) => Number(getComputedStyle(caja.querySelector(sel)).zIndex)
    const menu = getComputedStyle(caja.querySelector('.op-menu'))
    expect(menu.position).toBe('sticky')
    expect(z('.op-menu')).toBeGreaterThan(z('.op-barra'))
    expect(z('.op-menu')).toBeLessThan(z('.op-modal-fondo'))
    caja.remove()
  })
})

describe('manual: Historial y Redirecciones escritos', () => {
  const textoDe = (x) => JSON.stringify(x)
  it('ya no están en «todavía no está disponible»', () => {
    for (const clave of ['ajustes', 'borrador-y-publicar']) {
      const fuera = (APARTADOS[clave].noDisponible ?? []).map((n) => n.titulo)
      expect(fuera, clave).not.toContain('Historial de publicaciones')
      expect(fuera, clave).not.toContain('Redirecciones')
    }
  })
  it('Ajustes tiene sus partes Historial y Redirecciones, con pasos y opciones; Borrador y publicar, la suya', () => {
    expect(hayApartado('ajustes#historial')).toBe(true)
    expect(hayApartado('ajustes#redirecciones')).toBe(true)
    expect(hayApartado('borrador-y-publicar#historial')).toBe(true)
    const partes = Object.fromEntries(APARTADOS.ajustes.partes.map((p) => [p.id, p]))
    expect(partes.historial.pasos.length).toBeGreaterThanOrEqual(3)
    expect(textoDe(partes.historial)).toContain('Volver a esta versión')
    expect(textoDe(partes.historial)).toContain('El borrador')
    expect(textoDe(partes.redirecciones)).toContain('Automática')
    expect(textoDe(partes.redirecciones)).toContain('Deshacer')
    expect(textoDe(APARTADOS['borrador-y-publicar'])).toContain('Lo publicado no coincide con el borrador')
  })
})

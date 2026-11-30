// Guardado automático, deshacer / rehacer y ordenar arrastrando en el editor
// de página y en el de bloques (especificación §3.0 y §3.4), en un navegador
// simulado (happy-dom) con los datos de seed/ y una API de mentira que guarda
// en memoria y comprueba la versión (updated_at) como la de verdad.
//  - escribir guarda solo, una vez, al dejar de escribir («Guardando…» → «Guardado»);
//  - la vista previa lo enseña al momento, sin esperar al guardado;
//  - Ctrl+Z / Ctrl+Mayús+Z / Ctrl+Y y los botones deshacen y rehacen (y se guarda);
//  - 409: «Mireia ha cambiado esta sección. Recargar», y no se vuelve a guardar;
//  - ocultar se guarda al momento y se deshace;
//  - ordenar arrastrando por el asa (y deshacerlo);
//  - los ajustes de la página y los bloques globales también se guardan solos.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, useCallback, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ContextoPanel } from '../../src/admin/contexto.js'
import { ErrorPanel } from '../../src/admin/api.js'
import { leerRuta, rutaDe } from '../../src/admin/rutas.js'
import EditorPagina from '../../src/admin/pantallas/EditorPagina.jsx'
import { EditorBloque } from '../../src/admin/pantallas/Bloques.jsx'
import { construirSitio } from '../../src/shared/sitio.js'
import { filasSeed } from '../ayuda/sitio-seed.js'
import { conTurnoTuyo } from '../ayuda/turno-de-prueba.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const MIREIA = 'mireia@outstand.test'
const YO = 'dev@outstand.local'

/** Una API de mentira con estado: guarda en memoria y da 409 con una versión vieja. */
function crearApi() {
  const filas = filasSeed()
  let reloj = 0
  const nueva = () => `2026-11-27T10:00:${String(reloj++).padStart(2, '0')}.000Z`
  for (const x of [...filas.paginas, ...filas.secciones, ...filas.bloques]) { x.updated_at = nueva(); x.updated_by = null }
  const bloquesPorId = () => new Map(filas.bloques.map((b) => [b.id, b]))
  const usos = (id) => filas.paginas.filter((p) => filas.secciones.some((s) => s.page_id === p.id && s.global_block_id === id))
    .map((p) => ({ page_id: p.id, internal_name: p.internal_name }))
  const seccion = (s) => {
    const b = s.global_block_id ? bloquesPorId().get(s.global_block_id) : null
    return structuredClone({ ...s, ...(b ? { bloque: { key: b.key, name: b.name, type: b.type, system: b.system } } : {}) })
  }
  const pagina = (id) => {
    const p = filas.paginas.find((x) => x.id === id)
    const secciones = filas.secciones.filter((s) => s.page_id === id).sort((a, b) => a.sort_order - b.sort_order).map(seccion)
    return structuredClone({ ...p, secciones })
  }
  const comprobar = (fila, version) => {
    if (fila.updated_at !== version) {
      throw new ErrorPanel({ tipo: 'conflicto', status: 409, mensaje: 'Otra persona ha cambiado esto.', actual: { updated_at: fila.updated_at, updated_by: fila.updated_by } })
    }
  }
  const get = vi.fn(async (ruta) => {
    if (ruta === '/vista-previa') return { ok: true, sitio: construirSitio(structuredClone(filas)) }
    if (ruta === '/paginas') return { ok: true, paginas: structuredClone(filas.paginas) }
    if (ruta === '/media') return { ok: true, medios: filas.medios }
    let m = ruta.match(/^\/paginas\/([a-z0-9_]+)$/)
    if (m) return { ok: true, pagina: pagina(m[1]) }
    m = ruta.match(/^\/bloques\/([a-z0-9_]+)$/)
    if (m) return { ok: true, bloque: structuredClone({ ...bloquesPorId().get(m[1]), usado_en: usos(m[1]) }) }
    throw new Error(`Ruta sin preparar en la prueba: ${ruta}`)
  })
  const guardar = vi.fn(async (ruta, cambios, version) => {
    let m = ruta.match(/^\/secciones\/([a-z0-9_]+)$/)
    if (m) {
      const s = filas.secciones.find((x) => x.id === m[1])
      comprobar(s, version)
      if (cambios.content?.titulo?.es?.length > 300) {
        throw new ErrorPanel({ tipo: 'validacion', status: 400, mensaje: 'Hay datos que no son válidos.', errores: [{ campo: 'content.titulo.es', mensaje: 'Es demasiado largo.' }] })
      }
      Object.assign(s, structuredClone(cambios), { updated_at: nueva(), updated_by: YO })
      return { ok: true, seccion: seccion(s) }
    }
    m = ruta.match(/^\/paginas\/([a-z0-9_]+)$/)
    if (m) {
      const p = filas.paginas.find((x) => x.id === m[1])
      comprobar(p, version)
      Object.assign(p, structuredClone(cambios), { updated_at: nueva(), updated_by: YO })
      return { ok: true, pagina: pagina(p.id) }
    }
    m = ruta.match(/^\/bloques\/([a-z0-9_]+)$/)
    if (m) {
      const b = filas.bloques.find((x) => x.id === m[1])
      comprobar(b, version)
      Object.assign(b, structuredClone(cambios), { updated_at: nueva(), updated_by: YO })
      return { ok: true, bloque: structuredClone({ ...b, usado_en: usos(b.id) }) }
    }
    throw new Error(`Guardado sin preparar: ${ruta}`)
  })
  const put = vi.fn(async (ruta, cuerpo) => {
    const m = ruta.match(/^\/paginas\/([a-z0-9_]+)\/secciones\/orden$/)
    if (!m) throw new Error(`PUT sin preparar: ${ruta}`)
    const actuales = filas.secciones.filter((s) => s.page_id === m[1])
    if (actuales.length !== cuerpo.ids.length || actuales.some((s) => !cuerpo.ids.includes(s.id))) {
      throw new ErrorPanel({ tipo: 'rechazo', status: 409, mensaje: 'Las secciones de la página han cambiado. Recarga e inténtalo de nuevo.' })
    }
    cuerpo.ids.forEach((id, i) => { filas.secciones.find((s) => s.id === id).sort_order = (i + 1) * 10 })
    return { ok: true, ids: cuerpo.ids }
  })
  const otra = vi.fn(async (ruta) => { throw new Error(`Escritura sin preparar: ${ruta}`) })
  /** Otra persona cambia una sección desde otro ordenador. */
  const mireiaCambia = (id, titulo) => {
    const s = filas.secciones.find((x) => x.id === id)
    s.content = { ...s.content, titulo: { es: titulo } }
    s.updated_at = nueva()
    s.updated_by = MIREIA
  }
  return { get, guardar, put, post: otra, del: otra, filas, mireiaCambia }
}

function Arnes({ inicial, cliente, espera }) {
  const [ruta, setRuta] = useState(() => {
    const u = new URL(inicial, 'http://localhost')
    return leerRuta(u.pathname, u.search)
  })
  // Como en App.jsx: la pantalla registra qué hacer antes de salir (recibe la dirección).
  const salida = useRef(null)
  const navegar = useCallback((href) => {
    if (salida.current && !salida.current(href)) return
    const u = new URL(href, 'http://localhost')
    setRuta(leerRuta(u.pathname, u.search))
  }, [])
  const registrarSalida = useCallback((fn) => { salida.current = fn }, [])
  const contexto = useMemo(() => ({
    cliente: conTurnoTuyo(cliente), idioma: 'es', navegar, ruta, registrarSalida, modulos: { blog: true, trabajos: true, newsletter: false },
    nombres: { [MIREIA]: 'Mireia' }, yo: { email: YO, entorno: 'local' }, idiomas: [], setIdioma: () => {},
    esperaGuardado: espera,
  }), [cliente, navegar, ruta, espera, registrarSalida])
  return (
    <ContextoPanel.Provider value={contexto}>
      <div className="op-panel">
        {ruta.pantalla === 'editor' ? <EditorPagina key={ruta.params.id} params={ruta.params} /> : null}
        {ruta.pantalla === 'bloque' ? <EditorBloque key={ruta.params.id} params={ruta.params} /> : null}
      </div>
    </ContextoPanel.Provider>
  )
}

let raiz
let errores
let consola
beforeEach(() => {
  document.body.innerHTML = '<div id="raiz"></div>'
  window.localStorage.clear()
  errores = []
  consola = vi.spyOn(console, 'error').mockImplementation((...a) => errores.push(a.map(String).join(' ')))
})
afterEach(async () => {
  if (raiz) await act(async () => raiz.unmount())
  raiz = null
  consola.mockRestore()
})

const dormir = (ms) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
// Espera por TIEMPO (no por intentos): en Windows, con todas las pruebas a la vez,
// cada vuelta tarda mucho más y 300 vueltas no llegaban (fase 4: «que se vea la
// vista previa» fallaba). Si la condición se cumple antes, no espera nada más.
async function esperar(condicion, texto = 'la condición', limiteMs = 10_000) {
  const fin = Date.now() + limiteMs
  while (Date.now() < fin) {
    if (condicion()) return
    await dormir(10)
  }
  if (condicion()) return
  throw new Error(`No se cumplió ${texto}`)
}

/** Abre una pantalla. Por defecto, con 40 ms de espera para el guardado (null = la de verdad, 1,5 s). */
async function abrir(ruta, { espera = 40, cliente = crearApi(), vista = true } = {}) {
  await act(async () => {
    raiz = createRoot(document.getElementById('raiz'))
    raiz.render(<Arnes inicial={ruta} cliente={cliente} espera={espera} />)
  })
  if (vista) await esperar(() => document.querySelector('.op-previa .os-site'), 'que se vea la vista previa')
  else await esperar(() => document.querySelector('.op-formulario'), 'que se vea el formulario')
  return cliente
}

const web = () => document.querySelector('.op-previa .os-site')
const estado = () => document.querySelector('.op-guardado')?.textContent ?? ''
const botonDeshacer = () => document.querySelector('button[aria-label^="Deshacer"]')
const botonRehacer = () => document.querySelector('button[aria-label^="Rehacer"]')
const boton = (texto, dentro = document) => [...dentro.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(texto))
const formulario = () => document.querySelector('.op-editor__formulario')
const campoConValor = (valor) => [...formulario().querySelectorAll('textarea, input[type="text"]')].find((c) => c.value === valor)

async function escribir(campo, valor) {
  const proto = campo.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(campo, valor)
    campo.dispatchEvent(new window.Event('input', { bubbles: true }))
  })
}
async function clic(el) {
  await act(async () => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })) })
}
async function tecla(key, { shift = false, meta = false, en = document.activeElement ?? document.body } = {}) {
  let ev
  await act(async () => {
    ev = new window.KeyboardEvent('keydown', { key, ctrlKey: !meta, metaKey: meta, shiftKey: shift, bubbles: true, cancelable: true })
    en.dispatchEvent(ev)
  })
  return ev
}

const h1Stands = () => web().querySelector('[data-seccion="pag_stands_s01"] h1').textContent
const tituloGuardado = (api) => api.filas.secciones.find((s) => s.id === 'pag_stands_s01').content.titulo.es

describe('guardado automático en el editor de página', () => {
  it('con la espera de verdad: se guarda una sola vez 1,5 s después de dejar de escribir', async () => {
    const api = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }), { espera: null })
    expect(estado()).toContain('Sin cambios')
    const leida = api.filas.secciones.find((x) => x.id === 'pag_stands_s01').updated_at
    const campo = campoConValor('Stands')
    for (const v of ['Stands n', 'Stands nu', 'Stands nuevos']) await escribir(campo, v)
    // La vista previa ya lo enseña; el guardado, todavía no.
    expect(h1Stands()).toBe('Stands nuevos')
    expect(estado()).toContain('Guardando…')
    await dormir(1000)
    expect(api.guardar).not.toHaveBeenCalled()
    await esperar(() => estado().includes('Guardado'), '«Guardado»')
    expect(api.guardar).toHaveBeenCalledTimes(1)
    const [ruta, cambios, version] = api.guardar.mock.calls[0]
    expect(ruta).toBe('/secciones/pag_stands_s01')
    expect(Object.keys(cambios)).toEqual(['content'])
    expect(cambios.content.titulo.es).toBe('Stands nuevos')
    expect(version).toBe(leida)
    expect(tituloGuardado(api)).toBe('Stands nuevos')
    expect(errores).toEqual([])
  })

  it('guardar dos veces seguidas usa la versión nueva (no da conflicto consigo mismo)', async () => {
    const api = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }))
    await escribir(campoConValor('Stands'), 'Uno')
    await esperar(() => api.guardar.mock.calls.length === 1 && estado().includes('Guardado'))
    await escribir(campoConValor('Uno'), 'Dos')
    await esperar(() => api.guardar.mock.calls.length === 2 && estado().includes('Guardado'))
    expect(api.guardar.mock.calls[1][2]).not.toBe(api.guardar.mock.calls[0][2])
    expect(tituloGuardado(api)).toBe('Dos')
  })

  it('al elegir otra sección se guarda al momento lo pendiente de la anterior', async () => {
    const api = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }), { espera: 10000 })
    await escribir(campoConValor('Stands'), 'Antes de cambiar')
    expect(api.guardar).not.toHaveBeenCalled()
    await clic(boton('3.', document.querySelector('.op-secciones')))
    await esperar(() => api.guardar.mock.calls.length === 1)
    expect(tituloGuardado(api)).toBe('Antes de cambiar')
  })

  it('un campo no válido (400): aviso junto al campo y no se guarda hasta corregirlo', async () => {
    const api = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }))
    await escribir(campoConValor('Stands'), 'x'.repeat(400))
    await esperar(() => estado().includes('revisa'))
    expect(formulario().querySelector('.op-error-campo').textContent).toMatch(/demasiado largo/)
    await dormir(150)
    expect(api.guardar).toHaveBeenCalledTimes(1)
    await escribir(campoConValor('x'.repeat(400)), 'Corto')
    await esperar(() => estado().includes('Guardado'))
    expect(tituloGuardado(api)).toBe('Corto')
    expect(formulario().querySelector('.op-error-campo')).toBeNull()
  })
})

describe('dos personas a la vez (409)', () => {
  it('si Mireia ha cambiado la sección: aviso con «Recargar», no se guarda nada más y Recargar trae lo suyo', async () => {
    const api = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }))
    api.mireiaCambia('pag_stands_s01', 'De Mireia')
    await escribir(campoConValor('Stands'), 'Mío')
    await esperar(() => formulario().textContent.includes('Mireia ha cambiado esta sección.'), 'el aviso de conflicto')
    expect(estado()).toContain('otra persona ha cambiado esto')
    expect(tituloGuardado(api)).toBe('De Mireia')
    // Seguir escribiendo no vuelve a intentarlo.
    await escribir(campoConValor('Mío'), 'Mío otra vez')
    await dormir(150)
    expect(api.guardar).toHaveBeenCalledTimes(1)
    expect(h1Stands()).toBe('Mío otra vez')
    // Recargar: se ve lo de Mireia, y desde ahí se puede seguir.
    await clic(boton('Recargar', formulario()))
    await esperar(() => campoConValor('De Mireia'), 'los datos de Mireia')
    expect(h1Stands()).toBe('De Mireia')
    expect(formulario().textContent).not.toContain('ha cambiado esta sección')
    await escribir(campoConValor('De Mireia'), 'De Mireia y mío')
    await esperar(() => estado().includes('Guardado'))
    expect(tituloGuardado(api)).toBe('De Mireia y mío')
  })
})

describe('deshacer y rehacer', () => {
  it('Ctrl+Z deshace (también en la vista previa) y se guarda; Ctrl+Mayús+Z y Ctrl+Y rehacen', async () => {
    const api = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }))
    expect(botonDeshacer().disabled).toBe(true)
    await escribir(campoConValor('Stands'), 'Primero')
    await esperar(() => estado().includes('Guardado'))
    await dormir(60) // una pausa: el siguiente cambio es otro paso
    await escribir(campoConValor('Primero'), 'Segundo')
    await esperar(() => estado().includes('Guardado') && tituloGuardado(api) === 'Segundo')
    expect(botonDeshacer().getAttribute('aria-label')).toBe('Deshacer: Cambio en «1. Título de página»')

    const ev = await tecla('z', { en: campoConValor('Segundo') })
    expect(ev.defaultPrevented).toBe(true)
    expect(campoConValor('Primero')).toBeTruthy()
    expect(h1Stands()).toBe('Primero')
    expect(document.querySelector('.op-edicion__aviso').textContent).toBe('Deshecho: Cambio en «1. Título de página»')
    await esperar(() => tituloGuardado(api) === 'Primero', 'que se guarde lo deshecho')

    await tecla('z')
    expect(h1Stands()).toBe('Stands')
    await esperar(() => tituloGuardado(api) === 'Stands')
    expect(botonDeshacer().disabled).toBe(true)

    await tecla('Z', { shift: true })
    expect(h1Stands()).toBe('Primero')
    await tecla('y')
    expect(h1Stands()).toBe('Segundo')
    expect(botonRehacer().disabled).toBe(true)
    await esperar(() => tituloGuardado(api) === 'Segundo')
  })

  it('con los botones, y en Mac con ⌘', async () => {
    await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }))
    await escribir(campoConValor('Stands'), 'Con botones')
    await clic(botonDeshacer())
    expect(h1Stands()).toBe('Stands')
    await clic(botonRehacer())
    expect(h1Stands()).toBe('Con botones')
    await tecla('z', { meta: true })
    expect(h1Stands()).toBe('Stands')
  })

  it('deshacer un cambio de otra sección vuelve a elegir esa sección', async () => {
    await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }))
    await escribir(campoConValor('Stands'), 'Cambiado')
    await clic(boton('3.', document.querySelector('.op-secciones')))
    expect(document.querySelector('.op-secciones__item--elegida .op-secciones__tipo').textContent).toMatch(/^3\./)
    await clic(botonDeshacer())
    expect(document.querySelector('.op-secciones__item--elegida .op-secciones__tipo').textContent).toMatch(/^1\./)
    expect(campoConValor('Stands')).toBeTruthy()
  })

  it('sin nada que deshacer, Ctrl+Z no se intercepta (el navegador hace lo suyo)', async () => {
    await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }))
    const ev = await tecla('z', { en: campoConValor('Stands') })
    expect(ev.defaultPrevented).toBe(false)
  })
})

describe('ocultar y ordenar', () => {
  it('ocultar se guarda al momento y se puede deshacer', async () => {
    const api = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s03' }), { espera: 10000 })
    expect(web().querySelector('[data-seccion="pag_stands_s03"]')).not.toBeNull()
    // Ojo de la fila elegida (una fila por sección: asa · nombre · ojo · «⋯»).
    await clic(document.querySelector('.op-secciones__item--elegida .op-secciones__ojo'))
    await esperar(() => api.guardar.mock.calls.length === 1, 'el guardado al momento')
    expect(api.guardar.mock.calls[0][1]).toEqual({ hidden: true })
    expect(document.querySelector('.op-secciones__item--elegida').textContent).toContain('· oculta')
    // La elegida se sigue viendo con el aviso; otra sección oculta, no.
    expect(document.querySelector('.op-previa').textContent).toContain('La sección elegida está oculta')
    await clic(botonDeshacer())
    await esperar(() => api.guardar.mock.calls.length === 2)
    expect(api.guardar.mock.calls[1][1]).toEqual({ hidden: false })
    expect(document.querySelector('.op-secciones__item--elegida').textContent).not.toContain('· oculta')
  })

  it('arrastrar por el asa cambia el orden (en la lista, la vista previa y la API) y se deshace', async () => {
    const api = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }))
    const lista = document.querySelector('.op-secciones')
    const items = [...lista.querySelectorAll('[data-arrastre]')]
    const antes = items.map((li) => li.getAttribute('data-arrastre'))
    // happy-dom no calcula el diseño: cajas de 50 px una debajo de otra.
    items.forEach((li, i) => { li.getBoundingClientRect = () => ({ top: i * 60, height: 50, bottom: i * 60 + 50, left: 0, right: 200, width: 200 }) })
    const asa = items[0].querySelector('[data-asa]')
    await act(async () => {
      asa.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientY: 25, pointerId: 1 }))
    })
    await act(async () => { window.dispatchEvent(new window.PointerEvent('pointermove', { clientY: 100, pointerId: 1 })) })
    expect(items[0].className).toContain('op-arrastre--moviendo')
    await act(async () => { window.dispatchEvent(new window.PointerEvent('pointermove', { clientY: 160, pointerId: 1 })) })
    await act(async () => { window.dispatchEvent(new window.PointerEvent('pointerup', { clientY: 160, pointerId: 1 })) })
    await esperar(() => api.put.mock.calls.length === 1, 'que se guarde el orden')
    const esperado = [antes[1], antes[2], antes[0], ...antes.slice(3)]
    expect(api.put.mock.calls[0][1]).toEqual({ ids: esperado })
    await esperar(() => [...lista.querySelectorAll('[data-arrastre]')].map((li) => li.getAttribute('data-arrastre')).join() === esperado.join())
    expect([...web().querySelectorAll('[data-seccion]')].map((e) => e.getAttribute('data-seccion')).slice(0, 3)).toEqual(esperado.slice(0, 3))
    expect(botonDeshacer().getAttribute('aria-label')).toBe('Deshacer: Mover «1. Título de página»')
    await clic(botonDeshacer())
    await esperar(() => api.put.mock.calls.length === 2)
    expect(api.put.mock.calls[1][1]).toEqual({ ids: antes })
  })

  it('Escape cancela el arrastre', async () => {
    const api = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }))
    const items = [...document.querySelectorAll('.op-secciones [data-arrastre]')]
    items.forEach((li, i) => { li.getBoundingClientRect = () => ({ top: i * 60, height: 50 }) })
    await act(async () => { items[0].querySelector('[data-asa]').dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, button: 0, clientY: 25 })) })
    await act(async () => { window.dispatchEvent(new window.PointerEvent('pointermove', { clientY: 160 })) })
    await tecla('Escape', { en: document.body })
    await act(async () => { window.dispatchEvent(new window.PointerEvent('pointerup', { clientY: 160 })) })
    await dormir(30)
    expect(api.put).not.toHaveBeenCalled()
  })

  it('con ↑ ↓ en el asa también se ordena (y el foco se queda en el asa) y se deshace', async () => {
    const api = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s02' }))
    const asa = document.querySelector('[data-asa="pag_stands_s02"]')
    expect(asa.tagName).toBe('BUTTON')
    expect(asa.getAttribute('aria-label')).toBe('Mover «2. Galería»: arrastra, o usa ↑ ↓')
    asa.focus()
    await act(async () => { asa.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true })) })
    await esperar(() => api.put.mock.calls.length === 1)
    expect(api.put.mock.calls[0][1].ids.slice(0, 2)).toEqual(['pag_stands_s02', 'pag_stands_s01'])
    await tecla('z', { en: document.body })
    await esperar(() => api.put.mock.calls.length === 2)
    expect(api.put.mock.calls[1][1].ids.slice(0, 2)).toEqual(['pag_stands_s01', 'pag_stands_s02'])
    await dormir(10)
    expect(document.activeElement?.getAttribute('data-asa')).toBe('pag_stands_s02')
  })

  it('el menú «⋯» de una fila: Añadir debajo, Duplicar, Copiar, Subir, Bajar y Borrar (aparte); con el teclado', async () => {
    const api = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }))
    const mas = document.querySelector('button[aria-label="Más acciones de «3. Texto»"]')
    expect(mas.getAttribute('aria-haspopup')).toBe('menu')
    await clic(mas)
    expect(mas.getAttribute('aria-expanded')).toBe('true')
    const opciones = () => [...document.querySelectorAll('[role="menu"] [role="menuitem"]')]
    expect(opciones().map((o) => o.textContent)).toEqual(['Añadir sección debajo', 'Duplicar', 'Copiar a otra página…', 'Subir', 'Bajar', 'Borrar…'])
    expect(document.activeElement).toBe(opciones()[0])
    // ↓ recorre las opciones; Esc cierra y devuelve el foco al botón.
    await act(async () => { document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })) })
    expect(document.activeElement).toBe(opciones()[1])
    await act(async () => { document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) })
    expect(document.querySelector('[role="menu"]')).toBe(null)
    expect(document.activeElement).toBe(mas)
    // «Bajar» guarda el orden nuevo.
    await clic(mas)
    await clic(opciones().find((o) => o.textContent === 'Bajar'))
    await esperar(() => api.put.mock.calls.length === 1, 'el orden')
    expect(api.put.mock.calls[0][1].ids.indexOf('pag_stands_s03')).toBe(3)
    // Lo que aún no existe no se enseña.
    expect(document.querySelector('.op-editor').textContent).not.toMatch(/fase \d/)
  })
})

describe('ajustes de la página y bloques globales', () => {
  it('los ajustes de la página se guardan solos (solo lo que cambia) y se deshacen', async () => {
    const api = await abrir(rutaDe('editor', { id: 'pag_stands', pestana: 'ajustes' }), { vista: false })
    const nombre = [...document.querySelectorAll('input[type="text"]')].find((c) => c.value === 'Stands')
    await escribir(nombre, 'Stands (servicio)')
    await esperar(() => estado().includes('Guardado'))
    const [ruta, cambios] = api.guardar.mock.calls[0]
    expect(ruta).toBe('/paginas/pag_stands')
    expect(cambios).toEqual({ internal_name: 'Stands (servicio)' })
    expect(document.querySelector('[data-titulo-pantalla]').textContent).toBe('Stands (servicio)')
    await clic(botonDeshacer())
    await esperar(() => api.guardar.mock.calls.length === 2)
    expect(api.guardar.mock.calls[1][1]).toEqual({ internal_name: 'Stands' })
  })

  it('un bloque global se guarda solo, también su nombre, y la vista previa lo enseña al momento', async () => {
    const api = await abrir(rutaDe('bloque', { id: 'blq_cta_contacto' }))
    const nombre = document.getElementById('bl-nombre')
    await escribir(nombre, 'CTA nueva')
    await esperar(() => estado().includes('Guardado'))
    expect(api.guardar.mock.calls[0][0]).toBe('/bloques/blq_cta_contacto')
    expect(api.guardar.mock.calls[0][1]).toEqual({ name: 'CTA nueva' })
    const textarea = formulario().querySelector('textarea')
    const antes = textarea.value
    await escribir(textarea, 'Texto de la CTA en vivo')
    expect(web().textContent).toContain('Texto de la CTA en vivo')
    await esperar(() => api.guardar.mock.calls.length === 2 && estado().includes('Guardado'))
    expect(Object.keys(api.guardar.mock.calls[1][1])).toEqual(['content'])
    await tecla('z', { en: document.body })
    expect(formulario().querySelector('textarea').value).toBe(antes)
  })
})

describe('árbol de páginas', () => {
  it('se ordena arrastrando dentro de su grupo, sin mover las páginas de otros grupos', async () => {
    const { default: Paginas } = await import('../../src/admin/pantallas/Paginas.jsx')
    const filas = filasSeed()
    const put = vi.fn(async () => ({ ok: true }))
    const cliente = {
      get: vi.fn(async (ruta) => {
        if (ruta === '/paginas') return { ok: true, paginas: structuredClone(filas.paginas).map((p) => ({ ...p, updated_at: 'v' })), plantillas: [] }
        throw new Error(`Ruta sin preparar: ${ruta}`)
      }),
      put, guardar: vi.fn(), post: vi.fn(), del: vi.fn(),
    }
    const contexto = { cliente, idioma: 'es', navegar: () => {}, registrarSalida: () => {}, modulos: {}, nombres: {}, yo: { email: YO } }
    await act(async () => {
      raiz = createRoot(document.getElementById('raiz'))
      raiz.render(<ContextoPanel.Provider value={contexto}><div className="op-panel"><Paginas /></div></ContextoPanel.Provider>)
    })
    await esperar(() => document.querySelector('[data-arrastre="pag_stands"]'), 'el árbol')
    // Los servicios (Stands, Retail, Escenografía) son un grupo; se mueve Stands al final.
    const lista = document.querySelector('[data-arrastre="pag_stands"]').parentElement
    const items = [...lista.children]
    expect(items.map((li) => li.getAttribute('data-arrastre'))).toEqual(['pag_stands', 'pag_retail', 'pag_escenografia'])
    items.forEach((li, i) => { li.getBoundingClientRect = () => ({ top: i * 60, height: 50 }) })
    await act(async () => { items[0].querySelector(':scope > .op-arbol__fila [data-asa]').dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, button: 0, clientY: 25 })) })
    await act(async () => { window.dispatchEvent(new window.PointerEvent('pointermove', { clientY: 200 })) })
    await act(async () => { window.dispatchEvent(new window.PointerEvent('pointerup', { clientY: 200 })) })
    await esperar(() => put.mock.calls.length === 1, 'que se guarde el orden')
    const [ruta, cuerpo] = put.mock.calls[0]
    expect(ruta).toBe('/paginas/orden')
    expect(cuerpo.parent_id).toBeNull()
    // Inicio, Trabajos, Nosotros, Contacto y Blog se quedan donde estaban.
    expect(cuerpo.ids).toEqual(['pag_inicio', 'pag_retail', 'pag_escenografia', 'pag_stands', 'pag_trabajos', 'pag_nosotros', 'pag_contacto', 'pag_blog'])
  })
})

// ── Fase 3, parte 4: el editor de texto con botones en el editor de página ──
describe('texto con formato en el editor de página (editor con botones)', () => {
  const cajaTexto = () => formulario().querySelector('.op-et__caja')
  const parrafosWeb = () => web().querySelector('[data-seccion="pag_stands_s03"] .os-rico').innerHTML
  const guardado = (api) => api.filas.secciones.find((s) => s.id === 'pag_stands_s03').content.texto.es
  function elegirTexto(aguja) {
    const c = cajaTexto()
    const w = document.createTreeWalker(c, 4)
    let t
    while ((t = w.nextNode()) && !t.nodeValue.includes(aguja));
    const i = t.nodeValue.indexOf(aguja)
    const r = document.createRange()
    r.setStart(t, i)
    r.setEnd(t, i + aguja.length)
    c.focus()
    document.getSelection().removeAllRanges()
    document.getSelection().addRange(r)
  }

  it('escribir cambia la vista previa al momento y se guarda solo; la negrita es otro paso; Ctrl+Z los deshace por orden', async () => {
    const api = await abrir('/admin/paginas/pag_stands?seccion=pag_stands_s03')
    expect(formulario().querySelector('textarea.op-entrada--codigo')).toBeNull()
    const original = guardado(api)
    // Escribir (como el navegador: cambia la caja y lanza «input»)
    await act(async () => {
      cajaTexto().querySelector('p').append(' ¡Nuevo!')
      cajaTexto().dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    expect(parrafosWeb()).toContain('¡Nuevo!')
    await esperar(() => guardado(api).includes('¡Nuevo!'), 'que se guarde lo escrito')
    // Negrita con Ctrl+B: un paso aparte
    elegirTexto('Diseñamos')
    await tecla('b', { en: cajaTexto() })
    expect(parrafosWeb()).toContain('<strong>Diseñamos</strong>')
    await esperar(() => guardado(api).includes('<strong>Diseñamos</strong>'), 'que se guarde la negrita')
    expect(botonDeshacer().getAttribute('aria-label')).toBe('Deshacer: Negrita en «3. Texto»')
    // Ctrl+Z en la caja: primero la negrita, luego lo escrito
    let ev = await tecla('z', { en: cajaTexto() })
    expect(ev.defaultPrevented).toBe(true)
    await esperar(() => !cajaTexto().innerHTML.includes('<strong>'), 'que se deshaga la negrita')
    expect(cajaTexto().innerHTML).toContain('¡Nuevo!')
    ev = await tecla('z', { en: cajaTexto() })
    await esperar(() => !cajaTexto().innerHTML.includes('¡Nuevo!'), 'que se deshaga lo escrito')
    expect(parrafosWeb()).not.toContain('¡Nuevo!')
    await esperar(() => guardado(api) === original, 'que se guarde como estaba')
    // Y rehacer
    await tecla('z', { en: cajaTexto(), shift: true })
    await esperar(() => cajaTexto().innerHTML.includes('¡Nuevo!'), 'que se rehaga lo escrito')
  })

  it('un enlace a otra página se guarda por id y la vista previa lleva a esa página', async () => {
    const api = await abrir('/admin/paginas/pag_stands?seccion=pag_stands_s03')
    await esperar(() => document.querySelector('[role="toolbar"]'), 'la barra del editor')
    elegirTexto('stands')
    await tecla('k', { en: cajaTexto() })
    const v = document.querySelector('[aria-modal="true"]')
    const select = v.querySelector('select')
    await esperar(() => select.querySelectorAll('option').length > 2, 'la lista de páginas')
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set.call(select, 'pag_retail')
      select.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    await clic(boton('Poner el enlace', v))
    await esperar(() => guardado(api).includes('href="pagina:pag_retail"'), 'que se guarde el enlace por id')
    const a = web().querySelector('[data-seccion="pag_stands_s03"] .os-rico a')
    expect(a.textContent).toBe('stands')
    expect(a.getAttribute('href')).toMatch(/\/retail$/)
  })
})

// Ajustes finos en el editor de página y en el de bloques (decisiones 18 y 19),
// en un navegador simulado (happy-dom) con los datos de seed/ y la misma API de
// mentira que tests/web/editor-guardado.test.jsx (guarda en memoria y da 409):
//  - interruptor «Ajustes finos»: un clic en la vista previa elige el elemento y
//    abre la tercera pestaña, que es el camino con el teclado;
//  - cada cifra se dibuja al momento en la vista previa y se guarda sola;
//  - deshacer: las flechas seguidas son un solo paso; restablecer también se deshace;
//  - Escritorio y Móvil por separado (el móvil hereda la mitad del aire);
//  - al quitar un elemento de una lista se quitan sus ajustes;
//  - errores junto al campo; el menú no tiene ajustes finos.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, useCallback, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ContextoPanel } from '../../src/admin/contexto.js'
import { ErrorPanel } from '../../src/admin/api.js'
import { leerRuta } from '../../src/admin/rutas.js'
import EditorPagina from '../../src/admin/pantallas/EditorPagina.jsx'
import { EditorBloque } from '../../src/admin/pantallas/Bloques.jsx'
import { construirSitio } from '../../src/shared/sitio.js'
import { filasSeed } from '../ayuda/sitio-seed.js'
import { PAUSA_FLECHAS } from '../../src/admin/finos.js'
import { conTurnoTuyo } from '../ayuda/turno-de-prueba.js'

// La racha de flechas se corta tras 0,7 s sin pulsar (y el historial junta los
// cambios seguidos mientras no pase la pausa del guardado). En Windows, con todas
// las pruebas a la vez, entre dos «pulsaciones» de la prueba llegaba a pasar más
// que eso y las tres flechas quedaban en tres pasos de deshacer. Aquí las pausas
// son más largas para que la prueba compruebe la regla, no la velocidad del equipo.
vi.mock('../../src/admin/finos.js', async (original) => ({ ...(await original()), PAUSA_FLECHAS: 4000 }))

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


/** Una tecla sin Ctrl (flechas, Esc). */
async function pulsar(key, { shift = false, en = document.activeElement ?? document.body } = {}) {
  await act(async () => { en.dispatchEvent(new window.KeyboardEvent('keydown', { key, shiftKey: shift, bubbles: true, cancelable: true })) })
}
const interruptor = () => document.querySelector('.op-previa__finos')
const pestanaFinos = () => [...document.querySelectorAll('[role="tab"]')].find((t) => t.textContent.startsWith('Ajustes finos'))
const cifra = (nombre) => [...document.querySelectorAll('.op-finos__cifra')].find((c) => c.querySelector('label').textContent === nombre)?.querySelector('input')
const enLaWeb = (seccion, elemento) => web().querySelector(`[data-seccion="${seccion}"] [data-os-fino="${elemento}"]`)
const finosGuardados = (api, id) => api.filas.secciones.find((s) => s.id === id).design.finos

async function encenderYElegir(seccion, elemento) {
  await clic(interruptor())
  expect(interruptor().getAttribute('aria-checked')).toBe('true')
  await clic(enLaWeb(seccion, elemento))
  await esperar(() => pestanaFinos()?.getAttribute('aria-selected') === 'true', 'que se abra la pestaña «Ajustes finos»')
}

describe('Interruptor y pestaña', () => {
  it('apagado, un clic elige la sección; encendido, el elemento (y abre su pestaña)', async () => {
    await abrir('/admin/paginas/pag_stands?seccion=pag_stands_s01')
    expect(interruptor().getAttribute('role')).toBe('switch')
    expect(interruptor().getAttribute('aria-checked')).toBe('false')
    // La vista previa del panel marca los elementos que se pueden ajustar; la web pública no (lo prueba finos-web).
    expect(enLaWeb('pag_stands_s01', 'titulo')).not.toBe(null)
    await encenderYElegir('pag_stands_s01', 'titulo')
    expect(boton('Título').getAttribute('aria-pressed')).toBe('true')
    expect(document.querySelector('.op-finos-capa__sel')).not.toBe(null)
    expect(document.querySelectorAll('.op-finos-capa__asa')).toHaveLength(4) // arriba, abajo y los dos lados
    // Nombre corto, sin la sección (fase 3, parte 5b): una sola etiqueta sobre la web.
    expect(document.querySelector('.op-finos-capa__nombre').textContent).toBe('Título')
    // Sin tarjeta flotante de Restablecer sobre la vista previa (no tapa la web).
    expect(document.querySelector('.op-finos-capa__acciones')).toBe(null)
    // Con el interruptor encendido no sale el marco de la sección: un solo recuadro cada vez.
    expect(document.querySelector('.op-previa__marca')).toBe(null)
    // Un clic en un elemento de otra sección elige esa sección y ese elemento.
    const otra = api.filas.secciones.find((s) => s.page_id === 'pag_stands' && s.type === 'texto')
    await clic(enLaWeb(otra.id, 'titulo'))
    await esperar(() => document.querySelector('#ed-formulario')?.textContent === 'Texto', 'que se elija la sección Texto')
    await esperar(() => pestanaFinos()?.getAttribute('aria-selected') === 'true', 'la pestaña en la otra sección')
    expect(boton('Título').getAttribute('aria-pressed')).toBe('true')
    // Esc lo suelta.
    document.querySelector('.op-previa__marco').focus()
    await pulsar('Escape')
    expect(document.querySelector('.op-finos-capa__sel')).toBe(null)
  })
})

let api
beforeEach(() => { api = crearApi() })

describe('Cifras, guardado automático y deshacer', () => {
  it('una cifra se ve al momento en la vista previa, se guarda sola y se deshace', async () => {
    await abrir('/admin/paginas/pag_stands?seccion=pag_stands_s01', { cliente: api })
    await encenderYElegir('pag_stands_s01', 'titulo')
    await escribir(cifra('Aire abajo'), '24')
    const h1 = enLaWeb('pag_stands_s01', 'titulo')
    expect(h1.className).toContain('os-fe-mb')
    expect(h1.style.getPropertyValue('--fe-b')).toBe('24')
    expect(h1.className).toContain('os-fm-mb') // el móvil hereda la mitad
    expect(h1.style.getPropertyValue('--fm-b')).toBe('12')
    await esperar(() => estado().includes('Guardado'), '«Guardado»')
    expect(finosGuardados(api, 'pag_stands_s01')).toEqual({ escritorio: { titulo: { aire_abajo: 24 } } })
    expect(botonDeshacer().getAttribute('aria-label')).toBe('Deshacer: Aire abajo de «Título» · escritorio en «1. Título de página»')
    await clic(botonDeshacer())
    await esperar(() => finosGuardados(api, 'pag_stands_s01') === undefined, 'que se guarde lo deshecho')
    expect(enLaWeb('pag_stands_s01', 'titulo').className).not.toContain('os-fe-mb')
  })

  it('las flechas seguidas son un solo paso de deshacer; Mayús, 10 px; tope en ámbar', async () => {
    // Pausa de guardado (y de historial) de 3 s, no de 40 ms: ver la nota de PAUSA_FLECHAS arriba.
    await abrir('/admin/paginas/pag_stands?seccion=pag_stands_s01', { cliente: api, espera: 3000 })
    await encenderYElegir('pag_stands_s01', 'titulo')
    await escribir(cifra('Aire abajo'), '20')
    await dormir(60)
    const marco = document.querySelector('.op-previa__marco')
    marco.focus()
    await pulsar('ArrowDown', { en: marco }) // pasa 1 px de abajo a arriba
    await pulsar('ArrowDown', { en: marco, shift: true })
    await pulsar('ArrowUp', { en: marco })
    expect(document.querySelector('.op-previa__aviso-finos').textContent).toBe('Título: Aire arriba: 10 px, Aire abajo: 10 px')
    await dormir(PAUSA_FLECHAS + 400) // la racha se corta al parar (en la web, 0,7 s; aquí, 4 s)
    await esperar(() => finosGuardados(api, 'pag_stands_s01')?.escritorio?.titulo?.aire_arriba === 10, 'que se guarden las flechas')
    expect(botonDeshacer().getAttribute('aria-label')).toBe('Deshacer: Mover «Título» · escritorio en «1. Título de página»')
    await clic(botonDeshacer())
    await esperar(() => finosGuardados(api, 'pag_stands_s01')?.escritorio?.titulo?.aire_arriba === undefined, 'deshacer las tres flechas de una vez')
    expect(finosGuardados(api, 'pag_stands_s01').escritorio.titulo).toEqual({ aire_abajo: 20 })
    // Tope: sin aire arriba, ↑ no hace nada y lo dice.
    marco.focus()
    await pulsar('ArrowUp', { en: marco })
    expect(document.querySelector('.op-previa__aviso-finos').className).toContain('op-previa__aviso-finos--tope')
    expect(document.querySelector('.op-previa__aviso-finos').textContent).toMatch(/^Tope: no queda aire arriba/)
  })

  it('a los lados: fija su ancho y se mueve dentro de su columna con los botones de la pestaña', async () => {
    await abrir('/admin/paginas/pag_stands?seccion=pag_stands_s01', { cliente: api })
    await encenderYElegir('pag_stands_s01', 'titulo')
    await escribir(cifra('Ancho'), '600')
    await clic(document.querySelector('button[aria-label^="Mover a la derecha"]'))
    // happy-dom no mide (la columna es 0): no hay hueco y lo dice, sin mover nada.
    expect(document.querySelector('.op-previa__aviso-finos').textContent).toBe('')
    await esperar(() => finosGuardados(api, 'pag_stands_s01')?.escritorio?.titulo?.ancho === 600, 'el ancho guardado')
    expect(finosGuardados(api, 'pag_stands_s01').escritorio.titulo.mover_x).toBeUndefined()
  })

  it('errores junto al campo y la pestaña marcada', async () => {
    await abrir('/admin/paginas/pag_stands?seccion=pag_stands_s01', { cliente: api })
    await encenderYElegir('pag_stands_s01', 'titulo')
    await escribir(cifra('Aire arriba'), '999')
    const campo = cifra('Aire arriba')
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(campo.getAttribute('aria-describedby').split(' ').at(-1)).textContent).toBe('Entre 0 y 400 px.')
  })
})

describe('Escritorio y móvil', () => {
  it('Móvil cambia la vista previa a 390, enseña lo heredado y guarda aparte', async () => {
    await abrir('/admin/paginas/pag_stands?seccion=pag_stands_s01', { cliente: api })
    await encenderYElegir('pag_stands_s01', 'titulo')
    await escribir(cifra('Aire abajo'), '30')
    // Un solo mando decide el dispositivo: la barra de la vista previa (la pestaña solo lo dice).
    expect(document.querySelector('.op-finos__dispositivos')).toBe(null)
    await clic(boton('Móvil', document.querySelector('.op-previa__barra')))
    expect(document.querySelector('.op-previa').getAttribute('data-ancho')).toBe('movil')
    expect(document.querySelector('.op-finos__dispositivo').textContent).toBe('Móvil')
    expect(cifra('Aire abajo').value).toBe('')
    expect(cifra('Aire abajo').getAttribute('placeholder')).toBe('15')
    expect(document.querySelector('.op-finos').textContent).toContain('Hereda del escritorio: 15 px')
    await escribir(cifra('Aire abajo'), '8')
    await esperar(() => finosGuardados(api, 'pag_stands_s01')?.movil, 'el ajuste del móvil')
    expect(finosGuardados(api, 'pag_stands_s01')).toEqual({ escritorio: { titulo: { aire_abajo: 30 } }, movil: { titulo: { aire_abajo: 8 } } })
    // Volver al escritorio no toca el móvil; la tableta ajusta el escritorio.
    await clic(boton('Tableta', document.querySelector('.op-previa__barra')))
    expect(document.querySelector('.op-finos__dispositivo').textContent).toBe('Escritorio · viendo la tableta')
  })

  it('Restablecer: el elemento en un dispositivo y toda la sección; se deshace', async () => {
    await abrir('/admin/paginas/pag_stands?seccion=pag_stands_s01', { cliente: api })
    await encenderYElegir('pag_stands_s01', 'titulo')
    await escribir(cifra('Aire abajo'), '30')
    await dormir(60)
    // Un solo «Restablecer», con lo que existe: aquí solo «Título» en escritorio, así que es un botón directo.
    expect(document.querySelector('.op-finos__restablecer').textContent).toBe('Restablecer«Título» en escritorio')
    await clic(document.querySelector('.op-finos__restablecer'))
    await esperar(() => finosGuardados(api, 'pag_stands_s01') === undefined, 'restablecido')
    expect(botonDeshacer().getAttribute('aria-label')).toBe('Deshacer: Restablecer «Título» · escritorio en «1. Título de página»')
    await clic(botonDeshacer())
    await esperar(() => finosGuardados(api, 'pag_stands_s01')?.escritorio?.titulo?.aire_abajo === 30, 'deshacer el restablecer')
    // Con otro elemento ajustado, «Restablecer» abre un menú con lo que existe.
    await clic(boton('Subtítulo', document.querySelector('.op-finos__elementos')))
    await escribir(cifra('Aire abajo'), '10')
    await dormir(60)
    await clic(document.querySelector('.op-finos__restablecer'))
    expect([...document.querySelectorAll('[role="menuitem"]')].map((b) => b.textContent)).toEqual(['«Subtítulo» en escritorio', 'Toda la sección'])
    await clic(boton('Toda la sección'))
    await esperar(() => finosGuardados(api, 'pag_stands_s01') === undefined, 'toda la sección')
    // La lista de secciones marca con un punto azul las que tienen ajustes.
    expect(document.querySelector('.op-secciones__finos')).toBe(null)
  })
})

describe('Listas, bloques y menú', () => {
  it('al quitar un elemento de una lista se quitan sus ajustes', async () => {
    const tarjetas = api.filas.secciones.find((s) => s.page_id === 'pag_stands' && s.type === 'tarjetas')
    const [primera] = tarjetas.content.tarjetas
    await abrir(`/admin/paginas/pag_stands?seccion=${tarjetas.id}`, { cliente: api })
    await encenderYElegir(tarjetas.id, `tarjetas.${primera.id}.titulo`)
    await escribir(cifra('Aire abajo'), '32')
    await esperar(() => finosGuardados(api, tarjetas.id), 'el ajuste de la tarjeta')
    expect(document.querySelector('.op-secciones__finos')).not.toBe(null)
    await clic(pestanaFinos().parentElement.querySelector('[role="tab"]'))
    await clic(document.querySelector('button[aria-label="Quitar el elemento 1"]'))
    await esperar(() => !api.filas.secciones.find((s) => s.id === tarjetas.id).content.tarjetas.some((t) => t.id === primera.id), 'que se quite la tarjeta')
    await esperar(() => finosGuardados(api, tarjetas.id) === undefined, 'que se quiten sus ajustes')
  })

  it('un bloque global se ajusta en Bloques (vale en todas las páginas); el menú no tiene ajustes finos', async () => {
    await abrir('/admin/bloques/blq_cifras', { cliente: api })
    expect(pestanaFinos()).not.toBe(undefined)
    expect(interruptor().disabled).toBe(false)
    await act(async () => raiz.unmount())
    raiz = null
    const menu = api.filas.bloques.find((b) => b.key === 'menu')
    await abrir(`/admin/bloques/${menu.id}`, { cliente: api })
    expect(pestanaFinos()).toBe(undefined)
    expect(interruptor().disabled).toBe(true)
  })
})

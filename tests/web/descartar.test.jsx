// «Descartar cambios de esta página» en el editor (especificación §7.3;
// decisión 28; tablero L, 1, 2 y 4), en un navegador simulado (happy-dom) con
// los datos de seed/ y una API de mentira que guarda en memoria, tiene una
// «versión publicada» de Stands y descarta como la de verdad:
//  - el botón solo existe con cambios publicados (ni sin cambios ni sin publicar);
//  - mientras se guarda, apagado y diciendo por qué;
//  - la confirmación en rojo con lo que se pierde, el foco en Cancelar, Tab
//    dentro y Escape que cierra y devuelve el foco (B.2);
//  - después: el aviso, la vista previa con lo publicado, deshacer vacío y la barra al día;
//  - 409 (dos personas a la vez) y los errores claros;
//  - los textos de «Se pierde:», el registro de actividad, el contraste y los 44 px.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { act, useCallback, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ContextoPanel } from '../../src/admin/contexto.js'
import { ErrorPanel } from '../../src/admin/api.js'
import { leerRuta, rutaDe } from '../../src/admin/rutas.js'
import EditorPagina from '../../src/admin/pantallas/EditorPagina.jsx'
import { construirSitio } from '../../src/shared/sitio.js'
import { copiaDePagina, diferencias, huella, frasesPerdidas, enumerar } from '../../src/shared/descartar.js'
import { crearHistorial } from '../../src/admin/historial.js'
import { frase } from '../../src/admin/formato.js'
import { contraste } from '../../src/shared/theme.js'
import { esquemaDe } from '../../src/shared/schemas/index.js'
import { filasSeed } from '../ayuda/sitio-seed.js'
import { conTurnoTuyo } from '../ayuda/turno-de-prueba.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const cssPanel = readFileSync('src/admin/admin.css', 'utf8')
const MIREIA = 'mireia@outstand.test'
const YO = 'dev@outstand.local'
const STANDS = 'pag_stands'

/**
 * API de mentira: el borrador en memoria y, aparte, «lo publicado» de cada
 * página (la copia privada). Descartar vuelve a ella, con la huella (409).
 */
function crearApi({ publicada = true } = {}) {
  const filas = filasSeed()
  let reloj = 0
  const nueva = () => `2026-11-30T10:00:${String(reloj++).padStart(2, '0')}.000Z`
  for (const x of [...filas.paginas, ...filas.secciones, ...filas.bloques]) { x.updated_at = nueva(); x.updated_by = null }
  const seccionesDe = (id) => filas.secciones.filter((s) => s.page_id === id).sort((a, b) => a.sort_order - b.sort_order)
  const copiaDe = (id) => copiaDePagina(filas.paginas.find((p) => p.id === id), seccionesDe(id))
  const publicado = publicada ? new Map(filas.paginas.map((p) => [p.id, structuredClone(copiaDe(p.id))])) : new Map()
  const bloques = () => new Map(filas.bloques.map((b) => [b.id, b]))
  const seccion = (s) => {
    const b = s.global_block_id ? bloques().get(s.global_block_id) : null
    return structuredClone({ ...s, ...(b ? { bloque: { key: b.key, name: b.name, type: b.type, system: b.system } } : {}) })
  }
  const pagina = (id) => structuredClone({ ...filas.paginas.find((x) => x.id === id), secciones: seccionesDe(id).map(seccion) })
  const nombre = (s) => (s.type === 'bloque_global' ? `Bloque global «${bloques().get(s.global_block_id)?.name}»` : esquemaDe(s.type)?.nombre ?? s.type)
  const estadoDescartar = (id) => {
    const copia = publicado.get(id)
    const actual = copiaDe(id)
    if (!copia) return { ok: true, disponible: false, motivo: 'nunca_publicada', mensaje: 'Esta página no está en la web.', perdidas: null, publicacion: null, huella: huella(actual) }
    const d = diferencias(copia, actual, nombre)
    return {
      ok: true, disponible: d.hay, motivo: d.hay ? null : 'sin_cambios', mensaje: d.hay ? null : 'Esta página no tiene cambios desde la última publicación.',
      perdidas: d.hay ? d : null, publicacion: { id: 13, fecha: new Date().toISOString(), por: YO }, huella: huella(actual),
    }
  }
  const comprobar = (fila, version) => {
    if (fila.updated_at !== version) throw new ErrorPanel({ tipo: 'conflicto', status: 409, mensaje: 'Otra persona ha cambiado esto.', actual: { updated_at: fila.updated_at, updated_by: fila.updated_by } })
  }
  const get = vi.fn(async (ruta) => {
    if (ruta === '/vista-previa') return { ok: true, sitio: construirSitio(structuredClone(filas)) }
    if (ruta === '/paginas') return { ok: true, paginas: structuredClone(filas.paginas) }
    if (ruta === '/media') return { ok: true, medios: filas.medios }
    let m = ruta.match(/^\/paginas\/([a-z0-9_]+)$/)
    if (m) return { ok: true, pagina: pagina(m[1]) }
    m = ruta.match(/^\/paginas\/([a-z0-9_]+)\/descartar$/)
    if (m) return estadoDescartar(m[1])
    throw new Error(`Ruta sin preparar en la prueba: ${ruta}`)
  })
  const guardar = vi.fn(async (ruta, cambios, version) => {
    let m = ruta.match(/^\/secciones\/([a-z0-9_]+)$/)
    if (m) {
      const s = filas.secciones.find((x) => x.id === m[1])
      comprobar(s, version)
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
    throw new Error(`Guardado sin preparar: ${ruta}`)
  })
  /** Si se pone, el POST de descartar falla con este error. */
  let fallo = null
  /** La última fila que ha cambiado otra persona (para el 409). */
  let ultimo = null
  const post = vi.fn(async (ruta, cuerpo) => {
    const m = ruta.match(/^\/paginas\/([a-z0-9_]+)\/descartar$/)
    if (!m) throw new Error(`POST sin preparar: ${ruta}`)
    if (fallo) throw fallo
    const e = estadoDescartar(m[1])
    if (e.huella !== cuerpo.huella) {
      throw new ErrorPanel({ tipo: 'conflicto', status: 409, mensaje: 'Otra persona ha cambiado esto.', actual: { updated_at: ultimo?.updated_at ?? null, updated_by: ultimo?.updated_by ?? null } })
    }
    const copia = structuredClone(publicado.get(m[1]))
    const { secciones, ...datos } = copia
    Object.assign(filas.paginas.find((p) => p.id === m[1]), datos)
    filas.secciones = [...filas.secciones.filter((s) => s.page_id !== m[1]), ...secciones.map((s) => ({ ...s, page_id: m[1] }))]
    return { ok: true, descartado: true, publicacion: e.publicacion, huella: huella(copiaDe(m[1])) }
  })
  const otra = vi.fn(async (ruta) => { throw new Error(`Escritura sin preparar: ${ruta}`) })
  const mireiaCambia = (id, titulo) => {
    const s = filas.secciones.find((x) => x.id === id)
    s.content = { ...s.content, titulo: { es: titulo } }
    s.updated_at = nueva()
    s.updated_by = MIREIA
    ultimo = s
  }
  return { get, guardar, post, put: otra, del: otra, filas, mireiaCambia, fallar: (e) => { fallo = e } }
}

function Arnes({ inicial, cliente, espera, refrescarEstado }) {
  const [ruta, setRuta] = useState(() => {
    const u = new URL(inicial, 'http://localhost')
    return leerRuta(u.pathname, u.search)
  })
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
    esperaGuardado: espera, refrescarEstado, estado: { publicado: { id: 13 } },
  }), [cliente, navegar, ruta, espera, registrarSalida, refrescarEstado])
  return (
    <ContextoPanel.Provider value={contexto}>
      <div className="op-panel">
        {ruta.pantalla === 'editor' ? <EditorPagina key={ruta.params.id} params={ruta.params} /> : null}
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
/** Espera por TIEMPO (Date.now), no por vueltas. */
async function esperar(condicion, texto = 'la condición', limiteMs = 10_000) {
  const fin = Date.now() + limiteMs
  while (Date.now() < fin) {
    if (condicion()) return
    await dormir(10)
  }
  if (condicion()) return
  throw new Error(`No se cumplió ${texto}`)
}

async function abrir({ espera = 40, cliente = crearApi(), seccion = 'pag_stands_s01' } = {}) {
  const refrescarEstado = vi.fn()
  await act(async () => {
    raiz = createRoot(document.getElementById('raiz'))
    raiz.render(<Arnes inicial={rutaDe('editor', { id: STANDS, seccion })} cliente={cliente} espera={espera} refrescarEstado={refrescarEstado} />)
  })
  await esperar(() => document.querySelector('.op-previa .os-site'), 'que se vea la vista previa')
  return { api: cliente, refrescarEstado }
}

const web = () => document.querySelector('.op-previa .os-site')
const h1Web = () => web().querySelector('[data-seccion="pag_stands_s01"] h1')?.textContent
const estado = () => document.querySelector('.op-guardado')?.textContent ?? ''
const botonDescartar = () => document.querySelector('.op-cabecera .op-descartar')
const insignia = () => [...document.querySelectorAll('.op-cabecera .op-insignia')].find((x) => /sin publicar/i.test(x.textContent))
const ventana = () => document.querySelector('[role="alertdialog"]')
const boton = (texto, dentro = document) => [...dentro.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(texto))
const formulario = () => document.querySelector('.op-editor__formulario')
const campoConValor = (valor) => [...formulario().querySelectorAll('textarea, input[type="text"]')].find((c) => c.value === valor)
const botonDeshacer = () => document.querySelector('button[aria-label^="Deshacer"]')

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
async function teclear(key, { shift = false } = {}) {
  await act(async () => {
    (document.activeElement ?? document.body).dispatchEvent(new window.KeyboardEvent('keydown', { key, shiftKey: shift, bubbles: true, cancelable: true }))
  })
}

/** Cambia el título de Stands y espera a que se guarde y a que salga «Descartar cambios». */
async function cambiarTitulo(api, texto = 'Stands cambiado') {
  await escribir(campoConValor('Stands'), texto)
  await esperar(() => estado().includes('Guardado'), '«Guardado»')
  await esperar(() => botonDescartar(), 'el botón «Descartar cambios»')
  return api
}

describe('el botón «Descartar cambios» (tablero L, 1): solo con cambios publicados', () => {
  it('sin cambios no sale (ni la insignia); con un cambio guardado, sale junto a «Cambios sin publicar»', async () => {
    const { api } = await abrir()
    await dormir(800)
    expect(api.get.mock.calls.some(([r]) => r === `/paginas/${STANDS}/descartar`)).toBe(true)
    expect(botonDescartar()).toBe(null)
    expect(insignia()).toBe(undefined)
    await cambiarTitulo(api)
    expect(botonDescartar().textContent).toBe('Descartar cambios')
    // No es rojo: lo rojo es la confirmación.
    expect(botonDescartar().className).not.toMatch(/peligro/)
    expect(botonDescartar().getAttribute('aria-haspopup')).toBe('dialog')
    expect(insignia().className).toContain('op-insignia--ambar')
    // «Sin publicar», como en el tablero L, 1; el lector de pantalla oye «Cambios sin publicar».
    expect(insignia().textContent).toBe('Cambios Sin publicar')
    expect(insignia().querySelector('.op-oculto').textContent).toBe('Cambios ')
    expect(errores).toEqual([])
  })

  it('en una página que nunca se ha publicado no sale, aunque tenga cambios', async () => {
    const { api } = await abrir({ cliente: crearApi({ publicada: false }) })
    await escribir(campoConValor('Stands'), 'Otro')
    await esperar(() => estado().includes('Guardado'))
    await dormir(900)
    expect(api.get.mock.calls.filter(([r]) => r === `/paginas/${STANDS}/descartar`).length).toBeGreaterThan(0)
    expect(botonDescartar()).toBe(null)
  })

  it('si el cambio se deshace (vuelve a como estaba), el botón se va', async () => {
    const { api } = await abrir()
    await cambiarTitulo(api)
    await clic(botonDeshacer())
    await esperar(() => estado().includes('Guardado') && api.filas.secciones.find((s) => s.id === 'pag_stands_s01').content.titulo.es === 'Stands')
    await esperar(() => !botonDescartar(), 'que se vaya el botón')
  })

  it('mientras se guarda, apagado y diciendo por qué (para el lector de pantalla)', async () => {
    const { api } = await abrir({ espera: 1500 })
    await escribir(campoConValor('Stands'), 'Uno')
    await esperar(() => estado().includes('Guardado'), '«Guardado»', 6000)
    await esperar(() => botonDescartar(), 'el botón')
    await escribir(campoConValor('Uno'), 'Dos')
    expect(estado()).toContain('Guardando')
    const b = botonDescartar()
    expect(b.disabled).toBe(true)
    const id = b.getAttribute('aria-describedby')
    expect(document.getElementById(id).textContent).toBe('Espera a que se guarde lo último que has cambiado.')
    await esperar(() => estado().includes('Guardado'), '«Guardado»', 6000)
    expect(botonDescartar().disabled).toBe(false)
    expect(api.guardar).toHaveBeenCalledTimes(2)
  })
})

describe('la confirmación (tablero L, 2)', () => {
  it('en rojo, con lo que se pierde sección por sección y los Ajustes de la página, y «No se puede deshacer»', async () => {
    const { api } = await abrir()
    await cambiarTitulo(api)
    // Otra sección oculta y un ajuste fino (como si se hubieran hecho en otro momento).
    api.filas.secciones.find((s) => s.id === 'pag_stands_s03').hidden = true
    const columnas = api.filas.secciones.find((s) => s.id === 'pag_stands_s04')
    columnas.design = { ...columnas.design, finos: { escritorio: { seccion: { aire_arriba: 120 } } } }
    await clic(botonDescartar())
    await esperar(() => ventana()?.querySelector('.op-descartar__lista'), 'la lista de lo que se pierde')
    const v = ventana()
    expect(v.getAttribute('aria-modal')).toBe('true')
    expect(v.querySelector('h2').textContent).toBe('¿Descartar los cambios de «Stands»?')
    expect(v.getAttribute('aria-labelledby')).toBe(v.querySelector('h2').id)
    expect(document.getElementById(v.getAttribute('aria-describedby')).textContent).toMatch(/^La página vuelve a estar como en la web \(versión 13, hoy a las \d\d:\d\d\)\.$/)
    expect([...v.querySelectorAll('.op-descartar__lista li')].map((li) => li.textContent)).toEqual([
      'Lo cambiado en 3 secciones: Título de página, Texto (ocultada) y Columnas (ajustes finos).',
    ])
    expect(v.querySelector('.op-descartar__aviso').textContent).toBe('No se puede deshacer. Las demás páginas, los bloques globales y las fotos no cambian.')
    const rojo = boton('Descartar los cambios', v)
    expect(rojo.className).toContain('op-boton--peligro')
  })

  it('el foco empieza en Cancelar; Tab no sale de la ventana; Escape la cierra y el foco vuelve al botón', async () => {
    const { api } = await abrir()
    await cambiarTitulo(api)
    botonDescartar().focus()
    await clic(botonDescartar())
    await esperar(() => ventana() && boton('Descartar los cambios', ventana()) && !boton('Descartar los cambios', ventana()).disabled)
    expect(document.activeElement.textContent).toBe('Cancelar')
    for (let i = 0; i < 8; i++) {
      await teclear('Tab')
      expect(ventana().contains(document.activeElement), `Tab ${i + 1}`).toBe(true)
    }
    for (let i = 0; i < 5; i++) {
      await teclear('Tab', { shift: true })
      expect(ventana().contains(document.activeElement), `Mayús+Tab ${i + 1}`).toBe(true)
    }
    await teclear('Escape')
    expect(ventana()).toBe(null)
    expect(document.activeElement).toBe(botonDescartar())
    expect(api.post).not.toHaveBeenCalled()
  })

  it('Cancelar no descarta nada', async () => {
    const { api } = await abrir()
    await cambiarTitulo(api)
    await clic(botonDescartar())
    await esperar(() => ventana())
    await clic(boton('Cancelar', ventana()))
    expect(ventana()).toBe(null)
    expect(api.post).not.toHaveBeenCalled()
    expect(h1Web()).toBe('Stands cambiado')
  })
})

describe('después de descartar (tablero L, 4)', () => {
  it('el aviso, la vista previa con lo publicado, deshacer vacío, la barra al día y el foco en el nombre de la página', async () => {
    const { api, refrescarEstado } = await abrir()
    await cambiarTitulo(api)
    expect(h1Web()).toBe('Stands cambiado')
    expect(botonDeshacer().disabled).toBe(false)
    await clic(botonDescartar())
    await esperar(() => ventana() && !boton('Descartar los cambios', ventana()).disabled)
    await clic(boton('Descartar los cambios', ventana()))
    await esperar(() => !ventana(), 'que se cierre la ventana')
    expect(api.post).toHaveBeenCalledWith(`/paginas/${STANDS}/descartar`, { huella: expect.stringMatching(/^[0-9a-f]{16}$/) })
    await esperar(() => document.querySelector('.op-descartado'), 'el aviso')
    expect(document.querySelector('.op-descartado').getAttribute('role')).toBe('status')
    expect(document.querySelector('.op-descartado p').textContent).toBe('Cambios descartados: «Stands» está como en la web.')
    await esperar(() => h1Web() === 'Stands', 'la vista previa con lo publicado')
    expect(campoConValor('Stands')).toBeTruthy()
    // Deshacer no puede devolver lo descartado.
    expect(botonDeshacer().disabled).toBe(true)
    expect(refrescarEstado).toHaveBeenCalled()
    await esperar(() => !botonDescartar(), 'que se vaya el botón')
    expect(insignia()).toBe(undefined)
    expect(document.activeElement?.hasAttribute('data-titulo-pantalla')).toBe(true)
    // Y se puede seguir editando: el guardado usa la versión nueva.
    await escribir(campoConValor('Stands'), 'Después')
    await esperar(() => estado().includes('Guardado'))
    expect(api.filas.secciones.find((s) => s.id === 'pag_stands_s01').content.titulo.es).toBe('Después')
    expect(errores).toEqual([])
  })

  it('si la sección elegida era nueva (ya no existe), el editor elige otra sin romperse', async () => {
    const api = crearApi()
    api.filas.secciones.push({ ...structuredClone(api.filas.secciones.find((s) => s.id === 'pag_stands_s03')), id: 'nueva_seccion', sort_order: 15, updated_at: '2026-11-30T11:00:00.000Z' })
    await abrir({ cliente: api, seccion: 'nueva_seccion' })
    await esperar(() => botonDescartar(), 'el botón')
    await clic(botonDescartar())
    await esperar(() => ventana()?.querySelector('.op-descartar__lista'))
    expect(ventana().querySelector('.op-descartar__lista').textContent).toContain('La sección nueva «Texto».')
    await clic(boton('Descartar los cambios', ventana()))
    await esperar(() => document.querySelector('.op-descartado'))
    await esperar(() => !document.querySelector('[data-seccion="nueva_seccion"]'), 'que la sección nueva desaparezca')
    expect(document.querySelector('.op-secciones__item--elegida')).toBeTruthy()
    expect(errores).toEqual([])
  })

  it('el aviso se puede cerrar y se va solo', async () => {
    const { api } = await abrir()
    await cambiarTitulo(api)
    await clic(botonDescartar())
    await esperar(() => ventana() && !boton('Descartar los cambios', ventana()).disabled)
    await clic(boton('Descartar los cambios', ventana()))
    await esperar(() => document.querySelector('.op-descartado'))
    const cerrar = document.querySelector('.op-descartado button')
    expect(cerrar.getAttribute('aria-label')).toBe('Cerrar el aviso')
    await clic(cerrar)
    expect(document.querySelector('.op-descartado')).toBe(null)
  })
})

describe('errores', () => {
  it('dos personas a la vez: si Mireia cambia la página con la ventana abierta, 409 con «Recargar» y no se descarta', async () => {
    const { api } = await abrir()
    await cambiarTitulo(api)
    await clic(botonDescartar())
    await esperar(() => ventana() && !boton('Descartar los cambios', ventana()).disabled)
    api.mireiaCambia('pag_stands_s03', 'Lo de Mireia')
    await clic(boton('Descartar los cambios', ventana()))
    await esperar(() => ventana().querySelector('.op-aviso'), 'el aviso del conflicto')
    expect(ventana().querySelector('.op-aviso').textContent).toMatch(/^Mireia ha cambiado esta página\./)
    expect(api.filas.secciones.find((s) => s.id === 'pag_stands_s03').content.titulo.es).toBe('Lo de Mireia')
    // Recargar vuelve a leer qué se pierde (ahora también lo de Mireia).
    await clic(boton('Recargar', ventana()))
    await esperar(() => !ventana().querySelector('.op-aviso--ambar') && /Texto/.test(ventana().querySelector('.op-descartar__lista')?.textContent ?? ''))
    await clic(boton('Descartar los cambios', ventana()))
    await esperar(() => document.querySelector('.op-descartado'))
  })

  it('un error claro de la API (la dirección la usa otra página) se enseña en la ventana', async () => {
    const { api } = await abrir()
    await cambiarTitulo(api)
    api.fallar(new ErrorPanel({ tipo: 'rechazo', status: 409, mensaje: 'La dirección /stands la usa ahora «Retail». Cambia la dirección de esa página y vuelve a intentarlo.' }))
    await clic(botonDescartar())
    await esperar(() => ventana() && !boton('Descartar los cambios', ventana()).disabled)
    await clic(boton('Descartar los cambios', ventana()))
    await esperar(() => ventana().querySelector('.op-aviso'))
    expect(ventana().querySelector('.op-aviso').textContent).toContain('La dirección /stands la usa ahora «Retail».')
    expect(boton('Descartar los cambios', ventana()).disabled).toBe(false)
  })
})

describe('«Se pierde:» (shared/descartar.js)', () => {
  const S = (id, o = {}) => ({ id, type: 'texto', hidden: false, design: {}, content: { titulo: { es: id } }, schema_version: 1, sort_order: 0, ...o })
  const P = (secciones, o = {}) => ({ id: 'p', kind: 'servicio', parent_id: null, internal_name: 'Stands', title: { es: 'Stands' }, slug: { es: 'stands' }, seo: {}, meta: {}, header_style: 'clara', visible: true, show_in_lists: true, secciones, ...o })
  const nombre = (s) => ({ texto: 'Texto', galeria: 'Galería', columnas: 'Columnas', tarjetas: 'Tarjetas' })[s.type] ?? s.type

  it('el ejemplo del tablero L, 2', () => {
    const antes = P([S('a', { type: 'titulo_pagina' }), S('b', { type: 'galeria' }), S('c', { type: 'columnas' })], { seo: { es: { description: 'Antes' } } })
    const ahora = P([
      S('a', { type: 'titulo_pagina', content: { titulo: { es: 'Otro' } } }), S('b', { type: 'galeria', design: { columnas: 2 } }),
      S('c', { type: 'columnas', content: { x: 1 } }), S('d', { type: 'tarjetas' }),
    ], { slug: { es: 'stands-2' }, seo: { es: { description: 'Después' } } })
    const d = diferencias(antes, ahora, (s) => ({ titulo_pagina: 'Título de página', ...{ galeria: 'Galería', columnas: 'Columnas', tarjetas: 'Tarjetas' } })[s.type])
    expect(frasesPerdidas(d)).toEqual([
      'Lo cambiado en 3 secciones: Título de página, Galería (diseño) y Columnas.',
      'La sección nueva «Tarjetas».',
      'Los cambios de los Ajustes de la página (dirección y descripción para buscadores).',
    ])
  })
  it('plurales, borradas que vuelven, orden, varias partes y nombres repetidos', () => {
    const antes = P([S('a'), S('b'), S('c'), S('x'), S('y')])
    const ahora = P([S('b'), S('a', { hidden: true, design: { finos: { escritorio: {} }, fondo: 'lima' } }), S('n1', { type: 'galeria' }), S('n2', { type: 'galeria' })], { visible: false, header_style: 'oscura' })
    const d = diferencias(antes, ahora, nombre)
    expect(d.orden).toBe(true)
    expect(frasesPerdidas(d)).toEqual([
      'Lo cambiado en 1 sección: Texto (diseño, ajustes finos y ocultada).',
      'Las 2 secciones nuevas: «Galería (n.º 3)» y «Galería (n.º 4)».',
      'El borrado de 3 secciones («Texto (n.º 3)», «Texto (n.º 4)» y «Texto (n.º 5)»): vuelven a la página.',
      'El orden nuevo de las secciones.',
      'Los cambios de los Ajustes de la página (cabecera y visible u oculta).',
    ])
  })
  it('una sección que se vuelve a mostrar, contenido y diseño, buscadores e imagen para compartir', () => {
    const antes = P([S('a', { hidden: true })], { seo: { es: { title: 'T' }, imagen: { media: 'm1' }, noindex: false } })
    const ahora = P([S('a', { hidden: false, content: { z: 1 }, design: { fondo: 'oscuro' } })], { seo: { es: { title: 'T2' }, imagen: { media: 'm2' }, noindex: true }, internal_name: 'Otro' })
    expect(frasesPerdidas(diferencias(antes, ahora, nombre))).toEqual([
      'Lo cambiado en 1 sección: Texto (contenido, diseño y vuelve a verse).',
      'Los cambios de los Ajustes de la página (nombre, título para buscadores, imagen para compartir y aparecer en buscadores).',
    ])
  })
  it('sin cambios: nada', () => {
    const p = P([S('a'), S('b')])
    const d = diferencias(p, structuredClone(p), nombre)
    expect(d.hay).toBe(false)
    expect(frasesPerdidas(d)).toEqual([])
  })
  it('la huella cambia con cualquier cambio y no con las fechas ni con quién', () => {
    const p = P([S('a'), S('b')])
    expect(huella(p)).toMatch(/^[0-9a-f]{16}$/)
    expect(huella({ ...p, updated_at: 'x', updated_by: 'y', secciones: p.secciones.map((s) => ({ ...s, updated_at: 'z' })) })).toBe(huella(p))
    expect(huella(P([S('b'), S('a')]))).not.toBe(huella(p))
    expect(huella(P([S('a', { hidden: true }), S('b')]))).not.toBe(huella(p))
  })
  it('enumerar', () => {
    expect(enumerar([])).toBe('')
    expect(enumerar(['a'])).toBe('a')
    expect(enumerar(['a', 'b'])).toBe('a y b')
    expect(enumerar(['a', 'b', 'c'])).toBe('a, b y c')
  })
})

describe('deshacer y el registro de actividad', () => {
  it('el historial se puede vaciar (no se puede volver a lo descartado)', () => {
    const h = crearHistorial()
    const aplicar = vi.fn()
    h.valor({ clave: 'a', antes: 1, despues: 2, etiqueta: 'x', aplicar, agrupar: false })
    h.valor({ clave: 'b', antes: 1, despues: 2, etiqueta: 'y', aplicar, agrupar: false })
    expect(h.puedeDeshacer).toBe(true)
    h.vaciar()
    expect(h.puedeDeshacer).toBe(false)
    expect(h.puedeRehacer).toBe(false)
    expect(h.tamano).toEqual({ atras: 0, adelante: 0 })
  })
  it('Seguridad › Registro de actividad: «Silvana descartó los cambios de una página»', () => {
    const nombres = { 'silvana@outstand.test': 'Silvana' }
    expect(frase({ actor: 'silvana@outstand.test', action: 'editar', entity: 'pagina', detail: { descartar: true } }, nombres)).toBe('Silvana descartó los cambios de una página')
    expect(frase({ actor: 'silvana@outstand.test', action: 'editar', entity: 'pagina', detail: { campos: ['title'] } }, nombres)).toBe('Silvana cambió una página')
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
  const VENTANA = (x) => `<div class="op-modal op-descartar__ventana"><div class="op-modal__cuerpo">${x}</div></div>`
  const CASOS = [
    ['botón Descartar cambios', '<header class="op-cabecera"><div class="op-cabecera__acciones"><button data-o class="op-boton op-descartar">Descartar cambios</button></div></header>', true],
    ['botón apagado mientras se guarda', '<header class="op-cabecera"><div class="op-cabecera__acciones"><button data-o disabled class="op-boton op-descartar">Descartar cambios</button></div></header>', true],
    ['insignia Sin publicar', '<header class="op-cabecera"><span data-o class="op-insignia op-insignia--ambar">Sin publicar</span></header>'],
    ['dirección en las migas', '<header class="op-cabecera op-cabecera--editor"><p class="op-cabecera__migas">Páginas › Servicio · <span data-o class="op-arbol__ruta">/stands</span></p></header>'],
    ['Se pierde:', VENTANA('<p data-o class="op-descartar__titulo">Se pierde:</p>')],
    ['lista de lo que se pierde', VENTANA('<ul class="op-descartar__lista"><li data-o>La sección nueva «Tarjetas».</li></ul>')],
    ['No se puede deshacer', VENTANA('<div class="op-descartar__aviso"><p data-o><strong>No se puede deshacer.</strong></p></div>')],
    ['Cancelar', '<div class="op-modal"><div class="op-modal__pie"><button data-o class="op-boton">Cancelar</button></div></div>', true],
    ['Descartar los cambios (rojo)', '<div class="op-modal"><div class="op-modal__pie"><button data-o class="op-boton op-boton--peligro">Descartar los cambios</button></div></div>', true],
    ['aviso Cambios descartados', '<div class="op-descartado"><p data-o>Cambios descartados: «Stands» está como en la web.</p></div>'],
    ['cerrar el aviso', '<div class="op-descartado"><button data-o class="op-boton op-boton--icono op-descartado__cerrar">✕</button></div>', true],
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
      if (control) {
        expect(parseFloat(e.minHeight), `min-height ${e.minHeight}`).toBeGreaterThanOrEqual(44)
        if (o.classList.contains('op-boton--icono')) expect(parseFloat(e.minWidth || e.width), `ancho ${e.minWidth}`).toBeGreaterThanOrEqual(44)
      }
    } finally {
      caja.remove()
    }
  })

  it('en el móvil, el aviso a lo ancho (dentro del @media del final)', () => {
    const movil = cssPanel.slice(cssPanel.lastIndexOf('@media (max-width: 900px)'))
    expect(movil).toMatch(/\.op-descartado \{ left: 16px; right: 16px;/)
  })
})

// Vista previa en vivo del editor (especificación §3.4, §3.6 y §8.2), en un
// navegador simulado (happy-dom) con los datos de seed/ y una API de mentira:
//  - refleja un cambio del formulario SIN guardar;
//  - un clic en una sección de la vista previa la elige en el formulario, y la
//    elegida se marca;
//  - Escritorio 1440 · Tableta 820 · Móvil 390, y ES · EN · CA;
//  - los enlaces de dentro no navegan;
//  - lo mismo en Bloques globales (el bloque en una página donde se usa o en una
//    página de ejemplo);
//  - en el móvil, la vista previa se abre con un botón.
// Que la versión móvil se vea de verdad (container queries) lo comprueba el
// recorrido con Chrome sin pantalla (docs/fase2-parte2.md): happy-dom no
// calcula el diseño.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, useCallback, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ContextoPanel } from '../../src/admin/contexto.js'
import { leerRuta, rutaDe } from '../../src/admin/rutas.js'
import EditorPagina from '../../src/admin/pantallas/EditorPagina.jsx'
import { EditorBloque } from '../../src/admin/pantallas/Bloques.jsx'
import { construirSitio } from '../../src/shared/sitio.js'
import { filasSeed, ID_BLOQUE_SISTEMA } from '../ayuda/sitio-seed.js'
import { conTurnoTuyo } from '../ayuda/turno-de-prueba.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const FECHA = '2026-11-27T10:00:00.000Z'

/** Una API del panel de mentira con los datos iniciales (solo lo que usan estas pantallas). */
function crearApi(cambiar) {
  const filas = filasSeed()
  if (cambiar) cambiar(filas)
  const bloquesPorId = new Map(filas.bloques.map((b) => [b.id, b]))
  const usos = (id) => filas.paginas
    .filter((p) => filas.secciones.some((s) => s.page_id === p.id && s.global_block_id === id))
    .map((p) => ({ page_id: p.id, internal_name: p.internal_name }))
  const pagina = (id) => {
    const p = filas.paginas.find((x) => x.id === id)
    return {
      ...p,
      updated_at: FECHA,
      secciones: filas.secciones.filter((s) => s.page_id === id).map((s) => {
        const b = s.global_block_id ? bloquesPorId.get(s.global_block_id) : null
        return { ...s, updated_at: FECHA, ...(b ? { bloque: { key: b.key, name: b.name, type: b.type, system: b.system } } : {}) }
      }),
    }
  }
  const get = vi.fn(async (ruta) => {
    if (ruta === '/vista-previa') return { ok: true, sitio: construirSitio(structuredClone(filas)) }
    if (ruta === '/paginas') return { ok: true, paginas: filas.paginas }
    if (ruta === '/media') return { ok: true, medios: filas.medios }
    if (ruta === '/bloques') return { ok: true, bloques: filas.bloques.map((b) => ({ ...b, usado_en: usos(b.id) })) }
    let m = ruta.match(/^\/paginas\/([a-z0-9_]+)$/)
    if (m) return { ok: true, pagina: pagina(m[1]) }
    m = ruta.match(/^\/bloques\/([a-z0-9_]+)$/)
    if (m) return { ok: true, bloque: { ...bloquesPorId.get(m[1]), updated_at: FECHA, usado_en: usos(m[1]) } }
    throw new Error(`Ruta sin preparar en la prueba: ${ruta}`)
  })
  const escribir = vi.fn(async () => { throw new Error('La prueba no debe guardar nada') })
  return { get, guardar: escribir, put: escribir, post: escribir, del: escribir }
}

/** El panel mínimo: contexto y navegación entre el editor y los bloques. */
function Arnes({ inicial, cliente, idioma = 'es', alNavegar }) {
  const [ruta, setRuta] = useState(() => {
    const u = new URL(inicial, 'http://localhost')
    return leerRuta(u.pathname, u.search)
  })
  const navegar = useCallback((href) => {
    const u = new URL(href, 'http://localhost')
    alNavegar?.(href)
    setRuta(leerRuta(u.pathname, u.search))
  }, [alNavegar])
  const contexto = useMemo(() => ({
    cliente: conTurnoTuyo(cliente), idioma, navegar, ruta, registrarSalida: () => {}, modulos: { blog: true, trabajos: true, newsletter: false },
    nombres: {}, yo: { email: 'dev@outstand.local', entorno: 'local' }, idiomas: [], setIdioma: () => {},
  }), [cliente, idioma, navegar, ruta])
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

/** Espera a que las cargas de la API de mentira terminen y React dibuje. */
// Espera por TIEMPO (no por intentos): en Windows, con todas las pruebas a la vez, cada vuelta tarda más.
async function esperar(condicion, texto = 'la condición', limiteMs = 10_000) {
  const fin = Date.now() + limiteMs
  while (Date.now() < fin) {
    if (condicion()) return
    await act(async () => { await new Promise((r) => setTimeout(r, 5)) })
  }
  if (condicion()) return
  throw new Error(`No se cumplió ${texto}`)
}

async function abrir(ruta, opciones = {}) {
  const cliente = opciones.cliente ?? crearApi(opciones.cambiar)
  const navegaciones = []
  await act(async () => {
    raiz = createRoot(document.getElementById('raiz'))
    raiz.render(<Arnes inicial={ruta} cliente={cliente} idioma={opciones.idioma} alNavegar={(h) => navegaciones.push(h)} />)
  })
  await esperar(() => document.querySelector('.op-previa .os-site'), 'que se vea la vista previa')
  return { cliente, navegaciones }
}

const previa = () => document.querySelector('.op-previa')
const web = () => document.querySelector('.op-previa .os-site')
const lienzo = () => document.querySelector('.op-previa__lienzo')
const boton = (texto, dentro = document) => [...dentro.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(texto))
const seccionesVistas = () => [...web().querySelectorAll('[data-seccion]')].map((e) => e.getAttribute('data-seccion'))
const elegida = () => document.querySelector('.op-secciones__item--elegida .op-secciones__tipo')?.textContent

/** Escribe en un campo como lo haría una persona (React escucha «input»). */
async function escribir(campo, valor) {
  const proto = campo.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(campo, valor)
    campo.dispatchEvent(new window.Event('input', { bubbles: true }))
  })
}

/** Clic con el ratón; devuelve si el navegador habría seguido el enlace (no defaultPrevented). */
async function clic(el) {
  let evento
  await act(async () => {
    evento = new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    el.dispatchEvent(evento)
  })
  return evento
}

describe('vista previa en el editor de página', () => {
  it('Inicio: se ve la página con los componentes de la web, en Escritorio y en español', async () => {
    await abrir(rutaDe('editor', { id: 'pag_inicio' }))
    expect(previa().querySelector('.op-previa__aviso')).toBeNull()
    expect(web().getAttribute('lang')).toBe('es-ES')
    expect(web().querySelector('header.os-cab--oscura')).not.toBeNull()
    expect(web().querySelector('footer.os-pie')).not.toBeNull()
    expect(seccionesVistas()).toEqual(filasSeed().secciones.filter((s) => s.page_id === 'pag_inicio').map((s) => s.id))
    expect(lienzo().style.width).toBe('1440px')
    expect(boton('Escritorio', previa()).getAttribute('aria-pressed')).toBe('true')
    // Ya no está el hueco de «Llega en la fase 2».
    expect(document.querySelector('.op-editor__vista .op-hueco')).toBeNull()
    expect(errores).toEqual([])
  })

  it('refleja un cambio mientras se escribe, sin esperar al guardado', async () => {
    const { cliente } = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }))
    expect(elegida()).toMatch(/Título de página/)
    const h1 = () => web().querySelector('[data-seccion="pag_stands_s01"] h1')
    expect(h1().textContent).toBe('Stands')
    const campo = [...document.querySelectorAll('.op-editor__formulario textarea, .op-editor__formulario input[type="text"]')].find((c) => c.value === 'Stands')
    expect(campo).toBeTruthy()
    await escribir(campo, 'STANDS EN VIVO')
    expect(h1().textContent).toBe('STANDS EN VIVO')
    // Aún no se ha guardado (se guarda 1,5 s después de dejar de escribir:
    // tests/web/editor-guardado.test.jsx), pero la vista previa ya lo enseña.
    expect(cliente.guardar).not.toHaveBeenCalled()
    expect(cliente.put).not.toHaveBeenCalled()
    expect(document.querySelector('.op-guardado').textContent).toContain('Guardando…')
    // «Deshacer» vuelve a lo de antes, también en la vista previa.
    await clic(document.querySelector('button[aria-label^="Deshacer"]'))
    expect(h1().textContent).toBe('Stands')
  })

  it('un cambio de diseño (fondo) también se ve al momento', async () => {
    await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s03' }))
    const seccion = () => web().querySelector('[data-seccion="pag_stands_s03"]')
    expect(seccion().className).toContain('os-f-fondo')
    await clic(boton('Diseño', document.querySelector('.op-editor__formulario')))
    const fondo = [...document.querySelectorAll('.op-editor__formulario select')].find((s) => [...s.options].some((o) => o.value === 'lima'))
    await act(async () => {
      fondo.value = 'lima'
      fondo.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    expect(seccion().className).toContain('os-f-lima')
  })

  it('un clic en una sección de la vista previa la elige en el formulario y la marca', async () => {
    const { navegaciones } = await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }))
    expect(document.querySelectorAll('.op-previa__marca')).toHaveLength(1)
    expect(document.querySelector('.op-previa__marca-etiqueta').textContent).toBe('1. Título de página')
    // Clic en un párrafo de la sección de tarjetas (la 6.ª).
    const destino = web().querySelector('[data-seccion="pag_stands_s06"] p, [data-seccion="pag_stands_s06"] h2')
    await clic(destino)
    expect(navegaciones.at(-1)).toBe(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s06' }))
    expect(elegida()).toMatch(/^6\. Tarjetas/)
    expect(document.querySelector('#ed-formulario').textContent).toBe('Tarjetas')
    expect(document.querySelectorAll('.op-previa__marca')).toHaveLength(1)
    expect(document.querySelector('.op-previa__marca-etiqueta').textContent).toBe('6. Tarjetas')
  })

  it('los enlaces de la vista previa no navegan (y el clic elige su sección)', async () => {
    const { navegaciones } = await abrir(rutaDe('editor', { id: 'pag_stands' }))
    const antes = window.location.href
    // Un enlace del menú (cabecera: no es una sección).
    const delMenu = web().querySelector('header a[href]')
    expect(delMenu.getAttribute('href')).toMatch(/^\/admin\/vista-previa\/es/)
    expect((await clic(delMenu)).defaultPrevented).toBe(true)
    expect(navegaciones).toEqual([])
    // Un enlace dentro de una sección: no navega y elige la sección.
    const enSeccion = web().querySelector('[data-seccion="pag_stands_s05"] a[href]')
    expect((await clic(enSeccion)).defaultPrevented).toBe(true)
    expect(navegaciones).toEqual([rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s05' })])
    expect(window.location.href).toBe(antes)
  })

  it('Escritorio (1440), Tableta (820) y Móvil (390): una caja de ese ancho, escalada', async () => {
    await abrir(rutaDe('editor', { id: 'pag_retail' }))
    for (const [nombre, px] of [['Tableta', 820], ['Móvil', 390], ['Escritorio', 1440]]) {
      await clic(boton(nombre, previa()))
      expect(boton(nombre, previa()).getAttribute('aria-pressed')).toBe('true')
      expect(previa().getAttribute('data-ancho')).toBe({ 1440: 'escritorio', 820: 'tableta', 390: 'movil' }[px])
      expect(lienzo().style.width).toBe(`${px}px`)
      expect(lienzo().style.transform).toMatch(/^scale\(/)
      // Sin línea de texto gris: el tamaño real va en el botón y el zoom, en «NN %».
      expect(boton(nombre, previa()).textContent).toContain(`(${px} px)`)
      expect(previa().querySelector('.op-previa__zoom').textContent).toMatch(new RegExp(`^\\d+ % de ${px} px$`))
    }
    // Se recuerda el último ancho elegido.
    await clic(boton('Móvil', previa()))
    expect(window.localStorage.getItem('os_panel_ancho_previa')).toBe('movil')
  })

  it('enseña el idioma de edición del panel (también los apagados, con aviso): un solo lugar decide el idioma', async () => {
    for (const c of ['en', 'ca']) {
      await abrir(rutaDe('editor', { id: 'pag_stands' }), { idioma: c })
      // La vista previa ya no tiene su propio ES · EN · CA: sigue a «Editando en».
      expect(previa().querySelector('[aria-label="Idioma de la vista previa"]')).toBeNull()
      expect(web().getAttribute('lang')).toBe({ en: 'en', ca: 'ca-ES' }[c])
      expect(previa().getAttribute('data-idioma')).toBe(c)
      expect(previa().textContent).toContain('apagado en la web')
      // Los enlaces de la web van a la vista previa en ese idioma.
      expect(web().querySelector('header a[href]').getAttribute('href')).toMatch(new RegExp(`^/admin/vista-previa/${c}`))
      // Lo que no está traducido se ve en español.
      expect(web().querySelector('[data-seccion="pag_stands_s01"] h1').textContent).toBe('Stands')
      await act(async () => raiz.unmount())
      raiz = null
    }
    await abrir(rutaDe('editor', { id: 'pag_stands' }), { idioma: 'es' })
    expect(web().getAttribute('lang')).toBe('es-ES')
    expect(previa().querySelector('.op-previa__aviso')).toBeNull()
  })

  it('sigue al idioma de edición del panel, y enseña el texto traducido mientras se escribe', async () => {
    await abrir(rutaDe('editor', { id: 'pag_stands', seccion: 'pag_stands_s01' }), { idioma: 'en' })
    expect(previa().getAttribute('data-idioma')).toBe('en')
    const campo = [...document.querySelectorAll('.op-editor__formulario textarea, .op-editor__formulario input[type="text"]')][0]
    await escribir(campo, 'STANDS (EN)')
    expect(web().querySelector('[data-seccion="pag_stands_s01"] h1').textContent).toBe('STANDS (EN)')
  })

  it('las secciones ocultas no se ven, salvo la elegida (con aviso)', async () => {
    const cambiar = (f) => { f.secciones.find((s) => s.id === 'pag_retail_s03').hidden = true }
    await abrir(rutaDe('editor', { id: 'pag_retail' }), { cambiar })
    expect(seccionesVistas()).not.toContain('pag_retail_s03')
    await clic(document.querySelectorAll('.op-secciones__boton')[2])
    await esperar(() => seccionesVistas().includes('pag_retail_s03'), 'que se vea la sección oculta elegida')
    expect(previa().textContent).toContain('La sección elegida está oculta')
  })

  it('un bloque global de la página se ve y se puede elegir', async () => {
    const { navegaciones } = await abrir(rutaDe('editor', { id: 'pag_inicio' }))
    const cta = filasSeed().secciones.find((s) => s.page_id === 'pag_inicio' && s.global_block_id === 'blq_cta_contacto')
    const el = web().querySelector(`[data-seccion="${cta.id}"]`)
    expect(el.className).toContain('os-sec--cta')
    await clic(el)
    expect(navegaciones.at(-1)).toBe(rutaDe('editor', { id: 'pag_inicio', seccion: cta.id }))
    expect(document.querySelector('.op-editor__formulario').textContent).toContain('Se edita en Bloques globales')
    expect(document.querySelector('#ed-formulario').textContent).toBe('Bloque global')
  })

  it('en el móvil, la vista previa se abre con un botón y se cierra con Escape', async () => {
    await abrir(rutaDe('editor', { id: 'pag_inicio' }))
    const columna = document.getElementById('op-vista-pagina')
    const abrirla = boton('Ver la vista previa')
    expect(abrirla.getAttribute('aria-controls')).toBe('op-vista-pagina')
    expect(abrirla.getAttribute('aria-expanded')).toBe('false')
    expect(columna.getAttribute('role')).toBeNull()
    await clic(abrirla)
    expect(columna.className).toContain('op-editor__vista--abierta')
    expect(columna.getAttribute('role')).toBe('dialog')
    expect(document.activeElement?.textContent).toBe('Cerrar la vista previa')
    await act(async () => { document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(columna.className).not.toContain('op-editor__vista--abierta')
    expect(document.activeElement).toBe(abrirla)
    // Abierta, un clic en una sección la elige y vuelve al formulario.
    await clic(abrirla)
    const s = filasSeed().secciones.find((x) => x.page_id === 'pag_inicio' && x.type === 'texto')
    await clic(web().querySelector(`[data-seccion="${s.id}"]`))
    expect(columna.className).not.toContain('op-editor__vista--abierta')
    expect(elegida()).toMatch(/Texto/)
  })

  it('los formularios de la web no se envían desde la vista previa', async () => {
    await abrir(rutaDe('editor', { id: 'pag_contacto' }))
    const form = web().querySelector('form')
    expect(form).not.toBeNull()
    let evento
    await act(async () => {
      evento = new window.Event('submit', { bubbles: true, cancelable: true })
      form.dispatchEvent(evento)
    })
    expect(evento.defaultPrevented).toBe(true)
  })
})

describe('vista previa en Bloques globales', () => {
  it('un bloque usado: se ve en la primera página donde se usa, marcado, y cambia mientras se escribe', async () => {
    await abrir(rutaDe('bloque', { id: 'blq_cta_contacto' }))
    const ver = previa().querySelector('.op-previa__ver-en select')
    expect([...ver.options].map((o) => o.textContent)).toContain('Página de ejemplo (solo el bloque)')
    expect(ver.value).toBe('pag_inicio')
    const usos = filasSeed().secciones.filter((s) => s.page_id === 'pag_inicio' && s.global_block_id === 'blq_cta_contacto')
    expect(document.querySelectorAll('.op-previa__marca')).toHaveLength(usos.length)
    const campo = [...document.querySelectorAll('.op-editor__formulario textarea')][0]
    await escribir(campo, 'Texto de la llamada, en vivo')
    expect(web().querySelector(`[data-seccion="${usos[0].id}"]`).textContent).toContain('Texto de la llamada, en vivo')
    // «Ver en»: otra página donde se usa.
    await act(async () => {
      ver.value = 'pag_stands_ferias'
      ver.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    expect(web().getAttribute('data-pagina')).toBe('pag_stands_ferias')
    expect(web().textContent).toContain('Texto de la llamada, en vivo')
  })

  it('un bloque que no se usa: se ve en una página de ejemplo', async () => {
    const cambiar = (f) => { f.secciones = f.secciones.filter((s) => s.global_block_id !== 'blq_logos') }
    await abrir(rutaDe('bloque', { id: 'blq_logos' }), { cambiar })
    expect(previa().textContent).toContain('no se usa en ninguna página')
    expect(web().getAttribute('data-pagina')).toBe('op_ejemplo')
    expect(web().querySelectorAll('[data-seccion]')).toHaveLength(1)
    expect(web().querySelector('.os-sec--logos')).not.toBeNull()
    expect(document.querySelectorAll('.op-previa__marca')).toHaveLength(1)
  })

  it('el menú se marca en la cabecera y cambia mientras se escribe', async () => {
    await abrir(rutaDe('bloque', { id: ID_BLOQUE_SISTEMA.menu }))
    expect(previa().querySelector('.op-previa__ver-en select').value).toBe('pag_inicio')
    expect(document.querySelector('.op-previa__marca-etiqueta').textContent).toBe('Menú')
    const etiqueta = [...document.querySelectorAll('.op-editor__formulario input[type="text"]')].find((c) => c.value === 'STANDS')
    expect(etiqueta).toBeTruthy()
    await escribir(etiqueta, 'MENÚ EN VIVO')
    expect(web().querySelector('header').textContent).toContain('MENÚ EN VIVO')
  })

  it('el pie se marca en el pie', async () => {
    await abrir(rutaDe('bloque', { id: ID_BLOQUE_SISTEMA.pie }))
    expect(document.querySelector('.op-previa__marca-etiqueta').textContent).toBe('Pie')
    expect(web().querySelector('footer.os-pie')).not.toBeNull()
  })
})

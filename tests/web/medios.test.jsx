// Pantalla Medios (§3.10) en un navegador simulado (happy-dom), con una API de
// mentira, y la cola de subida (src/admin/medios/cola.js) sin navegador.
//  - lista, búsqueda (también por el texto alternativo en otros idiomas) y filtros;
//  - ficha: medidas, texto alternativo ES · EN · CA, «Dónde se usa» con enlaces;
//  - borrar: desactivado si se usa; si no, pide confirmación y la quita;
//  - subir varias imágenes: se preparan y se suben de una en una; un error no para las demás.
// La preparación real (canvas, WebP) se prueba en Chrome sin pantalla (docs/fase3-parte2.md).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { ContextoPanel } from '../../src/admin/contexto.js'
import { ErrorPanel } from '../../src/admin/api.js'
import { crearCola, formularioSubida, mensajeDe, textoFase } from '../../src/admin/medios/cola.js'

vi.mock('../../src/admin/medios/preparar.js', () => ({
  prepararArchivo: vi.fn(async (file, { alPaso }) => {
    if (file.name.endsWith('.pdf')) throw new Error('No es una imagen. Sube fotos en JPEG, PNG o WebP, o logos en SVG.')
    alPaso({ hecho: 0, total: 1 })
    return { datos: { title: file.name.replace(/\.[a-z]+$/, ''), width: 480, height: 320, dominant_color: '#112233' }, archivos: [{ campo: 'w480', blob: new Blob(['x'], { type: 'image/webp' }), nombre: '480.webp' }], avisos: [], formato: 'WEBP' }
  }),
}))

const { default: Medios, describirUso } = await import('../../src/admin/pantallas/Medios.jsx')

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const variantes = (id, anchos) => anchos.map((w) => ({ w, key: `media/${id}/${w}.webp`, bytes: 1000 }))
const medio = (id, extra = {}) => ({
  id, kind: 'image', width: 1402, height: 935, variants: variantes(id, [480, 960, 1402]), alt: {}, title: id, dominant_color: '#8c7a62',
  bytes: 3000, usos: 0, created_at: '2026-11-27T10:00:00.000Z', updated_at: '2026-11-27T10:00:00.000Z', ...extra,
})

function crearApi() {
  const medios = [
    medio('natura', { title: 'stand-natura-sens', alt: { es: 'Stand de Natura Sens', en: 'Natura Sens booth' }, usos: 2 }),
    medio('bici', { title: 'bici-necesito-suiza', usos: 0 }),
    medio('logo', { title: 'logo-lima', kind: 'svg', variants: [{ w: 300, key: 'media/logo/logo.svg', bytes: 900 }], alt: { es: 'Outstand' }, usos: 1 }),
  ]
  const usos = {
    natura: [
      { tipo: 'seccion', pagina_id: 'pag_stands', pagina: 'Stands', seccion_id: 'sec_galeria', numero: 2, seccion: 'Galería', oculta: false },
      { tipo: 'pagina', pagina_id: 'pag_stands', pagina: 'Stands', campo: 'ficha' },
    ],
    bici: [],
    logo: [{ tipo: 'ajuste', clave: 'marca' }],
  }
  let n = 0
  const api = {
    medios,
    get: vi.fn(async (ruta) => {
      if (ruta === '/media') return { ok: true, medios: structuredClone(medios) }
      const m = ruta.match(/^\/media\/([a-z0-9]+)$/)
      if (m) return { ok: true, medio: structuredClone(medios.find((x) => x.id === m[1])), usos: usos[m[1]] ?? [] }
      throw new Error(`Ruta sin preparar: ${ruta}`)
    }),
    guardar: vi.fn(async (ruta, cambios, version) => {
      const id = ruta.split('/').pop()
      const x = medios.find((y) => y.id === id)
      if (x.updated_at !== version) throw new ErrorPanel({ tipo: 'conflicto', status: 409, mensaje: 'Otra persona ha cambiado esto.', actual: { updated_at: x.updated_at, updated_by: 'mireia@outstand.test' } })
      Object.assign(x, cambios, { updated_at: `2026-11-27T11:00:0${n++}.000Z` })
      return { ok: true, medio: structuredClone(x) }
    }),
    del: vi.fn(async (ruta) => {
      const id = ruta.split('/').pop()
      medios.splice(medios.findIndex((y) => y.id === id), 1)
      return { ok: true, borrado: id, archivos: 3 }
    }),
    subir: vi.fn(async (ruta, form) => {
      const datos = JSON.parse(form.get('datos'))
      const nuevo = medio(`nueva${n++}`, { title: datos.title, width: 480, height: 320, variants: variantes('x', [480]) })
      medios.unshift(nuevo)
      return { ok: true, medio: nuevo }
    }),
  }
  return api
}

let contenedor
let raiz
let api
let navegar

async function montar() {
  api = crearApi()
  navegar = vi.fn()
  const contexto = {
    cliente: api, yo: { email: 'dev@outstand.local' }, nombres: { 'mireia@outstand.test': 'Mireia' }, navegar, refrescarEstado: vi.fn(),
    idiomas: [{ code: 'es', name: 'Español', enabled: true }, { code: 'en', name: 'English', enabled: false }, { code: 'ca', name: 'Català', enabled: false }],
    idioma: 'es',
  }
  contenedor = document.createElement('div')
  document.body.appendChild(contenedor)
  raiz = createRoot(contenedor)
  await act(async () => { raiz.render(<ContextoPanel.Provider value={contexto}><Medios /></ContextoPanel.Provider>) })
  await act(async () => {})
}

const $ = (s) => contenedor.querySelector(s)
const $$ = (s) => [...contenedor.querySelectorAll(s)]
const boton = (texto) => $$('button').find((b) => b.textContent.trim().startsWith(texto))
const tarjetas = () => $$('.op-tarjeta-medio').map((b) => b.querySelector('.op-tarjeta-medio__nombre').textContent)
const clic = async (el) => { await act(async () => { el.click() }); await act(async () => {}) }
const escribir = async (el, valor) => {
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
  await act(async () => { set.call(el, valor); el.dispatchEvent(new Event('input', { bubbles: true })) })
}

beforeEach(montar)
afterEach(() => {
  act(() => raiz.unmount())
  contenedor.remove()
  document.body.innerHTML = ''
})

describe('Lista, búsqueda y filtros', () => {
  it('enseña todas las imágenes con sus insignias', () => {
    expect(tarjetas()).toEqual(['stand-natura-sens', 'bici-necesito-suiza', 'logo-lima'])
    expect($$('.op-tarjeta-medio')[0].textContent).toMatch(/En uso · 2/)
    expect($$('.op-tarjeta-medio')[1].textContent).toMatch(/Sin usar.*Sin texto alternativo/)
    expect($('.op-cabecera__descripcion').textContent).toMatch(/3 imágenes · arrastra fotos aquí/)
  })
  it('filtra: en uso, sin usar y sin texto alternativo (con cuántas hay)', async () => {
    expect(boton('En uso').textContent).toMatch(/2/)
    await clic(boton('Sin usar'))
    expect(tarjetas()).toEqual(['bici-necesito-suiza'])
    expect(boton('Sin usar').getAttribute('aria-pressed')).toBe('true')
    await clic(boton('Sin texto alternativo'))
    expect(tarjetas()).toEqual(['bici-necesito-suiza'])
    await clic(boton('En uso'))
    expect(tarjetas()).toEqual(['stand-natura-sens', 'logo-lima'])
  })
  it('busca por el nombre y por el texto alternativo de cualquier idioma, sin tildes', async () => {
    await escribir($('#md-buscar'), 'booth')
    expect(tarjetas()).toEqual(['stand-natura-sens'])
    await escribir($('#md-buscar'), 'SUÍZA')
    expect(tarjetas()).toEqual(['bici-necesito-suiza'])
    await escribir($('#md-buscar'), 'nada que encontrar')
    expect($('.op-vacio').textContent).toMatch(/No hay imágenes con ese nombre/)
  })
})

describe('Ficha de una imagen', () => {
  it('enseña sus medidas, sus tamaños y dónde se usa, con enlace a cada sitio', async () => {
    await clic($$('.op-tarjeta-medio')[0])
    const ficha = $('.op-ficha-medio')
    expect(ficha.textContent).toMatch(/1402 × 935 px/)
    expect(ficha.textContent).toMatch(/3 tamaños: 480 · 960 · 1402/)
    expect(ficha.textContent).toMatch(/Color dominante.*#8c7a62/)
    expect($('#md-usos').textContent).toBe('Dónde se usa · 2')
    const enlaces = $$('.op-ficha-medio__lista-usos a')
    expect(enlaces.map((a) => a.textContent)).toEqual(['Stands › 2. Galería', 'Stands › Ajustes de la página (ficha)'])
    expect(enlaces[0].getAttribute('href')).toBe('/admin/paginas/pag_stands?seccion=sec_galeria')
    await clic(enlaces[0])
    expect(navegar).toHaveBeenCalledWith('/admin/paginas/pag_stands?seccion=sec_galeria')
  })
  it('una imagen en uso no se puede borrar, y se dice por qué', async () => {
    await clic($$('.op-tarjeta-medio')[0])
    const b = boton('Borrar imagen')
    expect(b.disabled).toBe(true)
    expect($(`#${b.getAttribute('aria-describedby')}`).textContent).toMatch(/No se puede borrar mientras se use. Cámbiala en esos 2 sitios/)
  })
  it('el texto alternativo se escribe por idioma (EN y CA «en preparación») y se guarda con su versión', async () => {
    await clic($$('.op-tarjeta-medio')[1])
    const pestanas = $$('[role="tab"]')
    expect(pestanas.map((p) => p.textContent)).toEqual(['ES (vacío)', 'EN (en preparación) (vacío)', 'CA (en preparación) (vacío)'])
    await escribir($('#md-alt'), 'Bicicleta frente al Guggenheim')
    await clic(pestanas[1])
    expect($('#md-alt').value).toBe('')
    expect($('#md-alt-ayuda').textContent).toMatch(/El inglés está en preparación: puedes ir escribiéndolo. Si lo dejas vacío, se usa el texto en español/)
    await escribir($('#md-alt'), 'Bicycle in front of the Guggenheim')
    await clic(boton('Guardar'))
    expect(api.guardar).toHaveBeenCalledWith('/media/bici', { alt: { es: 'Bicicleta frente al Guggenheim', en: 'Bicycle in front of the Guggenheim' } }, '2026-11-27T10:00:00.000Z')
    expect($('.op-ficha-medio .op-hecho').textContent).toBe('✓ Guardado')
    // La tarjeta ya no dice «Sin texto alternativo».
    expect($$('.op-tarjeta-medio')[1].textContent).not.toMatch(/Sin texto alternativo/)
    // Un segundo guardado va con la versión nueva.
    await escribir($('#md-alt'), 'Bicycle')
    await clic(boton('Guardar'))
    expect(api.guardar.mock.calls[1][2]).toBe('2026-11-27T11:00:00.000Z')
  })
  it('si otra persona la ha cambiado: «Mireia ha cambiado esta imagen» y Recargar', async () => {
    await clic($$('.op-tarjeta-medio')[1])
    api.medios[1].updated_at = '2026-11-27T12:00:00.000Z'
    api.medios[1].alt = { es: 'La de Mireia' }
    await escribir($('#md-alt'), 'La mía')
    await clic(boton('Guardar'))
    expect($('.op-ficha-medio [role="alert"]').textContent).toMatch(/Mireia ha cambiado esta imagen/)
    await clic(boton('Recargar'))
    expect($('#md-alt').value).toBe('La de Mireia')
  })
  it('una imagen sin usar se borra tras confirmarlo', async () => {
    await clic($$('.op-tarjeta-medio')[1])
    await act(async () => {})
    const b = boton('Borrar imagen')
    expect(b.disabled).toBe(false)
    await clic(b)
    expect(document.body.textContent).toMatch(/Se borrará «bici-necesito-suiza» con sus 3 archivos. No se puede deshacer./)
    const confirmar = [...document.querySelectorAll('.op-modal button')].find((x) => x.textContent === 'Borrar imagen')
    await clic(confirmar)
    expect(api.del).toHaveBeenCalledWith('/media/bici', {})
    expect(tarjetas()).toEqual(['stand-natura-sens', 'logo-lima'])
    expect($('.op-ficha-medio')).toBeNull()
    expect(contenedor.textContent).toMatch(/Se ha borrado «bici-necesito-suiza» con todos sus archivos/)
  })
})

describe('Subir varias imágenes', () => {
  it('se preparan y se suben de una en una; la nueva aparece la primera y se abre su ficha', async () => {
    const input = $('input[type="file"]')
    expect(input.multiple).toBe(true)
    expect(input.accept).toBe('image/jpeg,image/png,image/webp,image/svg+xml')
    const archivos = [new File(['a'], 'feria-ifema.jpg', { type: 'image/jpeg' }), new File(['b'], 'presupuesto.pdf', { type: 'application/pdf' }), new File(['c'], 'popup.png', { type: 'image/png' })]
    Object.defineProperty(input, 'files', { configurable: true, value: archivos })
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    for (let i = 0; i < 5; i++) await act(async () => {})
    expect(api.subir).toHaveBeenCalledTimes(2)
    const form = api.subir.mock.calls[0][1]
    expect(api.subir.mock.calls[0][0]).toBe('/media')
    expect(JSON.parse(form.get('datos'))).toEqual({ title: 'feria-ifema', width: 480, height: 320, dominant_color: '#112233' })
    expect(form.get('w480')).toBeInstanceOf(Blob)
    const filas = $$('.op-subidas__fila').map((f) => f.textContent)
    expect(filas[0]).toMatch(/feria-ifema.jpg.*✓ Lista · 1 tamaño, 1 KB en total/)
    expect(filas[1]).toMatch(/presupuesto.pdf.*✕ No es una imagen/)
    expect(filas[2]).toMatch(/popup.png.*✓ Lista/)
    expect(tarjetas().slice(0, 2)).toEqual(['popup', 'feria-ifema'])
    expect($('#md-ficha-titulo').textContent).toBe('feria-ifema')
    expect($('#md-subidas').textContent).toBe('Subidas terminadas (3)')
    await clic(boton('Quitar de la lista'))
    expect($('.op-subidas')).toBeNull()
  })
})

describe('Cola de subida (sin navegador)', () => {
  it('de una en una, en orden, y un error no para las demás', async () => {
    const orden = []
    let soltar
    const preparar = vi.fn((f) => { orden.push(`preparar ${f.name}`); return f.name === 'b' ? Promise.reject(new Error('Mal')) : Promise.resolve({ datos: { title: f.name }, archivos: [] }) })
    const subir = vi.fn(async (form) => {
      const t = JSON.parse(form.get('datos')).title
      orden.push(`subir ${t}`)
      if (t === 'a') await new Promise((r) => { soltar = r })
      return { medio: { id: t } }
    })
    const subidos = []
    const cola = crearCola({ preparar, subir, alSubir: (m) => subidos.push(m.id) })
    cola.anadir([new File([''], 'a'), new File([''], 'b'), new File([''], 'c')])
    await new Promise((r) => setTimeout(r, 0))
    expect(orden).toEqual(['preparar a', 'subir a'])
    expect(cola.ocupada).toBe(true)
    soltar()
    await new Promise((r) => setTimeout(r, 0))
    expect(orden).toEqual(['preparar a', 'subir a', 'preparar b', 'preparar c', 'subir c'])
    expect(subidos).toEqual(['a', 'c'])
    expect(cola.elementos.map((e) => e.fase)).toEqual(['lista', 'error', 'lista'])
    expect(cola.ocupada).toBe(false)
    cola.limpiar()
    expect(cola.elementos).toEqual([])
  })
  it('el mensaje de error es el más concreto que da la API', () => {
    expect(mensajeDe(new ErrorPanel({ tipo: 'validacion', mensaje: 'Hay datos…', errores: [{ campo: 'w480', mensaje: 'Pesa más de 4 MB.' }] }))).toBe('Pesa más de 4 MB.')
    expect(mensajeDe(new Error('Sin conexión'))).toBe('Sin conexión')
    expect(mensajeDe(null)).toBe('No se ha podido subir.')
  })
  it('el formulario lleva «datos» y un archivo por tamaño', () => {
    const f = formularioSubida({ datos: { title: 'x', width: 960, height: 640 }, archivos: [{ campo: 'w480', blob: new Blob(['1']), nombre: '480.webp' }, { campo: 'w960', blob: new Blob(['2']), nombre: '960.webp' }] })
    expect([...f.keys()]).toEqual(['datos', 'w480', 'w960'])
    expect(f.get('w960')).toBeInstanceOf(Blob) // (el nombre del archivo no importa: la API no lo usa)
  })
  it('textos de cada fase', () => {
    expect(textoFase({ fase: 'preparando', hecho: 1, total: 4 })).toBe('Creando tamaños · 2 de 4')
    expect(textoFase({ fase: 'preparando', hecho: 0, total: 0 })).toBe('Abriendo la imagen…')
    expect(textoFase({ fase: 'lista', medio: { kind: 'svg', variants: [{ bytes: 2048 }] } })).toBe('Lista · SVG saneado, 2 KB')
    expect(textoFase({ fase: 'lista', medio: { variants: [{ bytes: 1024 * 1024 }, { bytes: 1024 * 1024 }] } })).toBe('Lista · 2 tamaños, 2,0 MB en total')
  })
})

describe('Dónde se usa, en palabras', () => {
  it.each([
    [{ tipo: 'seccion', pagina_id: 'p1', pagina: 'Retail', seccion_id: 's9', numero: 5, seccion: 'Píldoras con imagen', oculta: true }, 'Retail › 5. Píldoras con imagen (oculta)', '/admin/paginas/p1?seccion=s9'],
    [{ tipo: 'bloque', bloque_id: 'blq_presupuesto', bloque: 'Presupuesto', clave: 'presupuesto' }, 'Bloque global «Presupuesto»', '/admin/bloques/blq_presupuesto'],
    [{ tipo: 'bloque', bloque_id: 'blq_pie', bloque: 'Pie de página', clave: 'pie' }, 'Bloque global «Pie de página»', '/admin/menu-y-pie'],
    [{ tipo: 'pagina', pagina_id: 'p1', pagina: 'Retail', campo: 'seo' }, 'Retail › Ajustes de la página (imagen para compartir)', '/admin/paginas/p1/ajustes'],
    [{ tipo: 'ajuste', clave: 'marca' }, 'Marca › logos y favicon', '/admin/marca'],
    [{ tipo: 'articulo', articulo_id: 'a', articulo: 'Tendencias' }, 'Blog › «Tendencias»', '/admin/blog'],
    [{ tipo: 'publicado' }, 'La web publicada (hasta la próxima publicación)', null],
  ])('%o', (uso, texto, a) => expect(describirUso(uso)).toEqual({ texto, a }))
})

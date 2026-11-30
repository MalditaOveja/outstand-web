// Formularios del panel generados desde el catálogo (src/admin/formularios.js),
// direcciones del panel (src/admin/rutas.js), regla de los modales del anexo
// B.2 (src/admin/modal.js) y formatos (src/admin/formato.js). Todo sin
// navegador.
import { describe, it, expect } from 'vitest'
import {
  describir, rutaATexto, leerEn, fijar, fijarTraduccion, cambiarTipoEnlace, anadirElemento, quitarElemento, moverElemento,
  moverId, primerTexto, textoPlano, enIdioma, rutasDe, erroresDeCampo, erroresSinSitio, cambiosDe, CONTROLES, nuevoIdElemento,
} from '../src/admin/formularios.js'
import { leerRuta, rutaDe, menuVisible, MENU, PANTALLAS, pantallaDelMenu } from '../src/admin/rutas.js'
import { vigilanteFondo, cierraConTecla, siguienteFoco } from '../src/admin/modal.js'
import { fechaHora, fecha, tamano, frase, urlMiniatura } from '../src/admin/formato.js'
import { ESQUEMAS, esquemaDe, contenidoInicial, TIPOS_CATALOGO } from '../src/shared/schemas/index.js'
import { validarSeccion, validarCampos } from '../src/shared/validate.js'
import {
  camposPagina, AJUSTES, CAMPOS_TITULAR, CAMPOS_PAGINA_LEGAL, CAMPOS_COOKIE, CAMPOS_SERVICIO_EXTERNO, TIPOS_PAGINA, CAMPOS_SEO,
} from '../src/shared/modelos.js'
import { PAGINAS } from '../seed/datos/paginas.js'

let n = 0
const crearId = () => `e${(n++).toString(36)}`

/** Todos los campos de un esquema, también los de dentro de listas y grupos. */
function todosLosCampos(campos, ruta = '') {
  const r = []
  for (const [k, c] of Object.entries(campos)) {
    const rr = ruta ? `${ruta}.${k}` : k
    r.push([rr, c])
    if (c.campos) r.push(...todosLosCampos(c.campos, rr))
  }
  return r
}

/** Nodo de un árbol por clave (primer nivel). */
const nodo = (nodos, clave) => nodos.find((x) => x.clave === clave)

const MODELOS = {
  ...Object.fromEntries(TIPOS_PAGINA.map((k) => [`página «${k}»`, camposPagina(k)])),
  ...Object.fromEntries(Object.entries(AJUSTES).map(([k, c]) => [`ajuste «${k}»`, c])),
  titular: CAMPOS_TITULAR,
  'página legal': CAMPOS_PAGINA_LEGAL,
  cookie: CAMPOS_COOKIE,
  'servicio externo': CAMPOS_SERVICIO_EXTERNO,
}

describe('Formularios: todo el catálogo y todos los modelos se pueden dibujar', () => {
  it('cada tipo de campo que usa el catálogo o los modelos tiene un control en el panel', () => {
    const tipos = new Set()
    for (const e of Object.values(ESQUEMAS)) for (const [, c] of todosLosCampos({ ...e.diseno, ...e.contenido })) tipos.add(c.tipo)
    for (const m of Object.values(MODELOS)) for (const [, c] of todosLosCampos(m)) tipos.add(c.tipo)
    for (const t of tipos) if (!['lista', 'grupo'].includes(t)) expect(CONTROLES, t).toHaveProperty(t)
  })
  it.each(Object.keys(ESQUEMAS))('sección «%s»: contenido y diseño en los tres idiomas, con un nodo por campo', (tipo) => {
    const e = esquemaDe(tipo)
    for (const idioma of ['es', 'en', 'ca']) {
      const contenido = describir(e.contenido, contenidoInicial(tipo, crearId), { prefijo: 'content', idioma })
      expect(contenido.map((x) => x.clave)).toEqual(Object.keys(e.contenido))
      const diseno = describir(e.diseno, {}, { prefijo: 'design', idioma })
      expect(diseno.map((x) => x.clave)).toEqual(Object.keys(e.diseno))
      for (const x of diseno) {
        expect(x.ruta).toBe(`design.${x.clave}`)
        expect(x.etiqueta).toBeTruthy()
      }
    }
  })
  it.each(Object.keys(MODELOS))('%s: se dibuja sin errores', (nombre) => {
    const nodos = describir(MODELOS[nombre], {}, { idioma: 'es' })
    expect(nodos.length).toBe(Object.keys(MODELOS[nombre]).length)
  })
  it('con todos los datos iniciales de las páginas (secciones reales de seed/)', () => {
    let secciones = 0
    for (const p of PAGINAS) {
      for (const s of p.sections ?? []) {
        if (s.bloque) continue
        const e = esquemaDe(s.type)
        const nodos = describir(e.contenido, s.content ?? {}, { prefijo: 'content' })
        expect(rutasDe(nodos).every((r) => r.startsWith('content.'))).toBe(true)
        secciones++
      }
    }
    expect(secciones).toBeGreaterThan(50)
  })
})

describe('Formularios: rutas iguales a las de los errores de la API', () => {
  it('campos, listas y elementos', () => {
    const contenido = { titulo: { es: 'Hola' }, tarjetas: [{ id: 'a1', titulo: { es: 'Uno' } }, { id: 'a2', titulo: { es: 'Dos' } }] }
    const nodos = describir(esquemaDe('tarjetas').contenido, contenido, { prefijo: 'content', idioma: 'es' })
    const titulo = nodo(nodos, 'titulo')
    expect(titulo).toMatchObject({ clase: 'campo', control: 'area', ruta: 'content.titulo', rutaIdioma: 'content.titulo.es', texto: 'Hola', traducible: true, referencia: null })
    const lista = nodo(nodos, 'tarjetas')
    expect(lista).toMatchObject({ clase: 'lista', ruta: 'content.tarjetas', min: 1, max: 6, puedeAnadir: true, puedeQuitar: true })
    expect(lista.elementos.map((x) => [x.id, x.ruta, x.resumen])).toEqual([['a1', 'content.tarjetas[0]', 'Uno'], ['a2', 'content.tarjetas[1]', 'Dos']])
    expect(nodo(lista.elementos[1].hijos, 'titulo').rutaIdioma).toBe('content.tarjetas[1].titulo.es')
    expect(rutaATexto(['content', 'tarjetas', 1, 'titulo', 'es'])).toBe('content.tarjetas[1].titulo.es')
  })
  it.each(TIPOS_CATALOGO.map((e) => e.tipo))('«%s»: un texto demasiado largo da el error en el campo que se dibuja', (tipo) => {
    const e = esquemaDe(tipo)
    const traducibles = Object.entries(e.contenido).filter(([, c]) => ['texto', 'parrafo', 'rico', 'rico_largo'].includes(c.tipo))
    for (const [clave, campo] of traducibles) {
      for (const idioma of ['es', 'ca']) {
        const contenido = { ...contenidoInicial(tipo, crearId), [clave]: { [idioma]: 'x'.repeat(campo.max + 1) } }
        const r = validarSeccion(tipo, { content: contenido })
        expect(r.ok).toBe(false)
        const n = nodo(describir(e.contenido, contenido, { prefijo: 'content', idioma }), clave)
        expect(r.errores.map((x) => x.campo)).toContain(n.rutaIdioma)
        const porCampo = Object.fromEntries(r.errores.map((x) => [x.campo, x.mensaje]))
        expect(erroresDeCampo(porCampo, n)).toHaveLength(1)
      }
    }
  })
  it('ajustes («value.…») y páginas (sin prefijo) también coinciden', () => {
    const r = validarCampos(AJUSTES.general, { nombre: '', telefono: 'abc' }, { ruta: 'value' })
    const nodos = describir(AJUSTES.general, {}, { prefijo: 'value' })
    for (const e of r.errores) expect(rutasDe(nodos)).toContain(e.campo)
    const p = validarCampos(camposPagina('servicio'), { slug: { es: 'Con Espacios' }, seo: { es: { title: 'x'.repeat(200) } } })
    const np = describir(camposPagina('servicio'), {}, {})
    expect(p.errores.map((e) => e.campo).sort()).toEqual(['seo.es.title', 'slug.es'])
    expect(rutasDe(np)).toEqual(expect.arrayContaining(['seo.es.title', 'slug.es']))
  })
  it('los errores sin campo en el formulario se enseñan aparte', () => {
    const nodos = describir(esquemaDe('texto').contenido, {}, { prefijo: 'content' })
    const porCampo = { 'content.titulo.es': 'Largo', 'content.boton.url': 'Mal', updated_at: 'Falta', 'content.inventado': 'Campo desconocido.' }
    expect(erroresDeCampo(porCampo, nodo(nodos, 'boton'))).toEqual([{ campo: 'content.boton.url', mensaje: 'Mal' }])
    expect(erroresSinSitio(porCampo, nodos).map((e) => e.campo).sort()).toEqual(['content.inventado', 'updated_at'])
  })
})

describe('Formularios: idiomas', () => {
  it('al editar en inglés se enseña el español como referencia', () => {
    const nodos = describir(esquemaDe('cta').contenido, { texto: { es: 'Hola', en: 'Hello' } }, { prefijo: 'content', idioma: 'en' })
    expect(nodo(nodos, 'texto')).toMatchObject({ texto: 'Hello', referencia: 'Hola', rutaIdioma: 'content.texto.en' })
    const ca = describir(esquemaDe('cta').contenido, { texto: { es: 'Hola' } }, { prefijo: 'content', idioma: 'ca' })
    expect(nodo(ca, 'texto')).toMatchObject({ texto: '', referencia: 'Hola' })
  })
  it('el SEO enseña solo el idioma de edición', () => {
    const nodos = describir(camposPagina('servicio'), {}, { idioma: 'ca' })
    const seo = nodo(nodos, 'seo')
    expect(seo.porIdioma).toBe(true)
    expect(seo.hijos.map((h) => h.clave)).toEqual(['ca', 'imagen', 'noindex'])
    expect(seo.hijos[0].etiqueta).toBe('Textos · CA')
    expect(seo.hijos[0].hijos.map((h) => h.ruta)).toEqual(['seo.ca.title', 'seo.ca.description'])
    expect(Object.keys(CAMPOS_SEO)).toContain('es')
  })
  it('las direcciones (slug) se editan por idioma', () => {
    const n = nodo(describir(camposPagina('servicio'), { slug: { es: 'stands', ca: 'estands' } }, { idioma: 'ca' }), 'slug')
    expect(n).toMatchObject({ control: 'direcciones', texto: 'estands', referencia: 'stands', rutaIdioma: 'slug.ca' })
  })
  it('se pueden omitir campos (la página de inicio no tiene dirección)', () => {
    expect(nodo(describir(camposPagina('inicio'), {}, { omitir: ['slug'] }), 'slug')).toBeUndefined()
  })
  it('un idioma desconocido es un error de programación', () => {
    expect(() => describir({}, {}, { idioma: 'fr' })).toThrow()
  })
})

describe('Formularios: cambios (sin tocar el original)', () => {
  it('fijar y leer en rutas con listas', () => {
    const original = { a: [{ id: 'x', b: { es: '1' } }] }
    const nuevo = fijar(original, ['a', 0, 'b', 'en'], '2')
    expect(nuevo).toEqual({ a: [{ id: 'x', b: { es: '1', en: '2' } }] })
    expect(original).toEqual({ a: [{ id: 'x', b: { es: '1' } }] })
    expect(leerEn(nuevo, ['a', 0, 'b', 'en'])).toBe('2')
    expect(fijar({ a: 1, b: 2 }, ['a'], undefined)).toEqual({ b: 2 })
  })
  it('un texto vacío deja el idioma pendiente (y el campo vacío desaparece)', () => {
    expect(fijarTraduccion({ t: { es: 'Hola', en: 'Hi' } }, ['t'], 'en', '')).toEqual({ t: { es: 'Hola' } })
    expect(fijarTraduccion({ t: { es: 'Hola' } }, ['t'], 'es', '')).toEqual({})
    expect(fijarTraduccion({}, ['t'], 'ca', 'Hola')).toEqual({ t: { ca: 'Hola' } })
  })
  it('añadir, quitar y mover elementos de una lista; lo que resulta pasa el validador', () => {
    const campo = esquemaDe('tarjetas').contenido.tarjetas
    let c = contenidoInicial('tarjetas', crearId)
    expect(c.tarjetas).toHaveLength(1)
    c = anadirElemento(c, ['tarjetas'], campo, crearId)
    c = anadirElemento(c, ['tarjetas'], campo, crearId)
    expect(c.tarjetas).toHaveLength(3)
    expect(new Set(c.tarjetas.map((t) => t.id)).size).toBe(3)
    expect(c.tarjetas[1].titulo.es).toMatch(/^\[PENDIENTE/)
    const ids = c.tarjetas.map((t) => t.id)
    c = moverElemento(c, ['tarjetas'], 0, 1)
    expect(c.tarjetas.map((t) => t.id)).toEqual([ids[1], ids[0], ids[2]])
    expect(moverElemento(c, ['tarjetas'], 0, -1)).toBe(c)
    c = quitarElemento(c, ['tarjetas'], 2)
    expect(c.tarjetas.map((t) => t.id)).toEqual([ids[1], ids[0]])
    expect(validarSeccion('tarjetas', { content: c }).ok).toBe(true)
    for (let i = 0; i < 10; i++) c = anadirElemento(c, ['tarjetas'], campo, crearId)
    expect(c.tarjetas).toHaveLength(6) // máximo de la lista
  })
  it.each(Object.keys(ESQUEMAS))('«%s»: añadir un elemento a cada lista da un contenido válido', (tipo) => {
    const e = esquemaDe(tipo)
    let c = contenidoInicial(tipo, crearId)
    for (const [clave, campo] of Object.entries(e.contenido)) {
      if (campo.tipo === 'lista') c = anadirElemento(c, [clave], campo, crearId)
    }
    // Las imágenes obligatorias nacen vacías (null) y los ids deben existir en la biblioteca: lo demás, válido.
    const r = validarSeccion(tipo, { content: c })
    expect(r.errores).toEqual([])
  })
  it('ids nuevos con el formato que acepta la API', () => {
    for (let i = 0; i < 50; i++) expect(nuevoIdElemento()).toMatch(/^[a-z0-9]{1,16}$/)
  })
  it('cambiar el tipo de un enlace conserva la etiqueta y quita lo que no usa', () => {
    expect(cambiarTipoEnlace({ tipo: 'pagina', page_id: 'pag_stands', ancla: 'precios', etiqueta: { es: 'Ver' } }, 'url')).toEqual({ tipo: 'url', etiqueta: { es: 'Ver' } })
    expect(cambiarTipoEnlace({ tipo: 'correo', url: 'a@b.com' }, 'telefono')).toEqual({ tipo: 'telefono', url: 'a@b.com' })
    expect(cambiarTipoEnlace({ tipo: 'pagina', page_id: 'x', ancla: 'y' }, 'ancla')).toEqual({ tipo: 'ancla', ancla: 'y' })
    expect(cambiarTipoEnlace({ tipo: 'url' }, '')).toBeUndefined()
    expect(() => cambiarTipoEnlace({}, 'javascript')).toThrow()
  })
  it('mover un id en una lista de ids (ordenar páginas y secciones)', () => {
    expect(moverId(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(moverId(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c'])
    expect(moverId(['a'], 'x', 1)).toEqual(['a'])
  })
  it('solo se envía lo que ha cambiado; lo vaciado va vacío ({} o null)', () => {
    expect(cambiosDe({ a: 1, b: { es: 'x' }, c: true }, { a: 1, b: { es: 'y' }, c: true })).toEqual({ b: { es: 'y' } })
    expect(cambiosDe({ title: { es: 'x' }, anio: 2020 }, {})).toEqual({ title: {}, anio: null })
    expect(validarCampos(camposPagina('pagina'), { title: {} }).ok).toBe(true)
    expect(validarCampos(CAMPOS_PAGINA_LEGAL, { title: {} }).ok).toBe(true)
  })
})

describe('Formularios: resúmenes', () => {
  it('primer texto de una sección, sin HTML y recortado', () => {
    expect(primerTexto(esquemaDe('texto').contenido, { texto: { es: '<p>Transformando <strong>ideas</strong> en espacios</p>' } })).toBe('Transformando ideas en espacios')
    expect(primerTexto(esquemaDe('tarjetas').contenido, { tarjetas: [{ id: 'a', titulo: { es: 'Uno' } }] })).toBe('Uno')
    expect(primerTexto(esquemaDe('cta').contenido, { boton: { tipo: 'url', etiqueta: { es: 'Contacto' } } })).toBe('Contacto')
    expect(primerTexto(esquemaDe('texto').contenido, { texto: { es: 'a'.repeat(200) } }, 'es', 20)).toHaveLength(20)
    expect(primerTexto(esquemaDe('cta').contenido, { texto: { es: 'Hola' } }, 'en')).toBe('Hola') // respaldo en español
  })
  it('texto plano y textos por idioma', () => {
    expect(textoPlano('<p>A&amp;B<br>C</p>')).toBe('A&B C')
    expect(enIdioma({ es: 'Hola', ca: 'Hola!' }, 'ca')).toBe('Hola!')
    expect(enIdioma(null)).toBe('')
  })
})

describe('Direcciones del panel', () => {
  it('cada pantalla del menú tiene su dirección y vuelve a la misma pantalla', () => {
    for (const clave of Object.keys(PANTALLAS)) expect(leerRuta(rutaDe(clave)).pantalla, clave).toBe(clave)
    expect(rutaDe('inicio')).toBe('/admin')
    expect(leerRuta('/admin/').pantalla).toBe('inicio')
  })
  it('están todas las pantallas del §3 (y el manual, al final)', () => {
    expect(MENU.flatMap((g) => g.pantallas.map((p) => p.titulo))).toEqual([
      'Inicio', 'Páginas', 'Bloques globales', 'Menú y pie', 'Trabajos', 'Blog', 'Medios', 'Marca', 'Legal', 'Cookies',
      'Idiomas', 'Newsletter', 'Mensajes', 'Ajustes', 'Seguridad', 'Manual',
    ])
  })
  it('editor de página (con pestaña y sección) y bloque', () => {
    expect(leerRuta('/admin/paginas/pag_stands')).toEqual({ pantalla: 'editor', params: { id: 'pag_stands', pestana: 'secciones' } })
    expect(leerRuta('/admin/paginas/pag_stands/ajustes')).toEqual({ pantalla: 'editor', params: { id: 'pag_stands', pestana: 'ajustes' } })
    expect(leerRuta('/admin/paginas/pag_stands', '?seccion=abc1')).toEqual({ pantalla: 'editor', params: { id: 'pag_stands', pestana: 'secciones', seccion: 'abc1' } })
    expect(rutaDe('editor', { id: 'pag_stands', pestana: 'ajustes' })).toBe('/admin/paginas/pag_stands/ajustes')
    expect(rutaDe('editor', { id: 'pag_stands', seccion: 'abc1' })).toBe('/admin/paginas/pag_stands?seccion=abc1')
    expect(leerRuta('/admin/bloques/blq_cifras')).toEqual({ pantalla: 'bloque', params: { id: 'blq_cifras' } })
    expect(pantallaDelMenu('editor')).toBe('paginas')
    expect(pantallaDelMenu('bloque')).toBe('bloques')
  })
  it('direcciones raras: página no encontrada', () => {
    for (const r of ['/admin/nada', '/admin/paginas/<x>', '/admin/paginas/a/b/c', '/admin/paginas/a/otra', '/otra', '/administrador', '/admin/mensajes/1', '/admin/bloques/a/b']) {
      expect(leerRuta(r).pantalla, r).toBe('no_encontrada')
    }
    expect(leerRuta('/admin/paginas/pag_x', '?seccion=<script>').params.seccion).toBeUndefined()
  })
  it('la vista previa tiene su dirección (llega en la fase 2)', () => {
    expect(leerRuta('/admin/vista-previa/es/stands')).toEqual({ pantalla: 'vista_previa', params: { ruta: 'es/stands' } })
  })
  it('Newsletter, Blog y Trabajos solo aparecen con su módulo activado', () => {
    const titulos = (m) => menuVisible(m).flatMap((g) => g.pantallas.map((p) => p.clave))
    expect(titulos({ blog: true, trabajos: true, newsletter: false })).not.toContain('newsletter')
    expect(titulos({ blog: true, trabajos: true, newsletter: true })).toContain('newsletter')
    expect(titulos({ blog: false, trabajos: true })).not.toContain('blog')
    expect(titulos({})).toEqual(expect.arrayContaining(['inicio', 'paginas', 'seguridad']))
  })
})

describe('Modales (anexo B.2)', () => {
  it('se cierran con un clic que empieza y termina en el fondo', () => {
    const v = vigilanteFondo()
    v.abajo(true)
    expect(v.arriba(true)).toBe(true)
  })
  it('NO se cierran al seleccionar texto dentro y soltar el ratón fuera (ni al revés)', () => {
    const v = vigilanteFondo()
    v.abajo(false)
    expect(v.arriba(true)).toBe(false)
    v.abajo(true)
    expect(v.arriba(false)).toBe(false)
    expect(v.arriba(true)).toBe(false) // sin mousedown previo
  })
  it('Escape cierra; el foco da la vuelta dentro del modal', () => {
    expect(cierraConTecla('Escape')).toBe(true)
    expect(cierraConTecla('Enter')).toBe(false)
    expect(siguienteFoco(2, 3, false)).toBe(0)
    expect(siguienteFoco(0, 3, true)).toBe(2)
    expect(siguienteFoco(1, 3, false)).toBe(-1)
    expect(siguienteFoco(-1, 3, false)).toBe(0)
    expect(siguienteFoco(0, 0, false)).toBe(-1)
  })
})

describe('Formatos', () => {
  it('fechas en hora de España', () => {
    expect(fechaHora('2026-11-27T11:05:00.000Z')).toBe('27/11/26, 12:05')
    expect(fecha('2026-11-27')).toMatch(/27 nov\.? 2026/)
    expect(fechaHora(null)).toBe('—')
    expect(fechaHora('no')).toBe('—')
  })
  it('tamaños', () => {
    expect(tamano(500)).toBe('500 B')
    expect(tamano(41210)).toBe('40 KB')
    expect(tamano(1572864)).toBe('1,5 MB')
  })
  it('frases del registro de actividad', () => {
    expect(frase({ actor: 'mireia@x.com', action: 'editar', entity: 'seccion' }, { 'mireia@x.com': 'Mireia' })).toBe('Mireia cambió una sección')
    expect(frase({ actor: 'a@x.com', action: 'acceso', entity: 'sesion' })).toBe('a@x.com entró en el panel')
    // Turno de edición
    const n = { 'mireia@x.com': 'Mireia', 'silvana@x.com': 'Silvana' }
    expect(frase({ actor: 'mireia@x.com', action: 'editar', entity: 'turno', entity_id: 'pagina:pag_stands', detail: { tomado: true } }, n)).toBe('Mireia empezó a editar una página')
    expect(frase({ actor: 'mireia@x.com', action: 'editar', entity: 'turno', entity_id: 'bloque:blq_cifras', detail: { tomado: true } }, n)).toBe('Mireia empezó a editar un bloque global')
    expect(frase({ actor: 'silvana@x.com', action: 'editar', entity: 'turno', entity_id: 'pagina:pag_stands', detail: { tomado: true, quitado_a: 'mireia@x.com', cedido: true } }, n)).toBe('Silvana pasó a editar una página que editaba Mireia')
  })
  it('miniaturas: solo claves media/…, la variante más cercana', () => {
    const m = { variants: [{ w: 960, key: 'media/abc/960.webp' }, { w: 480, key: 'media/abc/480.webp' }] }
    expect(urlMiniatura(m)).toBe('/media/abc/480.webp')
    expect(urlMiniatura(m, 900)).toBe('/media/abc/960.webp')
    expect(urlMiniatura({ variants: [{ w: 480, key: 'https://otra-web.com/x.webp' }] })).toBeNull()
    expect(urlMiniatura(null)).toBeNull()
  })
})

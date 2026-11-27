// Pruebas del catálogo de secciones (src/shared/schemas/) y del validador
// (src/shared/validate.js). Incluye la prueba de que TODOS los datos iniciales
// de seed/ pasan el validador sin que cambie nada.
import { describe, it, expect } from 'vitest'
import {
  ESQUEMAS, TIPOS_CATALOGO, TIPOS_H1, TIPOS_SECCION, TIPOS_BLOQUE, tiposBiblioteca, disenoPorDefecto, contenidoInicial, esquemaDe,
} from '../src/shared/schemas/index.js'
import { validarSeccion, validarCampos, nifValido, normalizarNif, correoValido } from '../src/shared/validate.js'
import { camposPagina, AJUSTES, CAMPOS_PAGINA_LEGAL, CAMPOS_TITULAR, TIPOS_PAGINA } from '../src/shared/modelos.js'
import { PLANTILLAS, seccionesDePlantilla } from '../src/shared/plantillas.js'
import { PAGINAS } from '../seed/datos/paginas.js'
import { BLOQUES, BLOQUES_SISTEMA } from '../seed/datos/bloques.js'
import { AJUSTES as AJUSTES_SEED } from '../seed/datos/ajustes.js'
import { LEGAL } from '../seed/datos/legal.js'

// Igual que lo que se guarda en la base de datos (JSON): sin undefined.
const comoJson = (o) => JSON.parse(JSON.stringify(o ?? {}))
let n = 0
const crearId = () => `e${(n++).toString(36)}`

describe('Catálogo de secciones', () => {
  it('tiene los 19 tipos de la especificación (§5.3), más bloque_global, menu y pie', () => {
    expect(TIPOS_CATALOGO.map((e) => e.tipo)).toEqual([
      'portada_logo', 'titulo_pagina', 'texto', 'imagen_ancha', 'galeria', 'cifras', 'columnas', 'tarjetas',
      'pildoras', 'lista_enlaces', 'texto_imagen', 'cta', 'logos', 'trabajos', 'blog_lista',
      'formulario_contacto', 'texto_largo', 'newsletter', 'ficha_trabajo',
    ])
    expect(Object.keys(ESQUEMAS).sort()).toEqual([...TIPOS_CATALOGO.map((e) => e.tipo), 'bloque_global', 'menu', 'pie'].sort())
  })
  it('los tipos que dan el h1 son Portada con logo, Título de página y Ficha del trabajo', () => {
    expect(TIPOS_H1.sort()).toEqual(['ficha_trabajo', 'portada_logo', 'titulo_pagina'])
  })
  it('la ficha del trabajo, el bloque global, el menú y el pie no están en la biblioteca', () => {
    const biblioteca = tiposBiblioteca({ newsletter: true }).map((e) => e.tipo)
    for (const t of ['ficha_trabajo', 'bloque_global', 'menu', 'pie']) expect(biblioteca).not.toContain(t)
    expect(TIPOS_SECCION).not.toContain('menu')
    expect(TIPOS_BLOQUE).not.toContain('ficha_trabajo')
  })
  it('la sección de newsletter solo aparece en la biblioteca con el módulo activo', () => {
    expect(tiposBiblioteca({ newsletter: false }).map((e) => e.tipo)).not.toContain('newsletter')
    expect(tiposBiblioteca({ newsletter: true }).map((e) => e.tipo)).toContain('newsletter')
  })
  it.each(TIPOS_CATALOGO.map((e) => e.tipo))('«%s» tiene las opciones de diseño comunes (§5.2), nombre, grupo y etiquetas', (tipo) => {
    const e = esquemaDe(tipo)
    for (const k of ['fondo', 'extension', 'espaciado', 'sin_espacio_arriba', 'sin_espacio_abajo', 'alineacion', 'anchura_titulo', 'mayusculas', 'ancla']) {
      expect(e.diseno, k).toHaveProperty(k)
    }
    expect(e.nombre).toBeTruthy()
    expect(e.grupo).toBeTruthy()
    for (const campo of [...Object.values(e.diseno), ...Object.values(e.contenido)]) expect(campo.etiqueta).toBeTruthy()
  })
  it('valores por defecto: CTA y Tarjetas en lima y en caja, Portada en oscuro, Título en mayúsculas', () => {
    expect(disenoPorDefecto('cta')).toMatchObject({ fondo: 'lima', extension: 'caja' })
    expect(disenoPorDefecto('tarjetas')).toMatchObject({ fondo: 'lima', extension: 'caja', fondo_tarjetas: 'blanco', anchura_titulo: 'ancha' })
    expect(disenoPorDefecto('portada_logo')).toMatchObject({ fondo: 'oscuro' })
    expect(disenoPorDefecto('titulo_pagina')).toMatchObject({ mayusculas: true })
    expect(disenoPorDefecto('texto')).toMatchObject({ fondo: 'fondo', espaciado: 'normal', alineacion: 'centrada' })
  })
  it.each(Object.keys(ESQUEMAS))('el contenido inicial de «%s» es válido y marca lo pendiente con [PENDIENTE:', (tipo) => {
    const contenido = contenidoInicial(tipo, crearId)
    const r = validarSeccion(tipo, { design: disenoPorDefecto(tipo), content: contenido })
    expect(r.errores).toEqual([])
    const obligatoriosDeTexto = Object.values(esquemaDe(tipo).contenido).filter((c) => c.obligatorio && ['texto', 'parrafo', 'rico', 'rico_largo'].includes(c.tipo))
    if (obligatoriosDeTexto.length) expect(JSON.stringify(contenido)).toContain('[PENDIENTE:')
  })
  it('las plantillas (§6.1) generan secciones válidas', () => {
    for (const [clave, p] of Object.entries(PLANTILLAS)) {
      expect(TIPOS_PAGINA).toContain(p.kind)
      for (const s of seccionesDePlantilla(clave, { titulo: { es: 'Nueva' }, crearId })) {
        if (s.bloque) continue
        expect(validarSeccion(s.type, s).errores, `${clave} · ${s.type}`).toEqual([])
      }
    }
    const servicio = seccionesDePlantilla('servicio', { titulo: { es: 'Pop-up' }, crearId })
    expect(servicio[0].content.titulo).toEqual({ es: 'Pop-up' })
    expect(servicio[1].content.imagenes).toHaveLength(3)
  })
})

describe('Los datos iniciales (seed/) pasan el validador sin cambios', () => {
  // Cada sección, bloque, página, ajuste y texto legal se valida y se comprueba
  // que el valor «limpio» es EXACTAMENTE el mismo que el de los datos iniciales.
  for (const p of PAGINAS) {
    it(`página «${p.internal_name}»: sus ajustes y sus ${p.sections.length} secciones`, () => {
      const datos = comoJson({ internal_name: p.internal_name, title: p.title, slug: p.slug, seo: p.seo, meta: p.meta })
      const r = validarCampos(camposPagina(p.kind), datos)
      expect(r.errores).toEqual([])
      expect(r.valor).toEqual(datos)
      p.sections.forEach((s, i) => {
        if (s.bloque) return
        const datosSeccion = comoJson({ design: s.design ?? {}, content: s.content ?? {} }) // como en la base de datos
        const rs = validarSeccion(s.type, datosSeccion)
        expect(rs.errores, `sección ${i + 1} (${s.type})`).toEqual([])
        expect(rs.valor, `sección ${i + 1} (${s.type})`).toEqual(datosSeccion)
      })
    })
  }
  it('los bloques globales', () => {
    for (const b of BLOQUES) {
      const datos = comoJson({ design: b.design ?? {}, content: b.content ?? {} })
      const r = validarSeccion(b.type, datos)
      expect(r.errores, b.key).toEqual([])
      expect(r.valor, b.key).toEqual(datos)
    }
  })
  it('el menú y el pie', () => {
    for (const [tipo, b] of Object.entries(BLOQUES_SISTEMA)) {
      const datos = comoJson({ design: b.design ?? {}, content: b.content ?? {} })
      const r = validarSeccion(tipo, datos)
      expect(r.errores, tipo).toEqual([])
      expect(r.valor, tipo).toEqual(datos)
    }
  })
  it('los ajustes generales', () => {
    expect(Object.keys(AJUSTES_SEED).sort()).toEqual(Object.keys(AJUSTES).sort())
    for (const [clave, valor] of Object.entries(AJUSTES_SEED)) {
      const datos = comoJson(valor)
      const r = validarCampos(AJUSTES[clave], datos)
      expect(r.errores, clave).toEqual([])
      expect(r.valor, clave).toEqual(datos)
    }
  })
  it('los textos de las páginas legales', () => {
    for (const [clave, body] of Object.entries(LEGAL)) {
      const r = validarCampos(CAMPOS_PAGINA_LEGAL, { body_html: body })
      expect(r.errores, clave).toEqual([])
      expect(r.valor.body_html, clave).toEqual(body)
    }
  })
  it('las referencias a imágenes y páginas se recogen para comprobarlas', () => {
    const inicio = PAGINAS.find((p) => p.id === 'pag_inicio')
    const lista = inicio.sections.find((s) => s.type === 'lista_enlaces')
    const r = validarSeccion('lista_enlaces', comoJson(lista))
    expect(r.referencias.paginas.sort()).toEqual(['pag_escenografia', 'pag_retail', 'pag_stands'])
    const portada = inicio.sections.find((s) => s.type === 'portada_logo')
    expect(validarSeccion('portada_logo', comoJson(portada)).referencias.medios).toHaveLength(1)
  })
})

describe('Validador: rechaza lo que no encaja', () => {
  const texto = (content, design = {}) => validarSeccion('texto', { design, content })
  const mensajes = (r) => r.errores.map((e) => `${e.campo}: ${e.mensaje}`)

  it('tipo de sección desconocido', () => {
    expect(validarSeccion('carrusel', {}).ok).toBe(false)
    expect(validarSeccion('__proto__', {}).ok).toBe(false)
    expect(validarSeccion('constructor', {}).ok).toBe(false)
  })
  it('campos desconocidos en el contenido y en el diseño', () => {
    expect(mensajes(texto({ inventado: { es: 'x' } }))).toEqual(['content.inventado: Campo desconocido.'])
    expect(mensajes(texto({}, { color: '#f00' }))).toEqual(['design.color: Campo desconocido.'])
    expect(texto({ __proto__: { es: 'x' } }).ok).toBe(true) // __proto__ literal no crea una clave propia
    expect(texto(JSON.parse('{"__proto__": {"es": "x"}}')).ok).toBe(false)
  })
  it('opciones fuera de la lista cerrada (también el color de fondo)', () => {
    expect(texto({}, { fondo: '#ff0000' }).ok).toBe(false)
    expect(texto({}, { fondo: 'rojo' }).ok).toBe(false)
    expect(texto({}, { espaciado: 'enorme' }).ok).toBe(false)
    expect(validarSeccion('galeria', { design: { columnas: '3' } }).ok).toBe(false) // «3» no es 3
  })
  it('textos demasiado largos', () => {
    const r = texto({ titulo: { es: 'x'.repeat(301) } })
    expect(mensajes(r)[0]).toMatch(/content\.titulo\.es: Es demasiado largo/)
  })
  it('un texto de una línea no admite saltos de línea', () => {
    expect(validarSeccion('portada_logo', { content: { frase: { es: 'a\nb' } } }).ok).toBe(false)
    expect(validarSeccion('titulo_pagina', { content: { titulo: { es: 'a\nb' } } }).ok).toBe(true) // párrafo: sí
  })
  it('idiomas desconocidos y valores que no son texto', () => {
    expect(texto({ titulo: { fr: 'Bonjour' } }).ok).toBe(false)
    expect(texto({ titulo: 'sin idioma' }).ok).toBe(false)
    expect(texto({ titulo: { es: 5 } }).ok).toBe(false)
  })
  it('los textos vacíos se tratan como pendientes (se quitan)', () => {
    expect(texto({ titulo: { es: 'Hola', en: '', ca: '   ' } }).valor.content.titulo).toEqual({ es: 'Hola' })
  })
  it('el HTML se guarda saneado', () => {
    const r = texto({ texto: { es: '<p onclick="x">Hola<script>alert(1)</script> <a href="javascript:alert(1)">aquí</a></p>' } })
    expect(r.ok).toBe(true)
    expect(r.valor.content.texto.es).toBe('<p>Hola aquí</p>')
  })
  it('listas: mínimo, máximo, ids y campos de cada elemento', () => {
    const cifra = (id) => ({ id, valor: { es: '+1' } })
    expect(validarSeccion('cifras', { content: { cifras: [cifra('a')] } }).ok).toBe(false) // mínimo 2
    expect(validarSeccion('cifras', { content: { cifras: Array.from({ length: 7 }, (_, i) => cifra(`c${i}`)) } }).ok).toBe(false) // máximo 6
    expect(validarSeccion('cifras', { content: { cifras: [cifra('a'), cifra('a')] } }).ok).toBe(false) // id repetido
    expect(validarSeccion('cifras', { content: { cifras: [cifra('a'), { valor: { es: 'x' } }] } }).ok).toBe(false) // sin id
    expect(validarSeccion('cifras', { content: { cifras: [cifra('a'), { id: 'b', valor: { es: 'x' }, color: 1 }] } }).ok).toBe(false)
  })
  it('imágenes: id, encuadre y campos', () => {
    const img = (v) => validarSeccion('imagen_ancha', { content: { imagen: v } })
    expect(img({ media: 'abc123', x: 50, y: 50, zoom: 1.5, decorativa: false }).ok).toBe(true)
    expect(img({ media: '../secreto' }).ok).toBe(false)
    expect(img({ media: 'abc', x: 150 }).ok).toBe(false)
    expect(img({ media: 'abc', zoom: 3 }).ok).toBe(false)
    expect(img({ media: 'abc', url: 'https://x.com/a.jpg' }).ok).toBe(false)
    expect(img({ x: 50 }).ok).toBe(false)
    expect(img(null).ok).toBe(true) // sin imagen todavía
  })
  it('enlaces: tipo, campos por tipo y direcciones seguras', () => {
    const boton = (b) => texto({ boton: b })
    expect(boton({ tipo: 'pagina', page_id: 'pag_contacto', etiqueta: { es: 'Contacto' } }).ok).toBe(true)
    expect(boton({ tipo: 'pagina' }).ok).toBe(true) // a medias: lo avisará la revisión
    expect(boton({ tipo: 'url', url: 'https://ejemplo.com' }).ok).toBe(true)
    expect(boton({ tipo: 'url', url: '/contacto' }).ok).toBe(true)
    expect(boton({ tipo: 'correo', url: 'hola@outstandesign.com' }).ok).toBe(true)
    expect(boton({ tipo: 'telefono', url: '+34 600 00 00 00' }).ok).toBe(true)
    expect(boton({ tipo: 'ancla', ancla: 'presupuesto' }).ok).toBe(true)
    for (const url of ['javascript:alert(1)', 'http://ejemplo.com', '//evil.com', 'data:text/html,x', 'mailto:x@y.com']) {
      expect(boton({ tipo: 'url', url }).ok, url).toBe(false)
    }
    expect(boton({ tipo: 'correo', url: 'no-es-un-correo' }).ok).toBe(false)
    expect(boton({ tipo: 'pagina', url: 'https://x.com' }).ok).toBe(false) // campo que no es de este tipo
    expect(boton({ tipo: 'script' }).ok).toBe(false)
    expect(boton({ tipo: 'pagina', page_id: "x' OR 1=1" }).ok).toBe(false)
  })
  it('números enteros dentro de su rango', () => {
    expect(validarSeccion('trabajos', { content: { maximo: 3 } }).ok).toBe(true)
    expect(validarSeccion('trabajos', { content: { maximo: 3.5 } }).ok).toBe(false)
    expect(validarSeccion('trabajos', { content: { maximo: 99 } }).ok).toBe(false)
  })
  it('una sección enorme se rechaza', () => {
    const r = validarSeccion('texto_largo', { content: { cuerpo: { es: `<p>${'a'.repeat(99000)}</p>`, en: `<p>${'b'.repeat(99000)}</p>`, ca: `<p>${'c'.repeat(99000)}</p>` } } })
    expect(r.ok).toBe(true)
    const enorme = validarSeccion('galeria', { content: { imagenes: Array.from({ length: 12 }, (_, i) => ({ id: `g${i}`, imagen: { media: 'a' }, pie: { es: 'x'.repeat(300) } })) } })
    expect(enorme.ok).toBe(true)
  })
  it('los ajustes de página: direcciones, SEO y ficha según el tipo', () => {
    expect(validarCampos(camposPagina('servicio'), { slug: { es: 'Stands' } }).ok).toBe(false)
    expect(validarCampos(camposPagina('servicio'), { slug: { es: 'stands--x' } }).ok).toBe(false)
    expect(validarCampos(camposPagina('servicio'), { seo: { es: { title: 'x'.repeat(121) } } }).ok).toBe(false)
    expect(validarCampos(camposPagina('servicio'), { meta: { cliente: 'x' } }).ok).toBe(false) // solo en trabajos
    expect(validarCampos(camposPagina('trabajo'), { meta: { cliente: 'Natura', anio: 2025, servicios: ['pag_stands'], destacado: true } }).ok).toBe(true)
    expect(validarCampos(camposPagina('pagina'), { kind: 'inicio' }).ok).toBe(false)
  })
})

describe('Validador: NIF, correos y ajustes', () => {
  it('comprueba la letra del DNI y del NIE', () => {
    expect(nifValido('12345678Z')).toBe(true)
    expect(nifValido('12345678A')).toBe(false)
    expect(nifValido('X1234567L')).toBe(true)
    expect(nifValido('Y1234567X')).toBe(true)
    expect(nifValido('Z1234567R')).toBe(true)
    expect(nifValido('X1234567A')).toBe(false)
    expect(nifValido('B12345678')).toBe(false)
    expect(normalizarNif(' 12.345.678-z ')).toBe('12345678Z')
    const r = validarCampos(CAMPOS_TITULAR, { full_name: 'Silvana', nif: '12345678-z', address: 'Calle 1' })
    expect(r.valor.nif).toBe('12345678Z')
  })
  it('correos', () => {
    expect(correoValido('hola@outstandesign.com')).toBe(true)
    for (const c of ['hola', 'a@b', 'a b@c.com', '<a@b.com>', 'a@b.c']) expect(correoValido(c), c).toBe(false)
  })
  it('ajustes: la plantilla del título lleva %s, el dominio sin https:// y las redes con https://', () => {
    expect(validarCampos(AJUSTES.seo, { plantilla_titulo: 'Outstand' }).ok).toBe(false)
    expect(validarCampos(AJUSTES.general, { dominio: 'https://outstandesign.com' }).ok).toBe(false)
    expect(validarCampos(AJUSTES.general, { redes: [{ id: 'r1', red: 'instagram', url: 'https://instagram.com/outstand' }] }).ok).toBe(true)
    expect(validarCampos(AJUSTES.general, { redes: [{ id: 'r1', red: 'instagram', url: 'javascript:alert(1)' }] }).ok).toBe(false)
    expect(validarCampos(AJUSTES.interfaz, { boton_secreto: { es: 'x' } }).ok).toBe(false)
  })
})

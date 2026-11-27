// Plantillas de página (especificación §6.1). Una plantilla solo decide las
// secciones con las que nace la página; después todo se puede cambiar.
// JavaScript puro: lo usan la API (al crear una página) y el panel (para
// enseñar las plantillas al elegir).
import { contenidoInicial } from './schemas/index.js'

/** Sección con el contenido inicial de su tipo y algunos cambios. */
const s = (type, { design = {}, content = {} } = {}) => ({ type, design, content })
/** Sección que apunta a un bloque global por su clave (si existe). */
const b = (clave) => ({ bloque: clave })

/** n elementos de galería vacíos (las fotos se eligen después). */
const fotos = (n) => (crearId) => Array.from({ length: n }, () => ({ id: crearId(), imagen: null }))

export const PLANTILLAS = {
  servicio: {
    kind: 'servicio',
    nombre: 'Servicio',
    descripcion: 'Como Stands: título, galería, textos, subservicios, modalidades y presupuesto.',
    secciones: [
      s('titulo_pagina', { design: { tamano: 'enorme' } }),
      s('galeria', { content: { imagenes: fotos(3) } }),
      s('texto'),
      s('columnas'),
      s('lista_enlaces', { content: { origen: 'subpaginas' } }),
      s('tarjetas'),
      s('texto'),
      s('columnas', { design: { numeracion: 'numeros', anchura_titulo: 'ancha' } }),
      b('presupuesto'),
      s('lista_enlaces', { design: { fondo: 'oscuro', tamano: 'medio', flecha: false, sin_espacio_abajo: true }, content: { origen: 'subpaginas' } }),
    ],
  },
  subservicio: {
    kind: 'subservicio',
    nombre: 'Subservicio',
    descripcion: 'Como Retail: título, galería, texto, contacto, píldoras, bloques apilados y presupuesto.',
    madre: 'servicio',
    secciones: [
      s('titulo_pagina'),
      s('galeria', { content: { imagenes: fotos(3) } }),
      s('texto'),
      b('cta_contacto'),
      s('pildoras'),
      s('columnas', { design: { disposicion: 'apilada', tamano_titulo: 'grande' } }),
      b('presupuesto'),
      s('lista_enlaces', { content: { origen: 'hermanas' } }),
    ],
  },
  pagina: {
    kind: 'pagina',
    nombre: 'Página libre',
    descripcion: 'Título y texto.',
    secciones: [s('titulo_pagina'), s('texto')],
  },
  contacto: {
    kind: 'pagina',
    nombre: 'Contacto',
    descripcion: 'Título y formulario de contacto.',
    secciones: [s('titulo_pagina'), s('formulario_contacto')],
  },
  indice_trabajos: {
    kind: 'pagina',
    nombre: 'Índice de trabajos',
    descripcion: 'Título y todos los trabajos, con filtro por servicio.',
    secciones: [s('titulo_pagina'), s('trabajos', { design: { filtro: true }, content: { origen: 'todos' } })],
  },
  trabajo: {
    kind: 'trabajo',
    nombre: 'Trabajo',
    descripcion: 'Ficha del trabajo, galería, texto largo y trabajos relacionados.',
    madre: 'trabajos',
    secciones: [
      s('ficha_trabajo'),
      s('galeria', { design: { columnas: 2 } }),
      s('texto_largo'),
      s('trabajos', { content: { origen: 'servicio', maximo: 3 } }),
    ],
  },
  indice_blog: {
    kind: 'pagina',
    nombre: 'Índice del blog',
    descripcion: 'Título y todos los artículos.',
    secciones: [s('titulo_pagina'), s('blog_lista')],
  },
}

/**
 * Secciones con las que nace una página de una plantilla.
 * @param {string} plantilla
 * @param {{ titulo?: object, crearId: () => string }} opciones
 * @returns {Array<{ type: string, design: object, content: object } | { bloque: string }>}
 */
export function seccionesDePlantilla(plantilla, { titulo, crearId }) {
  const p = PLANTILLAS[plantilla]
  if (!p) return []
  return p.secciones.map((sec) => {
    if (sec.bloque) return { ...sec }
    const content = { ...contenidoInicial(sec.type, crearId) }
    for (const [clave, valor] of Object.entries(sec.content)) content[clave] = typeof valor === 'function' ? valor(crearId) : valor
    // El título de página nace con el título de la página.
    if (sec.type === 'titulo_pagina' && titulo?.es) content.titulo = { ...titulo }
    return { type: sec.type, design: { ...sec.design }, content }
  })
}

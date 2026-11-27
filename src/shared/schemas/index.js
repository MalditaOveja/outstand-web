// Catálogo de tipos de sección (especificación §5.3): los 19 tipos de la
// biblioteca, la sección que apunta a un bloque global y los dos tipos que
// solo usan los bloques del sistema (menú y pie).
//
// Añadir un tipo de sección = escribir su archivo aquí (y, en la fase 2, su
// componente en src/site/sections/). El panel dibuja el formulario a partir
// del esquema y la API valida con el mismo archivo (shared/validate.js).
import portada_logo from './portada_logo.js'
import titulo_pagina from './titulo_pagina.js'
import texto from './texto.js'
import imagen_ancha from './imagen_ancha.js'
import galeria from './galeria.js'
import cifras from './cifras.js'
import columnas from './columnas.js'
import tarjetas from './tarjetas.js'
import pildoras from './pildoras.js'
import lista_enlaces from './lista_enlaces.js'
import texto_imagen from './texto_imagen.js'
import cta from './cta.js'
import logos from './logos.js'
import trabajos from './trabajos.js'
import blog_lista from './blog_lista.js'
import formulario_contacto from './formulario_contacto.js'
import texto_largo from './texto_largo.js'
import newsletter from './newsletter.js'
import ficha_trabajo from './ficha_trabajo.js'
import bloque_global from './bloque_global.js'
import menu from './menu.js'
import pie from './pie.js'

/** Los 19 tipos del catálogo, en el orden de la especificación. */
export const TIPOS_CATALOGO = [
  portada_logo, titulo_pagina, texto, imagen_ancha, galeria, cifras, columnas, tarjetas, pildoras,
  lista_enlaces, texto_imagen, cta, logos, trabajos, blog_lista, formulario_contacto, texto_largo,
  newsletter, ficha_trabajo,
]

/** Todos los esquemas por tipo (los 19 + bloque_global + menu + pie). */
export const ESQUEMAS = Object.freeze(Object.fromEntries(
  [...TIPOS_CATALOGO, bloque_global, menu, pie].map((e) => [e.tipo, e]),
))

/** Grupos de la biblioteca de secciones (§3.5), en orden. */
export const GRUPOS_BIBLIOTECA = [
  'Cabeceras', 'Texto', 'Imagen', 'Listas', 'Llamadas a la acción', 'Contenido automático', 'Formularios', 'Bloques globales',
]

/** Tipos que dan el h1 de la página (§5.2, «Encabezados automáticos»). */
export const TIPOS_H1 = TIPOS_CATALOGO.filter((e) => e.h1).map((e) => e.tipo)

/** Tipos que se pueden usar como sección de una página (no menú ni pie). */
export const TIPOS_SECCION = [...TIPOS_CATALOGO.map((e) => e.tipo), 'bloque_global']

/** Tipos que puede tener un bloque global creado por las administradoras. */
export const TIPOS_BLOQUE = TIPOS_CATALOGO.filter((e) => e.biblioteca).map((e) => e.tipo)

/** El esquema de un tipo, o undefined. */
export const esquemaDe = (tipo) => (Object.hasOwn(ESQUEMAS, tipo) ? ESQUEMAS[tipo] : undefined)

/**
 * Tipos de la biblioteca (§3.5) según los módulos activos: la sección de
 * newsletter solo aparece con el módulo encendido.
 * @param {{ newsletter?: boolean }} modulos
 */
export function tiposBiblioteca(modulos = {}) {
  return TIPOS_CATALOGO.filter((e) => e.biblioteca && (!e.modulo || modulos[e.modulo]))
}

/** Valores por defecto de las opciones de diseño de un tipo. */
export function disenoPorDefecto(tipo) {
  const e = esquemaDe(tipo)
  if (!e) return {}
  return Object.fromEntries(Object.entries(e.diseno).filter(([, c]) => c.defecto !== undefined).map(([k, c]) => [k, c.defecto]))
}

/** Texto de ayuda de un campo pendiente de rellenar (anexo E.3, punto 5). */
export const pendiente = (etiqueta) => `[PENDIENTE: ${String(etiqueta ?? 'texto').toLowerCase()}]`

function valorInicial(campo, crearId) {
  switch (campo.tipo) {
    case 'texto':
    case 'parrafo':
      return campo.obligatorio ? { es: pendiente(campo.etiqueta) } : undefined
    case 'rico':
    case 'rico_largo':
      return campo.obligatorio ? { es: `<p>${pendiente(campo.etiqueta)}</p>` } : undefined
    case 'seleccion':
    case 'interruptor':
    case 'numero':
      return campo.defecto
    case 'lista':
      return Array.from({ length: campo.min }, () => ({ id: crearId(), ...contenidoDeCampos(campo.campos, crearId) }))
    case 'imagen':
      return campo.obligatorio ? null : undefined
    default:
      return undefined
  }
}

function contenidoDeCampos(campos, crearId) {
  const r = {}
  for (const [clave, campo] of Object.entries(campos)) {
    const v = valorInicial(campo, crearId)
    if (v !== undefined) r[clave] = v
  }
  return r
}

/**
 * Valores con los que nace un grupo de campos (lo usa también el panel al
 * añadir un elemento a una lista): mismas reglas que contenidoInicial.
 * @param {Record<string, object>} campos
 * @param {() => string} crearId
 */
export function valoresIniciales(campos, crearId) {
  return contenidoDeCampos(campos, crearId)
}

/**
 * Contenido con el que nace una sección nueva (§3.5): los textos obligatorios
 * llevan «[PENDIENTE: …]» y las listas, el número mínimo de elementos.
 * @param {string} tipo
 * @param {() => string} crearId  genera el id de cada elemento de una lista
 */
export function contenidoInicial(tipo, crearId) {
  const e = esquemaDe(tipo)
  return e ? contenidoDeCampos(e.contenido, crearId) : {}
}

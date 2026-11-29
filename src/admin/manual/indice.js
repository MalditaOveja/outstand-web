// Manual dentro del panel (decisión 23; fase 3, parte 6): índice, apartado de
// cada pantalla y búsqueda. JavaScript puro (lo usan el panel y las pruebas).
import { APARTADOS_ESCRITOS, GRUPOS_MANUAL } from './apartados.js'
import { REFERENCIA } from './referencia.js'
import { buscar as buscarEn, textoPlano } from './texto.js'

export { GRUPOS_MANUAL }

/** Todos los apartados, en el orden del índice. */
export const LISTA = GRUPOS_MANUAL.flatMap((g) => [...APARTADOS_ESCRITOS, ...REFERENCIA].filter((a) => a.grupo === g))

/** apartado → datos */
export const APARTADOS = Object.freeze(Object.fromEntries(LISTA.map((a) => [a.clave, a])))

/** Separa «paginas#nueva-pagina» en { clave, parte }. */
export function leerDestino(destino) {
  const [clave, parte] = String(destino ?? '').split('#')
  return { clave, parte: parte || undefined }
}

/** ¿Tiene el manual este apartado (y esta parte, si se pide)? */
export function hayApartado(destino) {
  const { clave, parte } = leerDestino(destino)
  if (!Object.prototype.hasOwnProperty.call(APARTADOS, clave)) return false
  return !parte || (APARTADOS[clave].partes ?? []).some((p) => p.id === parte)
}

/** Apartado del «?» de cada pantalla (claves de rutas.js). */
export const AYUDA_PANTALLA = Object.freeze({
  inicio: 'inicio', paginas: 'paginas', editor: 'editor-de-pagina', bloques: 'bloques-globales', bloque: 'bloques-globales',
  menu_pie: 'menu-y-pie', trabajos: 'trabajos', blog: 'blog', medios: 'medios', marca: 'marca', legal: 'legal',
  cookies: 'cookies', idiomas: 'idiomas', newsletter: 'newsletter', mensajes: 'mensajes', ajustes: 'ajustes',
  seguridad: 'seguridad', vista_previa: 'vista-previa',
})

/** Apartado del «?» de las ventanas grandes (se abre en otra pestaña). */
export const AYUDA_VENTANA = Object.freeze({
  cambiar_imagen: 'cambiar-imagen',
  enlace: 'editor-de-texto#enlace',
  biblioteca: 'biblioteca-de-secciones',
  nueva_pagina: 'paginas#nueva-pagina',
})

/** Qué apartado abre el «?» de una pantalla (en el editor, el de la pestaña). */
export function ayudaDe(ruta) {
  if (!ruta) return null
  if (ruta.pantalla === 'editor' && ruta.params?.pestana === 'ajustes') return 'ajustes-de-la-pagina'
  return AYUDA_PANTALLA[ruta.pantalla] ?? null
}

/** Dirección del manual: /admin/manual, /admin/manual/<apartado>(#parte)(?buscar=…). */
export function rutaManual(destino, { buscar } = {}) {
  const { clave, parte } = leerDestino(destino)
  const q = buscar ? `?buscar=${encodeURIComponent(buscar)}` : ''
  return `/admin/manual${clave ? `/${clave}` : ''}${q}${parte ? `#${parte}` : ''}`
}

const tituloDe = (c) => APARTADOS[leerDestino(c).clave]?.titulo ?? c
export const plano = (s) => textoPlano(s, tituloDe)

/** Los textos de un apartado, sin marcas, con la parte a la que pertenece cada uno. */
export function trozosDe(a) {
  const fuera = []
  const de = (bloque, parte) => {
    if (bloque.para) fuera.push({ texto: plano(bloque.para), parte })
    for (const p of bloque.pasos ?? []) fuera.push({ texto: plano(p), parte })
    for (const g of bloque.opciones ?? []) {
      for (const [n, t] of g.items) fuera.push({ texto: `${plano(n)}: ${plano(t)}`, parte })
    }
    for (const [teclas, t] of bloque.atajos ?? []) fuera.push({ texto: `${plano(teclas)}: ${plano(t)}`, parte })
    for (const n of bloque.notas ?? []) fuera.push({ texto: `${plano(n.titulo)}. ${plano(n.texto)}`, parte })
    for (const n of bloque.noDisponible ?? []) fuera.push({ texto: `${plano(n.titulo)}: todavía no está disponible. ${plano(n.texto)}`, parte })
    if (bloque.publicar) {
      for (const t of bloque.publicar.llega) fuera.push({ texto: `Llega a la web: ${plano(t)}`, parte })
      for (const t of bloque.publicar.noLlega) fuera.push({ texto: `No llega a la web: ${plano(t)}`, parte })
    }
  }
  de(a)
  for (const p of a.partes ?? []) {
    fuera.push({ texto: plano(p.titulo), parte: p.id })
    de(p, p.id)
  }
  return fuera
}

/** Busca en todo el manual (sin tildes ni mayúsculas). */
export const buscarEnManual = (consulta) => buscarEn(LISTA, consulta, trozosDe)

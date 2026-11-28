// Formularios del panel generados desde el catálogo (src/shared/schemas/) y
// los modelos (src/shared/modelos.js). JavaScript puro, sin React, para poder
// probarlo sin navegador (tests/panel-formularios.test.js).
//
// describir(campos, valor, opciones) convierte una lista de campos y su valor
// en un árbol de «nodos» que el componente Formulario.jsx dibuja:
//   - campo: un control (línea de texto, párrafo, selección, casilla…)
//   - grupo: un conjunto de campos fijos (SEO, ficha…)
//   - lista: elementos repetibles, cada uno con sus campos
//
// Las rutas de los nodos («content.tarjetas[0].titulo») usan el mismo formato
// que los errores de la API (src/shared/validate.js), así cada error 400 se
// enseña junto a su campo.
import { IDIOMAS } from '../shared/paths.js'
import { valoresIniciales } from '../shared/schemas/index.js'
import { TIPOS_ENLACE } from '../shared/validate.js'

/** Control que dibuja cada tipo de campo (§5.1). */
export const CONTROLES = {
  texto: 'linea',
  parrafo: 'area',
  rico: 'html',
  rico_largo: 'html_largo',
  imagen: 'imagen',
  enlace: 'enlace',
  seleccion: 'seleccion',
  interruptor: 'casilla',
  numero: 'numero',
  pagina: 'pagina',
  paginas: 'paginas',
  medio: 'medio',
  cadena: 'cadena',
  correo: 'correo',
  url: 'url',
  ancla: 'ancla',
  slugs: 'direcciones',
  nif: 'nif',
}

/** Campos que se guardan por idioma: { es, en, ca }. */
export const TRADUCIBLES = ['texto', 'parrafo', 'rico', 'rico_largo']

/** Etiquetas de los tipos de enlace. */
export const TIPOS_ENLACE_ETIQUETAS = {
  pagina: 'Página de la web',
  url: 'Dirección web',
  correo: 'Correo',
  telefono: 'Teléfono',
  ancla: 'Ancla en esta página',
}
/** Qué campos lleva cada tipo de enlace (igual que src/shared/validate.js). */
export const CAMPOS_ENLACE = { pagina: ['page_id', 'ancla'], url: ['url'], correo: ['url'], telefono: ['url'], ancla: ['ancla'] }

export const NOMBRES_IDIOMA = { es: 'Español', en: 'Inglés', ca: 'Catalán' }

// ── Rutas ───────────────────────────────────────────────────────────
/** ['content', 'tarjetas', 0, 'titulo'] → «content.tarjetas[0].titulo» (formato de la API). */
export function rutaATexto(partes) {
  let r = ''
  for (const p of partes) {
    if (typeof p === 'number') r += `[${p}]`
    else r = r ? `${r}.${p}` : p
  }
  return r
}

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/** Valor en una ruta (o undefined). */
export function leerEn(valor, partes) {
  let v = valor
  for (const p of partes) {
    if (v === null || v === undefined) return undefined
    v = v[p]
  }
  return v
}

/**
 * Copia de `valor` con `nuevo` en la ruta indicada (sin tocar el original).
 * Con `nuevo === undefined` se quita esa clave.
 */
export function fijar(valor, partes, nuevo) {
  if (!partes.length) return nuevo
  const [p, ...resto] = partes
  if (typeof p === 'number') {
    const lista = Array.isArray(valor) ? [...valor] : []
    lista[p] = fijar(lista[p], resto, nuevo)
    return lista
  }
  const obj = esObjeto(valor) ? { ...valor } : {}
  const v = fijar(obj[p], resto, nuevo)
  if (v === undefined) delete obj[p]
  else obj[p] = v
  return obj
}

/**
 * El campo del catálogo que hay en una ruta del contenido
 * (['imagenes', 0, 'imagen'] → el campo «imagen» de cada elemento de la galería).
 */
export function campoEn(campos, partes) {
  let actuales = campos
  let campo = null
  for (const p of partes) {
    if (typeof p === 'number') {
      if (campo?.tipo !== 'lista') return null
      actuales = campo.campos
      continue
    }
    campo = actuales?.[p]
    if (!campo) return null
    if (campo.tipo === 'grupo') actuales = campo.campos
  }
  return campo
}

/** «Imagen 1 de 3» si el campo está dentro de una lista; si no, su etiqueta. */
export function nombreEnLista(etiqueta, valor, partes) {
  let k = -1
  partes.forEach((p, i) => { if (typeof p === 'number') k = i })
  if (k < 0) return etiqueta
  const lista = leerEn(valor, partes.slice(0, k))
  return `${etiqueta} ${partes[k] + 1} de ${Array.isArray(lista) ? lista.length : partes[k] + 1}`
}

// ── Valores de cada control ─────────────────────────────────────────
/**
 * Cambia el texto de un idioma en un campo traducible. Un texto vacío quita
 * el idioma (la API lo guarda igual: «pendiente de traducir»).
 */
export function fijarTraduccion(valor, partes, idioma, texto) {
  const actual = leerEn(valor, partes)
  const nuevo = esObjeto(actual) ? { ...actual } : {}
  if (texto === '' || texto === null || texto === undefined) delete nuevo[idioma]
  else nuevo[idioma] = texto
  return fijar(valor, partes, Object.keys(nuevo).length ? nuevo : undefined)
}

/**
 * Cambia el tipo de un enlace conservando la etiqueta y quitando los campos
 * que no usa el tipo nuevo. Con tipo '' se quita el enlace.
 */
export function cambiarTipoEnlace(enlace, tipo) {
  if (!tipo) return undefined
  if (!TIPOS_ENLACE.includes(tipo)) throw new Error(`Tipo de enlace desconocido: ${tipo}`)
  const r = { tipo }
  if (esObjeto(enlace)) {
    if (enlace.etiqueta) r.etiqueta = enlace.etiqueta
    for (const k of CAMPOS_ENLACE[tipo]) if (enlace[k] !== undefined && CAMPOS_ENLACE[enlace.tipo]?.includes(k)) r[k] = enlace[k]
  }
  return r
}

/** Id corto para un elemento nuevo de una lista (minúsculas y números, como la API). */
export function nuevoIdElemento() {
  const b = crypto.getRandomValues(new Uint8Array(6))
  return [...b].map((x) => (x % 36).toString(36)).join('')
}

/** Añade un elemento al final de una lista (con los valores iniciales del catálogo). */
export function anadirElemento(valor, partes, campoLista, crearId = nuevoIdElemento) {
  const lista = Array.isArray(leerEn(valor, partes)) ? leerEn(valor, partes) : []
  if (lista.length >= campoLista.max) return valor
  const ids = new Set(lista.map((e) => e?.id))
  let id = crearId()
  while (ids.has(id)) id = crearId()
  return fijar(valor, partes, [...lista, { id, ...valoresIniciales(campoLista.campos, crearId) }])
}

/** Quita el elemento `indice` de una lista. */
export function quitarElemento(valor, partes, indice) {
  const lista = Array.isArray(leerEn(valor, partes)) ? leerEn(valor, partes) : []
  return fijar(valor, partes, lista.filter((_, i) => i !== indice))
}

/** Mueve el elemento `indice` una posición arriba (-1) o abajo (+1). */
export function moverElemento(valor, partes, indice, delta) {
  const lista = Array.isArray(leerEn(valor, partes)) ? [...leerEn(valor, partes)] : []
  const destino = indice + delta
  if (destino < 0 || destino >= lista.length) return valor
  ;[lista[indice], lista[destino]] = [lista[destino], lista[indice]]
  return fijar(valor, partes, lista)
}

/** Mueve un id una posición en una lista de ids (para ordenar páginas y secciones). */
export function moverId(ids, id, delta) {
  const i = ids.indexOf(id)
  const j = i + delta
  if (i < 0 || j < 0 || j >= ids.length) return ids
  const r = [...ids]
  ;[r[i], r[j]] = [r[j], r[i]]
  return r
}

// ── Textos para listas y resúmenes ──────────────────────────────────
/** Quita las etiquetas HTML y deja el texto (para resúmenes). */
export function textoPlano(html) {
  return String(html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

/** Texto de un campo traducible en un idioma, con el español de respaldo (D7). */
export function enIdioma(valor, idioma = 'es') {
  if (!esObjeto(valor)) return ''
  return valor[idioma] ?? valor.es ?? ''
}

const recortar = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t)

/** Primer texto de un contenido según el orden de sus campos (para la lista de secciones, §3.4). */
export function primerTexto(campos, contenido, idioma = 'es', max = 80) {
  if (!esObjeto(contenido)) return ''
  for (const [clave, campo] of Object.entries(campos ?? {})) {
    const v = contenido[clave]
    if (v === undefined || v === null) continue
    if (TRADUCIBLES.includes(campo.tipo)) {
      const t = textoPlano(enIdioma(v, idioma))
      if (t) return recortar(t, max)
    } else if (campo.tipo === 'lista' && Array.isArray(v)) {
      for (const e of v) {
        const t = primerTexto(campo.campos, e, idioma, max)
        if (t) return t
      }
    } else if (campo.tipo === 'enlace' && esObjeto(v.etiqueta)) {
      const t = textoPlano(enIdioma(v.etiqueta, idioma))
      if (t) return recortar(t, max)
    }
  }
  return ''
}

// ── Árbol de nodos ──────────────────────────────────────────────────
/** ¿Es un grupo con un subgrupo por idioma (como el SEO: { es: {…}, en: {…}, ca: {…} })? */
const clavesDeIdioma = (campos) => Object.keys(campos).filter((k) => IDIOMAS.includes(k))

function nodoCampo(campo, clave, partes, valor, o) {
  const control = CONTROLES[campo.tipo]
  if (!control) throw new Error(`Tipo de campo sin control en el panel: ${campo.tipo} (${rutaATexto(partes)})`)
  const traducible = TRADUCIBLES.includes(campo.tipo)
  const ruta = rutaATexto(partes)
  const nodo = {
    clase: 'campo',
    clave,
    ruta,
    partes,
    control,
    tipo: campo.tipo,
    etiqueta: campo.etiqueta ?? clave,
    ayuda: campo.ayuda ?? null,
    obligatorio: campo.obligatorio === true,
    valor,
    defecto: campo.defecto,
    traducible,
  }
  if (campo.max !== undefined) nodo.max = campo.max
  if (campo.min !== undefined) nodo.min = campo.min
  if (campo.opciones) nodo.opciones = campo.opciones.map(([v, etiqueta]) => ({ valor: v, etiqueta }))
  if (traducible) {
    nodo.idioma = o.idioma
    nodo.rutaIdioma = `${ruta}.${o.idioma}`
    nodo.texto = esObjeto(valor) ? (valor[o.idioma] ?? '') : ''
    // Al traducir se enseña el español como referencia (D7).
    nodo.referencia = o.idioma !== 'es' && esObjeto(valor) ? (valor.es ?? '') : null
  }
  if (campo.tipo === 'slugs') {
    nodo.idioma = o.idioma
    nodo.rutaIdioma = `${ruta}.${o.idioma}`
    nodo.texto = esObjeto(valor) ? (valor[o.idioma] ?? '') : ''
    nodo.referencia = o.idioma !== 'es' && esObjeto(valor) ? (valor.es ?? '') : null
  }
  // Las imágenes llevan su campo entero (encuadre, decorativa…) para «Cambiar imagen».
  if (campo.tipo === 'imagen' || campo.tipo === 'medio') nodo.campo = campo
  // Los textos con formato, para saber si llevan el botón «Marcador» (Legal).
  if (campo.tipo === 'rico' || campo.tipo === 'rico_largo') nodo.marcadores = campo.marcadores === true
  if (campo.tipo === 'enlace') {
    nodo.tiposEnlace = TIPOS_ENLACE.map((t) => ({ valor: t, etiqueta: TIPOS_ENLACE_ETIQUETAS[t] }))
    nodo.idioma = o.idioma
  }
  if (campo.tipo === 'seleccion' || campo.tipo === 'interruptor' || campo.tipo === 'numero') {
    // Lo que se ve: el valor guardado o, si no hay, el de por defecto.
    nodo.efectivo = valor ?? campo.defecto
  }
  return nodo
}

function describirCampos(campos, valor, partesBase, o) {
  const objeto = esObjeto(valor) ? valor : {}
  const nodos = []
  for (const [clave, campo] of Object.entries(campos)) {
    if (o.omitir?.includes(rutaATexto([...partesBase, clave]))) continue
    const partes = [...partesBase, clave]
    const v = objeto[clave]
    if (campo.tipo === 'grupo') {
      const deIdioma = clavesDeIdioma(campo.campos)
      // Grupos por idioma (SEO): solo se enseña el del idioma de edición.
      const subcampos = deIdioma.length
        ? Object.fromEntries(Object.entries(campo.campos).filter(([k]) => !IDIOMAS.includes(k) || k === o.idioma))
        : campo.campos
      const hijos = describirCampos(subcampos, v, partes, o)
      if (deIdioma.length) {
        for (const h of hijos) if (IDIOMAS.includes(h.clave)) h.etiqueta = `${h.etiqueta === h.clave ? 'Textos' : h.etiqueta} · ${h.clave.toUpperCase()}`
      }
      nodos.push({ clase: 'grupo', clave, ruta: rutaATexto(partes), partes, etiqueta: campo.etiqueta ?? clave, porIdioma: deIdioma.length > 0, hijos })
    } else if (campo.tipo === 'lista') {
      const lista = Array.isArray(v) ? v : []
      nodos.push({
        clase: 'lista',
        clave,
        ruta: rutaATexto(partes),
        partes,
        etiqueta: campo.etiqueta ?? clave,
        min: campo.min ?? 0,
        max: campo.max ?? 12,
        campo,
        puedeAnadir: lista.length < (campo.max ?? 12),
        puedeQuitar: lista.length > (campo.min ?? 0),
        elementos: lista.map((e, i) => ({
          id: e?.id ?? `sin-id-${i}`,
          indice: i,
          ruta: rutaATexto([...partes, i]),
          partes: [...partes, i],
          resumen: primerTexto(campo.campos, e, o.idioma, 60),
          hijos: describirCampos(campo.campos, e, [...partes, i], o),
        })),
      })
    } else {
      nodos.push(nodoCampo(campo, clave, partes, v, o))
    }
  }
  return nodos
}

/**
 * Árbol de nodos de un formulario.
 * @param {Record<string, object>} campos  p. ej. esquemaDe('texto').contenido
 * @param {object} valor                   el contenido actual
 * @param {object} [o]
 * @param {string} [o.prefijo]   inicio de las rutas, igual que en la API: 'content', 'design', 'value' o ''
 * @param {string} [o.idioma]    idioma de edición: 'es', 'en' o 'ca'
 * @param {string[]} [o.omitir]  rutas que no se enseñan (p. ej. 'slug' en la página de inicio)
 */
export function describir(campos, valor, { prefijo = '', idioma = 'es', omitir = [] } = {}) {
  if (!IDIOMAS.includes(idioma)) throw new Error(`Idioma desconocido: ${idioma}`)
  return describirCampos(campos ?? {}, valor, prefijo ? [prefijo] : [], { idioma, omitir })
}

/** Todas las rutas de los nodos de un árbol (también las de cada idioma). */
export function rutasDe(nodos) {
  const r = []
  for (const n of nodos) {
    r.push(n.ruta)
    if (n.rutaIdioma) r.push(n.rutaIdioma)
    if (n.hijos) r.push(...rutasDe(n.hijos))
    if (n.elementos) for (const e of n.elementos) { r.push(e.ruta); r.push(...rutasDe(e.hijos)) }
  }
  return r
}

/**
 * Errores de un nodo «campo»: los de su ruta exacta y los de sus partes
 * (content.boton.url, content.imagen.media, content.titulo.en…).
 */
export function erroresDeCampo(porCampo, nodo) {
  return Object.entries(porCampo ?? {})
    .filter(([campo]) => campo === nodo.ruta || campo.startsWith(`${nodo.ruta}.`))
    .map(([campo, mensaje]) => ({ campo, mensaje }))
}

/**
 * Errores que no tienen un campo donde enseñarse en este formulario (se
 * enseñan arriba, en la lista de errores).
 */
export function erroresSinSitio(porCampo, nodos) {
  const campos = []
  const contenedores = []
  const recorrer = (lista) => {
    for (const n of lista) {
      if (n.clase === 'campo') campos.push(n.ruta)
      else contenedores.push(n.ruta)
      if (n.hijos) recorrer(n.hijos)
      if (n.elementos) for (const e of n.elementos) { contenedores.push(e.ruta); recorrer(e.hijos) }
    }
  }
  recorrer(nodos)
  return Object.entries(porCampo ?? {})
    .filter(([campo]) => !campos.some((r) => campo === r || campo.startsWith(`${r}.`)) && !contenedores.includes(campo))
    .map(([campo, mensaje]) => ({ campo, mensaje }))
}

/**
 * Solo las claves de primer nivel que han cambiado (la API de páginas, legal y
 * cookies guarda solo lo que se envía). Lo que se ha vaciado se envía vacío:
 * {} si era un grupo o un texto por idioma, null si era un valor simple.
 */
export function cambiosDe(original, actual, claves = [...new Set([...Object.keys(original ?? {}), ...Object.keys(actual ?? {})])]) {
  const r = {}
  for (const k of claves) {
    if (JSON.stringify(original?.[k]) === JSON.stringify(actual?.[k])) continue
    if (actual?.[k] !== undefined) r[k] = actual[k]
    else r[k] = esObjeto(original?.[k]) ? {} : null
  }
  return r
}

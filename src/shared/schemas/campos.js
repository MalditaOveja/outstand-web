// Tipos de campo del catálogo (especificación §5.1) y opciones de diseño
// comunes (§5.2). JavaScript puro: lo usan el panel (para dibujar los
// formularios), la API (para validar, con shared/validate.js) y el build.
//
// Cada campo es un objeto con su `tipo`, una `etiqueta` para el panel y sus
// límites. Los textos se guardan por idioma: { es: '…', en: '…', ca: '…' }.

// ── Campos traducibles ──────────────────────────────────────────────
/** Una línea de texto por idioma. */
export const texto = (o = {}) => ({ tipo: 'texto', max: 200, ...o })
/** Varias líneas por idioma (respeta los saltos de línea). */
export const parrafo = (o = {}) => ({ tipo: 'parrafo', max: 1000, ...o })
/** HTML saneado por idioma: negrita, cursiva y enlace (p strong em a br). */
export const rico = (o = {}) => ({ tipo: 'rico', max: 5000, ...o })
/** HTML saneado por idioma con el editor completo del anexo C.3. */
export const ricoLargo = (o = {}) => ({ tipo: 'rico_largo', max: 100000, ...o })

// ── Campos compuestos ───────────────────────────────────────────────
/**
 * Imagen de la biblioteca con su encuadre: { media, x, y, zoom, decorativa }.
 * Opciones para el panel: `encuadre: false` (se ve entera, como los logos: sin
 * punto focal ni zoom), `decorativa: 'siempre'` (la web la pinta siempre con
 * alt="", como las píldoras) y `alt` (de dónde sale el texto alternativo si no
 * es de la biblioteca).
 */
export const imagen = (o = {}) => ({ tipo: 'imagen', ...o })
/** Enlace: { tipo: pagina·url·correo·telefono·ancla, page_id, url, ancla, etiqueta }. */
export const enlace = (o = {}) => ({ tipo: 'enlace', ...o })
/** Lista de elementos, cada uno con un id estable. */
export const lista = (campos, o = {}) => ({ tipo: 'lista', campos, min: 0, max: 12, ...o })
/** Grupo de campos fijos (un objeto con claves conocidas). */
export const grupo = (campos, o = {}) => ({ tipo: 'grupo', campos, ...o })

// ── Valores simples ─────────────────────────────────────────────────
/** Una opción de una lista cerrada. `opciones` es una lista de [valor, etiqueta]. */
export const seleccion = (opciones, defecto, o = {}) => ({ tipo: 'seleccion', opciones, defecto, ...o })
/** Sí o no. */
export const interruptor = (defecto = false, o = {}) => ({ tipo: 'interruptor', defecto, ...o })
/** Número entero. */
export const numero = (o = {}) => ({ tipo: 'numero', min: 0, max: 1000, ...o })
/** Id de una página de la web. */
export const pagina = (o = {}) => ({ tipo: 'pagina', ...o })
/** Lista de ids de páginas. */
export const paginas = (o = {}) => ({ tipo: 'paginas', max: 24, ...o })
/** Id de una imagen de la biblioteca (sin encuadre: logos, favicon…). */
export const medio = (o = {}) => ({ tipo: 'medio', ...o })
/** Texto sin idioma (un nombre propio, un dominio…). */
export const cadena = (o = {}) => ({ tipo: 'cadena', max: 200, ...o })
/** Correo electrónico (sin idioma). */
export const correo = (o = {}) => ({ tipo: 'correo', ...o })
/** Dirección web externa https:// (sin idioma). */
export const url = (o = {}) => ({ tipo: 'url', ...o })
/** Ancla para enlazar a una sección: minúsculas, números y guiones. */
export const ancla = (o = {}) => ({ tipo: 'ancla', ...o })

/** Lista de opciones con etiqueta igual al valor capitalizado. */
export const ops = (...valores) => valores.map((v) => (Array.isArray(v) ? v : [v, String(v).charAt(0).toUpperCase() + String(v).slice(1)]))

// ── Opciones de diseño comunes (§5.2) ───────────────────────────────
/** Los fondos que ofrece el panel (§4.1). Son claves de brand_tokens. */
export const FONDOS = [
  ['fondo', 'Fondo'], ['blanco', 'Blanco'], ['lima', 'Lima'],
  ['naranja', 'Naranja'], ['oscuro', 'Oscuro'], ['gris_oscuro', 'Gris oscuro'],
]

/**
 * Opciones de diseño que tienen todas las secciones. `defectos` cambia los
 * valores por defecto de un tipo (p. ej. la CTA nace Lima y en caja).
 */
export function disenoComun(defectos = {}) {
  const d = (clave, valor) => (clave in defectos ? defectos[clave] : valor)
  return {
    fondo: seleccion(FONDOS, d('fondo', 'fondo'), { etiqueta: 'Fondo' }),
    extension: seleccion([['sangre', 'A sangre (todo el ancho)'], ['caja', 'En caja (con margen)']], d('extension', 'sangre'), { etiqueta: 'Extensión del fondo' }),
    espaciado: seleccion(ops('compacto', 'normal', 'amplio'), d('espaciado', 'normal'), { etiqueta: 'Espaciado' }),
    sin_espacio_arriba: interruptor(d('sin_espacio_arriba', false), { etiqueta: 'Sin espacio arriba' }),
    sin_espacio_abajo: interruptor(d('sin_espacio_abajo', false), { etiqueta: 'Sin espacio abajo' }),
    alineacion: seleccion(ops('centrada', 'izquierda'), d('alineacion', 'centrada'), { etiqueta: 'Alineación' }),
    anchura_titulo: seleccion([['normal', 'Normal'], ['ancha', 'Ancha (TikTok Sans al 150 %)']], d('anchura_titulo', 'normal'), { etiqueta: 'Anchura del título' }),
    mayusculas: interruptor(d('mayusculas', false), { etiqueta: 'Título en mayúsculas' }),
    ancla: ancla({ etiqueta: 'Ancla (para enlazar a #ancla)' }),
  }
}

/** Los campos de un elemento de enlace en listas (menú, pie, lista de enlaces). */
export const elementoEnlace = () => ({ enlace: enlace({ etiqueta: 'Enlace', obligatorio: true }) })

/** Dirección (slug) por idioma: { es: 'stands', ca: 'estands' }. */
export const slugs = (o = {}) => ({ tipo: 'slugs', ...o })
/** NIF o NIE español, con comprobación de la letra. */
export const nif = (o = {}) => ({ tipo: 'nif', ...o })

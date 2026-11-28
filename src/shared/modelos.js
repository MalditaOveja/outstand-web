// Campos de lo que NO son secciones: ajustes de página, ajustes generales de la
// web, colores, idiomas, legal, cookies y servicios externos (especificación
// §3.4, §3.11–§3.17 y §7.2). Mismo formato que el catálogo de secciones
// (shared/schemas/campos.js), así que se validan con shared/validate.js y el
// panel puede dibujar sus formularios.
import {
  texto, parrafo, rico, ricoLargo, imagen, lista, grupo, seleccion, interruptor, numero, paginas,
  medio, cadena, correo, url, slugs, nif, ops,
} from './schemas/campos.js'
import { REDES } from './schemas/pie.js'

// ── Páginas (§3.4, «Ajustes de la página», y §6.2) ──────────────────
const seoIdioma = () => grupo({
  title: cadena({ etiqueta: 'Título SEO', max: 120, ayuda: 'Recomendado: hasta 60 caracteres.' }),
  description: cadena({ etiqueta: 'Descripción SEO', max: 320, ayuda: 'Recomendado: entre 120 y 155 caracteres.' }),
})

export const CAMPOS_SEO = {
  es: seoIdioma(),
  en: seoIdioma(),
  ca: seoIdioma(),
  imagen: imagen({ etiqueta: 'Imagen para compartir' }),
  noindex: interruptor(false, { etiqueta: 'No indexar' }),
}

/** Ficha de la página según su tipo (pages.meta, §6.2). */
export const CAMPOS_META = {
  inicio: {},
  pagina: {},
  servicio: {
    resumen: parrafo({ etiqueta: 'Resumen (para listas y tarjetas)', max: 300 }),
    imagen: imagen({ etiqueta: 'Imagen para listas y tarjetas' }),
  },
  subservicio: {
    resumen: parrafo({ etiqueta: 'Resumen (para listas y tarjetas)', max: 300 }),
    imagen: imagen({ etiqueta: 'Imagen para listas y tarjetas' }),
  },
  trabajo: {
    cliente: cadena({ etiqueta: 'Cliente', max: 120 }),
    anio: numero({ etiqueta: 'Año', min: 1900, max: 2100 }),
    servicios: paginas({ etiqueta: 'Servicios', max: 10 }),
    resumen: parrafo({ etiqueta: 'Resumen', max: 300 }),
    portada: imagen({ etiqueta: 'Portada' }),
    destacado: interruptor(false, { etiqueta: 'Destacado' }),
  },
}

export const TIPOS_PAGINA = ['inicio', 'servicio', 'subservicio', 'pagina', 'trabajo']

/** Campos de una página que se pueden cambiar desde el panel (la plantilla no). */
export function camposPagina(kind) {
  return {
    internal_name: cadena({ etiqueta: 'Nombre interno', min: 1, max: 120 }),
    title: texto({ etiqueta: 'Título visible', max: 120 }),
    slug: slugs({ etiqueta: 'Dirección' }),
    header_style: seleccion(ops('clara', 'oscura'), 'clara', { etiqueta: 'Cabecera' }),
    visible: interruptor(false, { etiqueta: 'Visible' }),
    show_in_lists: interruptor(true, { etiqueta: 'Aparecer en listas' }),
    seo: grupo(CAMPOS_SEO, { etiqueta: 'SEO' }),
    meta: grupo(CAMPOS_META[kind] ?? {}, { etiqueta: 'Ficha' }),
  }
}

// ── Ajustes generales (site_settings, §7.2 y §3.17) ─────────────────
const t = (etiqueta, max = 200) => texto({ etiqueta, max })

/** Textos fijos de la web («Enviar», «Leer más», 404…). */
export const TEXTOS_INTERFAZ = {
  enviar: t('Botón «Enviar»', 60),
  enviando: t('«Enviando…»', 60),
  leer_mas: t('«Leer más»', 60),
  ver_todos: t('«Ver todos»', 60),
  menu: t('Botón «Menú» (móvil)', 40),
  cerrar: t('«Cerrar»', 40),
  error_formulario: t('Error del formulario'),
  campo_obligatorio: t('Campo obligatorio'),
  no_encontrada_titulo: t('Página 404: título'),
  no_encontrada_texto: t('Página 404: texto', 400),
  volver_inicio: t('«Volver al inicio»', 60),
  configurar_cookies: t('«Configurar cookies»', 60),
  aceptar_todo: t('Banner: «Aceptar todo»', 60),
  rechazar_todo: t('Banner: «Rechazar todo»', 60),
  configurar: t('Banner: «Configurar»', 60),
}

/** Campos de cada clave de site_settings. Nada de esto es secreto. */
export const AJUSTES = {
  general: {
    nombre: cadena({ etiqueta: 'Nombre de la web', min: 1, max: 80 }),
    dominio: cadena({ etiqueta: 'Dominio', max: 120, patron: /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/, mensaje: 'Escribe solo el dominio, como outstandesign.com.' }),
    telefono: cadena({ etiqueta: 'Teléfono visible', max: 30, patron: /^\+?[0-9 ().-]{6,30}$/, mensaje: 'El teléfono no es válido.' }),
    redes: lista({
      red: seleccion(REDES, 'instagram', { etiqueta: 'Red' }),
      url: url({ etiqueta: 'Dirección' }),
    }, { etiqueta: 'Redes sociales', max: 12 }),
  },
  contacto: {
    correo: correo({ etiqueta: 'Correo visible' }),
  },
  marca: {
    logo_claro: medio({ etiqueta: 'Logo claro (para fondos oscuros)' }),
    logo_oscuro: medio({ etiqueta: 'Logo oscuro (para fondos claros)' }),
    logo_pie: medio({ etiqueta: 'Logo del pie' }),
    favicon: medio({ etiqueta: 'Favicon' }),
  },
  seo: {
    plantilla_titulo: cadena({ etiqueta: 'Plantilla del título', max: 80, patron: /%s/, mensaje: 'Debe contener %s (el título de cada página).' }),
    imagen: imagen({ etiqueta: 'Imagen para compartir por defecto' }),
  },
  modulos: {
    blog: interruptor(true, { etiqueta: 'Blog' }),
    trabajos: interruptor(true, { etiqueta: 'Trabajos' }),
    newsletter: interruptor(false, { etiqueta: 'Newsletter' }),
  },
  formulario: {
    primera_capa: rico({ etiqueta: 'Primera capa informativa', max: 3000 }),
    casilla: rico({ etiqueta: 'Texto de la casilla de consentimiento', max: 500 }),
    exito: parrafo({ etiqueta: 'Mensaje de éxito', max: 500 }),
    mostrar_telefono: interruptor(true, { etiqueta: 'Mostrar el teléfono' }),
    mostrar_servicio: interruptor(true, { etiqueta: 'Mostrar «¿Qué necesitas?»' }),
  },
  consentimiento: {
    meses_validez: numero({ etiqueta: 'Meses de validez de la elección', min: 1, max: 24 }),
    banner: rico({ etiqueta: 'Texto del banner', max: 2000 }),
    configuracion: rico({ etiqueta: 'Texto de la configuración', max: 3000 }),
  },
  newsletter: {
    texto: parrafo({ etiqueta: 'Texto del formulario', max: 1000 }),
    casilla: rico({ etiqueta: 'Texto de la casilla de consentimiento', max: 500 }),
    correo_confirmacion: parrafo({ etiqueta: 'Correo de confirmación', max: 3000 }),
  },
  legal: {
    correo_privacidad: correo({ etiqueta: 'Correo de privacidad' }),
    conservacion_meses: numero({ etiqueta: 'Meses que se conservan los mensajes', min: 1, max: 120 }),
  },
  interfaz: TEXTOS_INTERFAZ,
}

export const CLAVES_AJUSTES = Object.keys(AJUSTES)

// ── Legal (§3.12) ───────────────────────────────────────────────────
export const CAMPOS_TITULAR = {
  full_name: cadena({ etiqueta: 'Nombre completo', min: 1, max: 160 }),
  nif: nif({ etiqueta: 'NIF o NIE' }),
  address: cadena({ etiqueta: 'Domicilio', min: 1, max: 300 }),
  sort_order: numero({ etiqueta: 'Orden', min: 0, max: 1000 }),
}

export const CLAVES_LEGALES = ['aviso_legal', 'privacidad', 'cookies', 'accesibilidad']

export const CAMPOS_PAGINA_LEGAL = {
  title: texto({ etiqueta: 'Título', max: 160 }),
  slug: slugs({ etiqueta: 'Dirección (/legal/…)' }),
  body_html: ricoLargo({ etiqueta: 'Texto', marcadores: true, ayuda: 'Con el botón «Marcador» se insertan los titulares, el correo de privacidad, la tabla de cookies y la fecha de actualización: la web pone su valor al publicar.' }),
  seo: grupo(CAMPOS_SEO, { etiqueta: 'SEO' }),
}

// ── Cookies y servicios externos (§3.13) ────────────────────────────
export const CAMPOS_COOKIE = {
  name: cadena({ etiqueta: 'Nombre', min: 1, max: 120 }),
  provider: cadena({ etiqueta: 'Proveedor', min: 1, max: 120 }),
  party: seleccion([['propia', 'Propia'], ['tercero', 'De terceros']], 'propia', { etiqueta: 'Propia o de terceros' }),
  category: seleccion([['tecnica', 'Técnica'], ['preferencias', 'Preferencias'], ['analitica', 'Analítica'], ['publicidad', 'Publicidad']], 'tecnica', { etiqueta: 'Categoría' }),
  purpose: parrafo({ etiqueta: 'Finalidad', max: 1000 }),
  duration: texto({ etiqueta: 'Duración', max: 120 }),
  script_id: cadena({ etiqueta: 'Servicio externo asociado', max: 64, patron: /^[a-z0-9_]{1,64}$/ }),
  sort_order: numero({ etiqueta: 'Orden', min: 0, max: 1000 }),
}

/** Formato del identificador de cada servicio externo (D8: nunca código, solo el id). */
export const PROVEEDORES = {
  gtm: { nombre: 'Google Tag Manager', patron: /^GTM-[A-Z0-9]{4,12}$/, ejemplo: 'GTM-ABC1234' },
  ga4: { nombre: 'Google Analytics 4', patron: /^G-[A-Z0-9]{4,14}$/, ejemplo: 'G-ABC123XYZ9' },
  meta_pixel: { nombre: 'Píxel de Meta', patron: /^[0-9]{10,20}$/, ejemplo: '123456789012345' },
}

export const CAMPOS_SERVICIO_EXTERNO = {
  provider: seleccion(Object.entries(PROVEEDORES).map(([k, v]) => [k, v.nombre]), 'ga4', { etiqueta: 'Servicio' }),
  label: cadena({ etiqueta: 'Nombre', min: 1, max: 80 }),
  category: seleccion([['analitica', 'Analítica'], ['publicidad', 'Publicidad']], 'analitica', { etiqueta: 'Categoría' }),
  config: grupo({ id: cadena({ etiqueta: 'Identificador', max: 20 }) }, { etiqueta: 'Configuración' }),
  enabled: interruptor(false, { etiqueta: 'Activo' }),
  sort_order: numero({ etiqueta: 'Orden', min: 0, max: 1000 }),
}

// ── Colores e idiomas ───────────────────────────────────────────────
export const RE_COLOR = /^#[0-9A-Fa-f]{6}$/

// El «sitio» (src/shared/sitio.js) construido directamente con los datos de
// seed/, sin base de datos. Lo usan las pruebas de los componentes (proyecto
// «navegador»); tests/api-vista-previa.test.js comprueba que coincide con lo
// que devuelve la API con los mismos datos cargados en D1.
import { calcularRutas } from '../../src/shared/paths.js'
import { construirSitio } from '../../src/shared/sitio.js'
import { TOKENS_POR_DEFECTO } from '../../src/shared/theme.js'
import { medios } from '../../seed/datos/ayuda.js'
import { PAGINAS } from '../../seed/datos/paginas.js'
import { BLOQUES, BLOQUES_SISTEMA } from '../../seed/datos/bloques.js'
import { AJUSTES } from '../../seed/datos/ajustes.js'
import { LEGAL } from '../../seed/datos/legal.js'

/** Ids que la migración da a los bloques del sistema son aleatorios: aquí, fijos. */
export const ID_BLOQUE_SISTEMA = { menu: 'blq_sis_menu', pie: 'blq_sis_pie' }

// Lo que crea la migración (migrations/0001_esquema.sql).
const IDIOMAS = [
  { code: 'es', name: 'Español', html_lang: 'es-ES', enabled: true, is_default: true, sort_order: 1 },
  { code: 'en', name: 'English', html_lang: 'en', enabled: false, is_default: false, sort_order: 2 },
  { code: 'ca', name: 'Català', html_lang: 'ca-ES', enabled: false, is_default: false, sort_order: 3 },
]
const PAGINAS_LEGALES = [
  { key: 'aviso_legal', title: { es: 'Aviso legal' }, slug: { es: 'aviso-legal' } },
  { key: 'privacidad', title: { es: 'Política de privacidad' }, slug: { es: 'privacidad' } },
  { key: 'cookies', title: { es: 'Política de cookies' }, slug: { es: 'cookies' } },
  { key: 'accesibilidad', title: { es: 'Declaración de accesibilidad' }, slug: { es: 'accesibilidad' } },
]

/** Las filas del borrador tal como quedan en D1 después de `npm run db:reset`. */
export function filasSeed() {
  const rutas = calcularRutas(PAGINAS)
  const paginas = PAGINAS.map((pg) => ({
    id: pg.id, kind: pg.kind, system_key: pg.system_key ?? null, parent_id: pg.parent_id ?? null, internal_name: pg.internal_name,
    title: pg.title ?? {}, slug: pg.slug ?? {}, path: rutas.get(pg.id), seo: pg.seo ?? {}, meta: pg.meta ?? {},
    header_style: pg.header_style ?? 'clara', visible: (pg.visible ?? 1) === 1, show_in_lists: (pg.show_in_lists ?? 1) === 1, sort_order: pg.sort_order ?? 0,
  }))
  const secciones = PAGINAS.flatMap((pg) => pg.sections.map((sec, i) => ({
    id: `${pg.id}_s${String(i + 1).padStart(2, '0')}`,
    page_id: pg.id,
    type: sec.bloque ? 'bloque_global' : sec.type,
    global_block_id: sec.bloque ?? null,
    sort_order: (i + 1) * 10,
    hidden: false,
    design: sec.bloque ? {} : (sec.design ?? {}),
    content: sec.bloque ? {} : (sec.content ?? {}),
  })))
  const bloques = [
    ...BLOQUES.map((b) => ({ id: b.id, key: b.key, name: b.name, type: b.type, system: false, design: b.design ?? {}, content: b.content ?? {} })),
    ...Object.entries(BLOQUES_SISTEMA).map(([key, b]) => ({
      id: ID_BLOQUE_SISTEMA[key], key, name: key === 'menu' ? 'Menú principal' : 'Pie de página', type: key, system: true, design: b.design ?? {}, content: b.content ?? {},
    })),
  ]
  return {
    paginas,
    secciones,
    bloques,
    ajustes: structuredClone(AJUSTES),
    tokens: { ...TOKENS_POR_DEFECTO },
    idiomas: IDIOMAS.map((i) => ({ ...i })),
    medios: medios.map((m) => ({
      id: m.id, kind: 'image', width: m.width, height: m.height, variants: m.variants.map(({ w, key, bytes }) => ({ w, key, bytes })),
      alt: m.alt, title: m.title, dominant_color: m.dominant_color,
    })),
    legal: PAGINAS_LEGALES.map((l) => ({ ...l, body_html: LEGAL[l.key], seo: {}, content_updated_at: '2026-11-27' })),
    titulares: [],
    cookies: [],
    articulos: [],
  }
}

/** El sitio de los datos iniciales. `cambiar(filas)` permite tocar las filas antes de construirlo. */
export function sitioSeed(cambiar) {
  const filas = filasSeed()
  if (cambiar) cambiar(filas)
  return construirSitio(filas)
}

export { PAGINAS }

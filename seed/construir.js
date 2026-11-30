// Convierte los datos de seed/datos/ en sentencias SQL con parámetros.
// La usan `npm run db:datos` (seed/cargar.mjs) y las pruebas automáticas.
//
// Todo es INSERT OR IGNORE (o UPDATE solo si la fila está vacía), así que
// volver a cargar los datos NO pisa lo que se haya cambiado desde el panel.
import { calcularRutas } from '../src/shared/paths.js'
import { medios } from './datos/ayuda.js'
import { PAGINAS } from './datos/paginas.js'
import { BLOQUES, BLOQUES_SISTEMA } from './datos/bloques.js'
import { AJUSTES } from './datos/ajustes.js'
import { LEGAL } from './datos/legal.js'

const AUTOR = 'datos-iniciales'
const json = (v) => JSON.stringify(v ?? {})

/** Archivos de imagen que hay que subir a R2: { key, file, contentType }. */
export function archivosMedios() {
  return medios.flatMap((m) => m.variants.map((v) => ({ key: v.key, file: v.file, contentType: 'image/webp' })))
}

/**
 * @param {{ devAdmin?: { email: string, name?: string }, devAdmin2?: { email: string, name?: string } }} opciones
 * @returns {Array<{ sql: string, params: unknown[] }>}
 */
export function construirSentencias({ devAdmin, devAdmin2 } = {}) {
  const s = []
  const add = (sql, ...params) => s.push({ sql, params })

  // 1. Imágenes (los archivos se suben a R2 aparte)
  for (const m of medios) {
    const variants = m.variants.map(({ w, key, bytes }) => ({ w, key, bytes }))
    add(
      `INSERT OR IGNORE INTO media (id, kind, r2_prefix, width, height, variants, alt, title, dominant_color, bytes)
       VALUES (?, 'image', ?, ?, ?, ?, ?, ?, ?, ?)`,
      m.id, `media/${m.id}`, m.width, m.height, json(variants), json(m.alt), m.title, m.dominant_color,
      variants.reduce((t, v) => t + v.bytes, 0),
    )
  }

  // 2. Bloques globales
  for (const b of BLOQUES) {
    add(
      `INSERT OR IGNORE INTO global_blocks (id, key, name, type, design, content, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      b.id, b.key, b.name, b.type, json(b.design), json(b.content), AUTOR,
    )
  }
  for (const [key, b] of Object.entries(BLOQUES_SISTEMA)) {
    add(
      `UPDATE global_blocks SET design = ?, content = ?, updated_by = ? WHERE key = ? AND content = '{}'`,
      json(b.design), json(b.content), AUTOR, key,
    )
  }

  // 3. Páginas (madres antes que hijas) y sus secciones
  const rutas = calcularRutas(PAGINAS)
  for (const pg of PAGINAS) {
    add(
      `INSERT OR IGNORE INTO pages (id, kind, system_key, parent_id, internal_name, title, slug, path, seo, meta,
                                    header_style, visible, show_in_lists, sort_order, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      pg.id, pg.kind, pg.system_key ?? null, pg.parent_id ?? null, pg.internal_name, json(pg.title), json(pg.slug),
      json(rutas.get(pg.id)), json(pg.seo), json(pg.meta), pg.header_style ?? 'clara', pg.visible ?? 1,
      pg.show_in_lists ?? 1, pg.sort_order ?? 0, AUTOR,
    )
    pg.sections.forEach((sec, i) => {
      const id = `${pg.id}_s${String(i + 1).padStart(2, '0')}`
      if (sec.bloque) {
        add(
          `INSERT OR IGNORE INTO page_sections (id, page_id, type, global_block_id, sort_order, updated_by)
           VALUES (?, ?, 'bloque_global', ?, ?, ?)`,
          id, pg.id, sec.bloque, (i + 1) * 10, AUTOR,
        )
      } else {
        add(
          `INSERT OR IGNORE INTO page_sections (id, page_id, type, sort_order, design, content, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          id, pg.id, sec.type, (i + 1) * 10, json(sec.design), json(sec.content), AUTOR,
        )
      }
    })
  }

  // 4. Ajustes
  for (const [key, value] of Object.entries(AJUSTES)) {
    add(`INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)`, key, json(value))
  }

  // 5. Textos de relleno de las páginas legales (solo si siguen vacías)
  for (const [key, body] of Object.entries(LEGAL)) {
    add(`UPDATE legal_pages SET body_html = ? WHERE key = ? AND body_html = '{}'`, json(body), key)
  }

  // 6. Identidad de desarrollo (solo en local; la pasa seed/cargar.mjs desde .dev.vars)
  if (devAdmin?.email) {
    add(`INSERT OR IGNORE INTO admins (email, name) VALUES (?, ?)`, devAdmin.email.toLowerCase(), devAdmin.name ?? '')
  }
  // Segunda identidad de desarrollo, para probar el turno de edición con dos navegadores.
  if (devAdmin2?.email) {
    add(`INSERT OR IGNORE INTO admins (email, name) VALUES (?, ?)`, devAdmin2.email.toLowerCase(), devAdmin2.name ?? '')
  }

  return s
}

/** Resumen para mostrar en pantalla y comprobar en las pruebas. */
export function resumenDatos() {
  return {
    paginas: PAGINAS.length,
    secciones: PAGINAS.reduce((t, p) => t + p.sections.length, 0),
    bloques: BLOQUES.length + Object.keys(BLOQUES_SISTEMA).length,
    imagenes: medios.length,
    archivos: archivosMedios().length,
  }
}

// Dónde se usa cada imagen de la biblioteca (especificación §3.10 y §7.3).
// Solo servidor.
//
// Se busca el id de la imagen en todo el borrador (secciones, bloques globales,
// SEO y ficha de las páginas, ajustes —logos, imagen para compartir—,
// artículos del blog y páginas legales, también las fotos dentro de sus textos) y en la web publicada (la instantánea actual). La
// búsqueda la hace shared/medios.js (idsEnValor): un texto igual al id o que
// contiene «media/<id>/».
//
// La copia privada del borrador que se guarda al publicar (para «Descartar
// cambios», shared/descartar.js) también cuenta: si no, una foto de una sección
// oculta se podría borrar y, al descartar, la sección volvería sin ella.
//
// Una imagen «en uso» no se puede borrar (src/server/admin/medios.js).
import { esquemaDe } from '../../shared/schemas/index.js'
import { idsEnValor } from '../../shared/medios.js'
import { leerJson } from './comun.js'
import { esParteCopia } from '../../shared/descartar.js'

/** Sentencia que provoca un error (y deshace el lote) si la imagen aparece en algún sitio. */
export function guardaSinUsos(db, id) {
  return db.prepare(`
    SELECT CASE WHEN
         EXISTS (SELECT 1 FROM page_sections WHERE instr(content, ?1) > 0 OR instr(design, ?1) > 0)
      OR EXISTS (SELECT 1 FROM global_blocks WHERE instr(content, ?1) > 0 OR instr(design, ?1) > 0)
      OR EXISTS (SELECT 1 FROM pages WHERE instr(seo, ?1) > 0 OR instr(meta, ?1) > 0)
      OR EXISTS (SELECT 1 FROM site_settings WHERE instr(value, ?1) > 0)
      OR EXISTS (SELECT 1 FROM blog_posts WHERE instr(coalesce(cover, ''), ?1) > 0 OR instr(body_html, ?1) > 0)
      OR EXISTS (SELECT 1 FROM legal_pages WHERE instr(body_html, ?1) > 0)
      OR EXISTS (SELECT 1 FROM snapshot_parts sp JOIN site_snapshots ss ON ss.id = sp.snapshot_id
                  WHERE ss.is_current = 1 AND instr(sp.data, ?1) > 0)
    THEN abs(-9223372036854775807 - 1) ELSE 1 END AS guarda`).bind(id)
}

const tituloEs = (json) => {
  const t = leerJson(json)
  return typeof t?.es === 'string' ? t.es : ''
}

/**
 * Busca dónde se usan las imágenes.
 * @param {D1Database} db
 * @param {string[]|null} [soloIds]  null: todas las de la biblioteca
 * @returns {Promise<Map<string, object[]>>}  id → lista de usos (vacía si no se usa)
 */
export async function buscarUsos(db, soloIds = null) {
  let ids = soloIds
  if (!ids) ids = (await db.prepare(`SELECT id FROM media`).all()).results.map((r) => r.id)
  const usos = new Map(ids.map((id) => [id, []]))
  if (!ids.length) return usos
  const conjunto = new Set(ids)
  // Con una sola imagen, la base de datos descarta antes las filas que no la nombran.
  const uno = ids.length === 1 ? ids[0] : null
  const filtro = (...columnas) => (uno ? `WHERE ${columnas.map((c) => `instr(coalesce(${c}, ''), ?1) > 0`).join(' OR ')}` : '')
  const consultar = (sql) => (uno ? db.prepare(sql).bind(uno) : db.prepare(sql)).all().then((r) => r.results)

  const [secciones, numeros, bloques, paginas, ajustes, articulos, legales, publicado] = await Promise.all([
    consultar(`SELECT s.id, s.page_id, s.type, s.hidden, s.content, s.design, p.internal_name
                 FROM page_sections s JOIN pages p ON p.id = s.page_id ${filtro('s.content', 's.design')}`),
    // Número de cada sección en su página (1, 2, 3…), como en el editor.
    db.prepare(`SELECT id, row_number() OVER (PARTITION BY page_id ORDER BY sort_order, id) AS numero FROM page_sections`).all().then((r) => r.results),
    consultar(`SELECT id, key, name, content, design FROM global_blocks ${filtro('content', 'design')}`),
    consultar(`SELECT id, internal_name, seo, meta FROM pages ${filtro('seo', 'meta')}`),
    consultar(`SELECT key, value FROM site_settings ${filtro('value')}`),
    consultar(`SELECT id, title, cover, body_html FROM blog_posts ${filtro('cover', 'body_html')}`),
    consultar(`SELECT key, title, body_html FROM legal_pages ${filtro('body_html')}`),
    consultar(`SELECT sp.part_key, sp.data FROM snapshot_parts sp JOIN site_snapshots ss ON ss.id = sp.snapshot_id
                WHERE ss.is_current = 1 ${uno ? `AND instr(sp.data, ?1) > 0` : ''}`),
  ])
  const numeroDe = new Map(numeros.map((r) => [r.id, r.numero]))
  const anotar = (encontrados, uso) => { for (const id of encontrados) usos.get(id)?.push(uso) }

  for (const s of secciones) {
    anotar(idsEnValor([leerJson(s.content), leerJson(s.design)], conjunto), {
      tipo: 'seccion', pagina_id: s.page_id, pagina: s.internal_name, seccion_id: s.id,
      numero: numeroDe.get(s.id) ?? null, seccion: esquemaDe(s.type)?.nombre ?? s.type, oculta: s.hidden === 1,
    })
  }
  for (const b of bloques) {
    anotar(idsEnValor([leerJson(b.content), leerJson(b.design)], conjunto), { tipo: 'bloque', bloque_id: b.id, bloque: b.name, clave: b.key })
  }
  for (const p of paginas) {
    const seo = idsEnValor(leerJson(p.seo), conjunto)
    const meta = idsEnValor(leerJson(p.meta), conjunto)
    anotar(seo, { tipo: 'pagina', pagina_id: p.id, pagina: p.internal_name, campo: 'seo' })
    anotar(meta, { tipo: 'pagina', pagina_id: p.id, pagina: p.internal_name, campo: 'ficha' })
  }
  for (const a of ajustes) anotar(idsEnValor(leerJson(a.value), conjunto), { tipo: 'ajuste', clave: a.key })
  for (const a of articulos) {
    anotar(idsEnValor([leerJson(a.cover, null), leerJson(a.body_html)], conjunto), { tipo: 'articulo', articulo_id: a.id, articulo: tituloEs(a.title) })
  }
  for (const l of legales) {
    anotar(idsEnValor(leerJson(l.body_html), conjunto), { tipo: 'legal', clave: l.key, pagina: tituloEs(l.title) })
  }
  // La web publicada: una sola línea por imagen, aunque salga en varias partes.
  const enLaWeb = new Set()
  const copias = []
  for (const p of publicado) {
    const datos = leerJson(p.data, null)
    if (esParteCopia(p.part_key)) copias.push(datos)
    else for (const id of idsEnValor(datos, conjunto)) enLaWeb.add(id)
  }
  anotar(enLaWeb, { tipo: 'publicado' })
  // Las copias privadas solo se nombran si son lo único que guarda la imagen
  // (p. ej., una sección borrada u oculta): una línea por página.
  const sinOtroUso = new Set([...conjunto].filter((id) => !usos.get(id)?.length))
  for (const c of copias) {
    anotar(idsEnValor(c, sinOtroUso), { tipo: 'copia', pagina_id: c?.id ?? null, pagina: c?.internal_name ?? '' })
  }
  return usos
}

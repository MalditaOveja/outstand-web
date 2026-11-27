// API del panel: datos para la vista previa del borrador (especificación §8.2).
//
//   GET /api/admin/vista-previa    el borrador entero como «sitio» (shared/sitio.js)
//
// Solo lectura y solo para administradoras (pasa por el mismo middleware que
// el resto de /api/admin). Devuelve lo que se vería en la web si se publicara
// ahora: sin secciones ocultas, sin artículos sin publicar y con todos los
// idiomas (para poder revisar EN y CA aunque estén apagados). Las páginas
// ocultas sí vienen, para poder verlas en la vista previa, pero los menús,
// listas y enlaces las omiten igual que en la web publicada.
import { construirSitio } from '../../shared/sitio.js'
import { ok, leerJson, bool } from './comun.js'

/** Lee el borrador de D1 y lo devuelve como filas listas para construirSitio. */
export async function leerFilasBorrador(db) {
  const [paginas, secciones, bloques, ajustes, tokens, idiomas, medios, legal, titulares, cookies, articulos] = (await db.batch([
    db.prepare(`SELECT id, kind, system_key, parent_id, internal_name, title, slug, path, seo, meta, header_style, visible, show_in_lists, sort_order FROM pages`),
    db.prepare(`SELECT id, page_id, type, global_block_id, sort_order, hidden, design, content FROM page_sections ORDER BY page_id, sort_order, created_at`),
    db.prepare(`SELECT id, key, name, type, design, content, system FROM global_blocks`),
    db.prepare(`SELECT key, value FROM site_settings`),
    db.prepare(`SELECT key, value FROM brand_tokens`),
    db.prepare(`SELECT code, name, html_lang, enabled, is_default, sort_order FROM site_locales`),
    db.prepare(`SELECT id, kind, width, height, variants, alt, title, dominant_color FROM media`),
    db.prepare(`SELECT key, title, slug, body_html, seo, content_updated_at FROM legal_pages`),
    db.prepare(`SELECT full_name, nif, address FROM legal_owners ORDER BY sort_order, created_at`),
    db.prepare(`SELECT name, provider, party, category, purpose, duration FROM cookies ORDER BY sort_order, created_at`),
    db.prepare(`SELECT id, title, slug, meta_description, cover, locales, published, published_at FROM blog_posts WHERE published = 1`),
  ])).map((r) => r.results)

  return {
    paginas: paginas.map((f) => ({
      ...f, title: leerJson(f.title), slug: leerJson(f.slug), path: leerJson(f.path), seo: leerJson(f.seo), meta: leerJson(f.meta),
      visible: bool(f.visible), show_in_lists: bool(f.show_in_lists),
    })),
    secciones: secciones.map((f) => ({ ...f, hidden: bool(f.hidden), design: leerJson(f.design), content: leerJson(f.content) })),
    bloques: bloques.map((f) => ({ ...f, system: bool(f.system), design: leerJson(f.design), content: leerJson(f.content) })),
    ajustes: Object.fromEntries(ajustes.map((f) => [f.key, leerJson(f.value)])),
    tokens: Object.fromEntries(tokens.map((f) => [f.key, f.value])),
    idiomas: idiomas.map((f) => ({ ...f, enabled: bool(f.enabled), is_default: bool(f.is_default) })),
    medios: medios.map((f) => ({ ...f, variants: leerJson(f.variants, []), alt: leerJson(f.alt) })),
    legal: legal.map((f) => ({ ...f, title: leerJson(f.title), slug: leerJson(f.slug), body_html: leerJson(f.body_html), seo: leerJson(f.seo) })),
    titulares,
    cookies: cookies.map((f) => ({ ...f, purpose: leerJson(f.purpose), duration: leerJson(f.duration) })),
    articulos: articulos.map((f) => ({
      ...f, title: leerJson(f.title), slug: leerJson(f.slug), meta_description: leerJson(f.meta_description),
      cover: f.cover ? leerJson(f.cover, null) : null, locales: leerJson(f.locales, ['es']), published: bool(f.published),
    })),
  }
}

export async function leer({ db }) {
  return ok({ sitio: construirSitio(await leerFilasBorrador(db)) })
}

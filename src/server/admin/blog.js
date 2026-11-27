// API del panel: blog (especificación §3.9). En esta fase, SOLO LECTURA.
//
//   GET /api/admin/blog     lista de artículos (borradores y publicados), sin el cuerpo
//
// Crear, editar y publicar artículos llega en la fase 7.
import { ok, leerJson, bool } from './comun.js'

const filaAArticulo = (f) => ({
  id: f.id,
  title: leerJson(f.title),
  slug: leerJson(f.slug),
  meta_description: leerJson(f.meta_description),
  cover: f.cover ? leerJson(f.cover, null) : null,
  locales: leerJson(f.locales, ['es']),
  related_page_ids: leerJson(f.related_page_ids, []),
  published: bool(f.published),
  published_at: f.published_at,
  updated_by: f.updated_by,
  created_at: f.created_at,
  updated_at: f.updated_at,
})

export async function listar({ db }) {
  const { results } = await db.prepare(`
    SELECT id, title, slug, meta_description, cover, locales, related_page_ids, published, published_at,
           updated_by, created_at, updated_at
      FROM blog_posts
     ORDER BY published, coalesce(published_at, created_at) DESC`).all()
  return ok({ articulos: results.map(filaAArticulo) })
}

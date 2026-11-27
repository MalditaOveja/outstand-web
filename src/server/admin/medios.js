// API del panel: biblioteca de imágenes (especificación §3.10). En esta fase,
// SOLO LECTURA.
//
//   GET /api/admin/media     todas las imágenes de la biblioteca, las más nuevas primero
//
// Subir, cambiar el texto alternativo, «dónde se usa» y borrar llegan en la
// fase 3 (con las reglas del §13.2: firma real del archivo, 4 MB como máximo y
// claves de R2 generadas por la API).
import { ok, leerJson } from './comun.js'

const filaAMedio = (f) => ({
  id: f.id,
  kind: f.kind,
  width: f.width,
  height: f.height,
  variants: leerJson(f.variants, []),
  alt: leerJson(f.alt),
  title: f.title,
  dominant_color: f.dominant_color,
  bytes: f.bytes,
  created_at: f.created_at,
  updated_at: f.updated_at,
})

export async function listar({ db }) {
  const { results } = await db.prepare(`
    SELECT id, kind, width, height, variants, alt, title, dominant_color, bytes, created_at, updated_at
      FROM media ORDER BY created_at DESC, title`).all()
  return ok({ medios: results.map(filaAMedio) })
}

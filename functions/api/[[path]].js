// Cualquier dirección de /api que no exista: 404 (§13.2, última fila).
// Las rutas concretas (/api/admin/…, /api/contact…) tienen prioridad sobre esta.
import { noEncontrado } from '../../src/server/http.js'

export function onRequest() {
  return noEncontrado()
}

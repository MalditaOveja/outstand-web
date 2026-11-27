// Todas las rutas de /api/admin/* (lectura y escritura del borrador).
// Antes de llegar aquí, functions/api/admin/_middleware.js ha comprobado el
// acceso. La lista de rutas está en src/server/admin/router.js.
import { atender } from '../../../src/server/admin/router.js'

export function onRequest(context) {
  return atender(context)
}

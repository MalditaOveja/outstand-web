// API del panel: historial de publicaciones (especificación §3.17, §8.2 y §8.3;
// boceto: tablero K). Solo lectura: volver a una versión es POST /publicar con
// { from } (src/server/admin/publicar.js).
//
//   GET /api/admin/historial        las versiones guardadas (las 30 últimas), la más nueva primero
//   GET /api/admin/historial/:id    una versión como «sitio», para verla con la vista previa
import { ErrorApi, ok, bool } from './comun.js'
import { instantaneaActual, segundosDeEspera } from './publicar.js'
import { sitioDeInstantanea } from '../../shared/snapshot.js'

const LEER_VERSIONES = `
  SELECT s.id, s.note, s.created_by, s.created_at, s.is_current,
         (SELECT d.kind FROM deploy_log d WHERE d.snapshot_id = s.id ORDER BY d.id DESC LIMIT 1) AS kind,
         (SELECT json_extract(a.detail, '$.desde') FROM audit_log a
           WHERE a.entity = 'publicacion' AND a.entity_id = CAST(s.id AS TEXT) ORDER BY a.id DESC LIMIT 1) AS desde,
         (SELECT ad.name FROM admins ad WHERE ad.email = s.created_by) AS nombre
    FROM site_snapshots s`

/** La nota que pone la API cuando se vuelve a una versión sin escribir ninguna. */
const notaPorDefecto = (desde) => `Vuelta a la versión ${desde}`

function version(f) {
  const tipo = f.kind === 'republicar' ? 'republicar' : 'publicar'
  const desde = f.desde == null ? null : Number(f.desde)
  return {
    id: f.id,
    fecha: f.created_at,
    por: f.created_by,
    nombre: f.nombre || null,
    nota: tipo === 'republicar' && f.note === notaPorDefecto(desde) ? '' : f.note,
    tipo,
    desde,
    actual: bool(f.is_current),
  }
}

export async function listar({ db }) {
  const [{ results }, espera] = await Promise.all([
    db.prepare(`${LEER_VERSIONES} ORDER BY s.id DESC`).all(),
    segundosDeEspera(db),
  ])
  return ok({ versiones: results.map(version), espera })
}

export async function leer({ db, params }) {
  const id = Number(params.id)
  if (!/^[0-9]{1,12}$/.test(params.id) || !Number.isSafeInteger(id) || id < 1) throw new ErrorApi(404, 'Esa versión no está en el historial.')
  const [fila, instantanea] = await Promise.all([
    db.prepare(`${LEER_VERSIONES} WHERE s.id = ?`).bind(id).first(),
    instantaneaActual(db, id),
  ])
  if (!fila || !instantanea) throw new ErrorApi(404, 'Esa versión ya no está en el historial.')
  return ok({ version: version(fila), sitio: sitioDeInstantanea(instantanea.partes) })
}

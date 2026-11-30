// Turno de edición (decisión 30): que dos personas no editen a la vez la misma
// página o el mismo bloque global. Solo servidor.
//
// - Cada pestaña del panel tiene su número («token»), que crea el propio panel
//   y manda en la cabecera X-Outstand-Turno de todas sus escrituras.
// - El turno de una página o un bloque lo tiene UNA pestaña: la primera que
//   abre su editor. Esa pestaña da señal cada pocos segundos (PUT); si pasa
//   1 minuto sin señal, el turno queda suelto y lo coge quien lo pida.
// - «Editar yo» (POST …/pedir): se apunta la petición; la pestaña que tiene el
//   turno guarda lo pendiente y lo suelta (DELETE), y el turno pasa a quien lo
//   pidió. Si no contesta en 15 s, pasa igual.
// - Al cerrar el editor o la pestaña, el panel lo suelta (DELETE).
// - La API lo exige (exigirTurno + guardas dentro del lote): un cambio de una
//   página, de sus secciones o de un bloque global se rechaza (409) mientras
//   otra pestaña tiene su turno. Si nadie la tiene abierta, el cambio pasa
//   (borrar una página desde Páginas, copiar una sección a otra página…).
// - Coger el turno queda en audit_log (acción «editar», entidad «turno»).
//   Las señales y soltarlo, no.
//
// Las horas se calculan aquí (Date.now) y se pasan a SQL como texto ISO: así
// las pruebas pueden adelantar el reloj (vi.setSystemTime).
import { ErrorApi, ok, soloClaves, MENSAJES } from './comun.js'

/** Sin señal durante este tiempo, el turno se da por suelto. */
export const SIN_SENAL_MS = 60_000
/** «Editar yo»: si la otra pestaña no suelta el turno en este tiempo, pasa igual. */
export const ESPERA_CEDER_MS = 15_000
/** La señal se escribe en la base de datos como mucho una vez cada 10 s (las demás solo leen). */
export const RENOVAR_MS = 10_000
/** Cabecera con el número de la pestaña. */
export const CABECERA_TURNO = 'X-Outstand-Turno'

const RE_TOKEN = /^[a-z0-9]{16,64}$/
const iso = (ms) => new Date(ms).toISOString()

/** Recurso de un turno: 'pagina:<id>' o 'bloque:<id>'. */
export const recursoPagina = (id) => `pagina:${id}`
export const recursoBloque = (id) => `bloque:${id}`

/** Número de la pestaña de la cabecera (null si no viene). Si viene mal formado: 400. */
export function tokenDe(request) {
  const v = request.headers.get(CABECERA_TURNO)
  if (v === null || v === '') return null
  if (!RE_TOKEN.test(v)) throw new ErrorApi(400, MENSAJES.cuerpo)
  return v
}

function tokenDelCuerpo(cuerpo) {
  if (typeof cuerpo.token !== 'string' || !RE_TOKEN.test(cuerpo.token)) {
    throw new ErrorApi(400, MENSAJES.noValido, { errores: [{ campo: 'token', mensaje: 'Falta el número de la pestaña.' }] })
  }
  return cuerpo.token
}

const activo = (fila, ahora) => !!fila && Date.parse(fila.last_beat) > ahora - SIN_SENAL_MS

async function leerFila(db, recurso) {
  return db.prepare(`SELECT * FROM edit_turns WHERE resource = ?`).bind(recurso).first()
}

/** Nombre y título para los mensajes («Mireia», «Stands»). */
async function nombreDe(db, email) {
  if (!email) return null
  const a = await db.prepare(`SELECT name FROM admins WHERE email = ?`).bind(email).first()
  return a?.name?.trim() || email.split('@')[0]
}

async function tituloDe(db, recurso) {
  const [tipo, id] = recurso.split(':')
  const fila = tipo === 'pagina'
    ? await db.prepare(`SELECT internal_name AS t FROM pages WHERE id = ?`).bind(id).first()
    : await db.prepare(`SELECT name AS t FROM global_blocks WHERE id = ?`).bind(id).first()
  return fila?.t ?? null
}

/** El recurso de la ruta (/turnos/:tipo/:id), comprobando que existe. */
async function recursoDeRuta(db, params) {
  const recurso = `${params.tipo}:${params.id}`
  if ((await tituloDe(db, recurso)) === null) throw new ErrorApi(404, MENSAJES.noEncontrado)
  return recurso
}

/** Lo que el panel necesita saber del turno. */
async function estado(db, recurso, fila, token, admin, ahora) {
  const vivo = activo(fila, ahora)
  const tuyo = vivo && fila.token === token
  const r = { recurso, tuyo, libre: !vivo, de: null, desde: null, misma_persona: false, pedido: null, esperando: false }
  if (vivo) {
    r.de = { email: fila.holder, nombre: await nombreDe(db, fila.holder) }
    r.desde = fila.since
    r.misma_persona = fila.holder === admin.email
    if (tuyo && fila.requested_token) {
      r.pedido = { email: fila.requested_by, nombre: await nombreDe(db, fila.requested_by), desde: fila.requested_at, misma_persona: fila.requested_by === admin.email }
    }
    r.esperando = !tuyo && fila.requested_token === token
  }
  return r
}

/**
 * Coge el turno si está suelto (o si ya es de esta pestaña), en un solo lote.
 * Si dos pestañas lo cogen a la vez, solo una lo consigue (la condición del
 * UPSERT); el registro de actividad solo se escribe si lo ha cogido esta.
 */
async function coger(db, recurso, token, admin, ahora, anterior) {
  const ahoraIso = iso(ahora)
  const limite = iso(ahora - SIN_SENAL_MS)
  const detalle = { tomado: true }
  if (anterior && anterior.holder !== admin.email) detalle.sin_senal_de = anterior.holder
  await db.batch([
    db.prepare(`INSERT INTO edit_turns (resource, token, holder, since, last_beat) VALUES (?1, ?2, ?3, ?4, ?4)
      ON CONFLICT(resource) DO UPDATE SET token = excluded.token, holder = excluded.holder, since = excluded.since,
        last_beat = excluded.last_beat, requested_by = NULL, requested_token = NULL, requested_at = NULL
      WHERE edit_turns.last_beat <= ?5`).bind(recurso, token, admin.email, ahoraIso, limite),
    db.prepare(`INSERT INTO audit_log (actor, action, entity, entity_id, detail)
      SELECT ?1, 'editar', 'turno', ?2, ?3 WHERE EXISTS (SELECT 1 FROM edit_turns WHERE resource = ?2 AND token = ?4 AND since = ?5)`)
      .bind(admin.email, recurso, JSON.stringify(detalle), token, ahoraIso),
  ])
}

/** Pasa el turno a quien lo pidió (al soltarlo o pasados los 15 s). */
function pasar(db, fila, ahora, motivo) {
  const ahoraIso = iso(ahora)
  return [
    db.prepare(`UPDATE edit_turns SET token = requested_token, holder = requested_by, since = ?1, last_beat = ?1,
        requested_by = NULL, requested_token = NULL, requested_at = NULL
      WHERE resource = ?2 AND token = ?3 AND requested_token = ?4`).bind(ahoraIso, fila.resource, fila.token, fila.requested_token),
    db.prepare(`INSERT INTO audit_log (actor, action, entity, entity_id, detail)
      SELECT ?1, 'editar', 'turno', ?2, ?3 WHERE EXISTS (SELECT 1 FROM edit_turns WHERE resource = ?2 AND token = ?4 AND since = ?5)`)
      .bind(fila.requested_by, fila.resource, JSON.stringify({ tomado: true, quitado_a: fila.holder, [motivo]: true }), fila.requested_token, ahoraIso),
  ]
}

// ── PUT /turnos/:tipo/:id — señal (y coger el turno si está suelto) ──
export async function senal({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['token'])
  const token = tokenDelCuerpo(cuerpo)
  const recurso = await recursoDeRuta(db, params)
  const ahora = Date.now()
  let fila = await leerFila(db, recurso)

  if (activo(fila, ahora) && fila.token === token) {
    // Es de esta pestaña: se apunta la señal (como mucho cada 10 s).
    if (Date.parse(fila.last_beat) <= ahora - RENOVAR_MS) {
      await db.prepare(`UPDATE edit_turns SET last_beat = ? WHERE resource = ? AND token = ?`).bind(iso(ahora), recurso, token).run()
    }
  } else if (!activo(fila, ahora)) {
    // Suelto (nadie lo tiene, o sin señal 1 minuto): lo coge esta pestaña.
    await coger(db, recurso, token, admin, ahora, fila)
  }
  fila = await leerFila(db, recurso)
  return ok({ turno: await estado(db, recurso, fila, token, admin, ahora) })
}

// ── POST /turnos/:tipo/:id/pedir — «Editar yo» ──────────────────────
export async function pedir({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['token'])
  const token = tokenDelCuerpo(cuerpo)
  const recurso = await recursoDeRuta(db, params)
  const ahora = Date.now()
  let fila = await leerFila(db, recurso)

  if (!activo(fila, ahora)) {
    await coger(db, recurso, token, admin, ahora, fila)
  } else if (fila.token !== token) {
    if (fila.requested_token === token) {
      // Ya lo había pedido: si la otra pestaña no lo suelta en 15 s, pasa igual.
      if (Date.parse(fila.requested_at) <= ahora - ESPERA_CEDER_MS) await db.batch(pasar(db, fila, ahora, 'sin_respuesta'))
    } else {
      // Se apunta la petición (la última que llega es la que vale).
      await db.prepare(`UPDATE edit_turns SET requested_by = ?1, requested_token = ?2, requested_at = ?3 WHERE resource = ?4 AND token = ?5`)
        .bind(admin.email, token, iso(ahora), recurso, fila.token).run()
    }
  }
  fila = await leerFila(db, recurso)
  return ok({ turno: await estado(db, recurso, fila, token, admin, ahora) })
}

// ── DELETE /turnos/:tipo/:id — soltar ───────────────────────────────
// Si alguien lo había pedido, pasa a esa persona; si no, queda suelto.
export async function soltar({ db, params, cuerpo, admin }) {
  soloClaves(cuerpo, ['token'])
  const token = tokenDelCuerpo(cuerpo)
  const recurso = `${params.tipo}:${params.id}`
  const ahora = Date.now()
  const fila = await leerFila(db, recurso)
  if (fila && fila.token === token) {
    if (fila.requested_token) await db.batch(pasar(db, fila, ahora, 'cedido'))
    else await db.prepare(`DELETE FROM edit_turns WHERE resource = ? AND token = ?`).bind(recurso, token).run()
  } else if (fila && fila.requested_token === token) {
    // Quien lo había pedido cierra el editor: se olvida la petición.
    await db.prepare(`UPDATE edit_turns SET requested_by = NULL, requested_token = NULL, requested_at = NULL WHERE resource = ? AND requested_token = ?`).bind(recurso, token).run()
  }
  const despues = await leerFila(db, recurso)
  return ok({ turno: await estado(db, recurso, despues, token, admin, ahora) })
}

// ── Exigir el turno en los cambios ──────────────────────────────────
/** Texto del 409: «Mireia está editando «Stands». Para cambiarla, ábrela y pulsa «Editar yo».» */
function mensajeSinTurno(recurso, nombre, titulo, mismaPersona) {
  const pagina = recurso.startsWith('pagina:')
  const que = titulo ? `«${titulo}»` : pagina ? 'esta página' : 'este bloque'
  if (mismaPersona) return `Ya estás editando ${que} en otra pestaña. Haz el cambio allí, o pulsa «Editar aquí» en esta.`
  return `${nombre} está editando ${que}. Para cambiar${pagina ? 'la' : 'lo'}, ábre${pagina ? 'la' : 'lo'} y pulsa «Editar yo».`
}

/**
 * Comprueba, antes del lote, que ninguna OTRA pestaña tiene el turno de esos
 * recursos. Si alguna lo tiene: 409 con codigo 'sin_turno' y quién lo tiene.
 */
export async function exigirTurno(db, recursos, token, admin, ahora = Date.now()) {
  for (const recurso of recursos) {
    const fila = await leerFila(db, recurso)
    if (!activo(fila, ahora) || fila.token === token) continue
    const nombre = await nombreDe(db, fila.holder)
    const mismaPersona = fila.holder === admin.email
    throw new ErrorApi(409, mensajeSinTurno(recurso, nombre, await tituloDe(db, recurso), mismaPersona), {
      codigo: 'sin_turno', recurso, de: { email: fila.holder, nombre }, desde: fila.since, misma_persona: mismaPersona,
    })
  }
}

/**
 * Guarda dentro del lote: si mientras tanto otra pestaña ha cogido el turno,
 * aborta TODO el lote (como la guarda de versión de comun.js).
 */
export function guardaTurno(db, recurso, token, ahora = Date.now()) {
  return db.prepare(`SELECT CASE WHEN EXISTS (SELECT 1 FROM edit_turns WHERE resource = ?1 AND last_beat > ?2 AND token IS NOT ?3)
      THEN abs(-9223372036854775807 - 1) ELSE 1 END AS guarda`).bind(recurso, iso(ahora - SIN_SENAL_MS), token)
}

/**
 * La base de datos que reciben las rutas que exigen turno: cada lote
 * (db.batch) empieza por las guardas del turno. Si una guarda salta, se vuelve
 * a mirar quién tiene el turno para dar el mensaje claro.
 */
export function dbConTurno(db, recursos, token, admin) {
  return new Proxy(db, {
    get(objetivo, prop) {
      if (prop === 'batch') {
        return async (sentencias) => {
          const guardas = recursos.map((r) => guardaTurno(objetivo, r, token))
          try {
            const resultados = await objetivo.batch([...guardas, ...sentencias])
            return resultados.slice(guardas.length)
          } catch (e) {
            if (String(e?.message ?? e).includes('integer overflow')) await exigirTurno(objetivo, recursos, token, admin)
            throw e
          }
        }
      }
      const v = objetivo[prop]
      return typeof v === 'function' ? v.bind(objetivo) : v
    },
  })
}

// ── Qué recurso toca cada ruta (lo usa router.js) ───────────────────
export const turnoDe = {
  /** /paginas/:id… */
  pagina: ({ params }) => [recursoPagina(params.id)],
  /** /bloques/:id */
  bloque: ({ params }) => [recursoBloque(params.id)],
  /** /secciones/:id… → la página de la sección (si no existe, la ruta da 404). */
  async seccion({ db, params }) {
    const s = await db.prepare(`SELECT page_id FROM page_sections WHERE id = ?`).bind(params.id).first()
    return s ? [recursoPagina(s.page_id)] : []
  },
  /** /secciones/:id/copiar → la página de destino (la de origen no cambia). */
  copiar: ({ cuerpo }) => (typeof cuerpo.page_id === 'string' && /^[a-z0-9_]{1,64}$/.test(cuerpo.page_id) ? [recursoPagina(cuerpo.page_id)] : []),
}


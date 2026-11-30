// Turno de edición en el panel (decisión 30). JavaScript puro, sin React: se
// prueba sin navegador (tests/web/turno.test.js). La API está en
// src/server/admin/turnos.js.
//
// - Cada pestaña tiene su número (TOKEN_PESTANA), que se crea al cargar el
//   panel y va en la cabecera X-Outstand-Turno de todas sus escrituras
//   (src/admin/api.js). No se guarda en el navegador: al recargar, la pestaña
//   suelta el turno (al salir) y lo vuelve a coger con un número nuevo.
// - El editor de una página o de un bloque global da señal al abrirse y cada
//   5 s (la API coge el turno si está suelto). La API solo escribe la señal
//   cada 10 s; sin señal 1 minuto, el turno se suelta solo.
// - Al volver a la pestaña (visibilitychange) se da señal enseguida: el
//   navegador espacia los temporizadores de las pestañas en segundo plano.
// - Al cerrar el editor se suelta (DELETE); al cerrar la pestaña o recargar
//   (pagehide), también, con una petición que sigue aunque la página se cierre.

/** Cada cuánto da señal el editor. */
export const SENAL_MS = 5000

/** Número al azar de 32 cifras hexadecimales (minúsculas). */
export function nuevoToken() {
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16))
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
}

/** El número de esta pestaña (uno por carga del panel). */
export const TOKEN_PESTANA = nuevoToken()

/** Ruta de la API del turno de una página o un bloque. */
export const rutaTurno = (tipo, id) => `/turnos/${tipo}/${encodeURIComponent(id)}`

/**
 * Lleva el turno de una página o un bloque mientras su editor está abierto.
 * @param {object} o
 * @param {{ put: Function, del: Function, post: Function, alSalir?: Function }} o.cliente  cliente de la API
 * @param {'pagina'|'bloque'} o.tipo
 * @param {string} o.id
 * @param {string} [o.token]
 * @param {(turno: object|null) => void} [o.alCambiar]  el último estado que ha dado la API
 * @param {{ poner: Function, quitar: Function }} [o.reloj]  temporizador (pruebas)
 * @param {Window|EventTarget|null} [o.ventana]  para pagehide y visibilitychange (pruebas)
 */
export function crearTurno({ cliente, tipo, id, token = TOKEN_PESTANA, alCambiar, reloj, ventana = globalThis.window ?? null }) {
  const poner = reloj?.poner ?? ((fn, ms) => setInterval(fn, ms))
  const quitar = reloj?.quitar ?? ((t) => clearInterval(t))
  const ruta = rutaTurno(tipo, id)
  let intervalo = null
  let parado = false
  let enVuelo = false
  let ultimo = null

  function fijar(turno) {
    ultimo = turno
    alCambiar?.(turno)
  }

  async function senal() {
    if (parado || enVuelo) return ultimo
    enVuelo = true
    try {
      const r = await cliente.put(ruta, { token })
      if (!parado) fijar(r.turno)
    } catch {
      // Sin conexión o error del servidor: se vuelve a intentar en la siguiente señal.
    } finally {
      enVuelo = false
    }
    return ultimo
  }

  /** «Editar yo» (o «Editar aquí»): pide el turno a la otra pestaña. */
  async function pedir() {
    const r = await cliente.post(`${ruta}/pedir`, { token })
    if (!parado) fijar(r.turno)
    return r.turno
  }

  const alOcultar = () => {
    // Recargar o cerrar la pestaña: soltar con una petición que sobrevive al cierre.
    if (parado) return
    parado = true
    quitarOyentes()
    if (intervalo !== null) { quitar(intervalo); intervalo = null }
    const salir = cliente.alSalir ?? ((m, r, c) => cliente.del(r, c))
    Promise.resolve(salir('DELETE', ruta, { token })).catch(() => {})
  }
  const alVolver = () => {
    if (globalThis.document?.visibilityState === 'visible') senal()
  }
  function quitarOyentes() {
    ventana?.removeEventListener?.('pagehide', alOcultar)
    globalThis.document?.removeEventListener?.('visibilitychange', alVolver)
  }

  return {
    get estado() { return ultimo },
    /** Abre el editor: señal ahora y cada SENAL_MS. */
    empezar() {
      if (intervalo !== null || parado) return
      ventana?.addEventListener?.('pagehide', alOcultar)
      globalThis.document?.addEventListener?.('visibilitychange', alVolver)
      senal()
      intervalo = poner(senal, SENAL_MS)
    },
    senal,
    pedir,
    /** Cierra el editor: deja de dar señal y suelta el turno. */
    async terminar() {
      if (parado) return
      parado = true
      quitarOyentes()
      if (intervalo !== null) { quitar(intervalo); intervalo = null }
      try {
        await cliente.del(ruta, { token })
      } catch {
        // Si no llega, se suelta solo al minuto.
      }
    },
  }
}

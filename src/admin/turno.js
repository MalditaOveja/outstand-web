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
 * @param {number} [o.intervalo]  cada cuánto se da señal (SENAL_MS; más corto en las pruebas)
 */
export function crearTurno({ cliente, tipo, id, token = TOKEN_PESTANA, alCambiar, reloj, ventana = globalThis.window ?? null, intervalo: cadaCuanto = SENAL_MS }) {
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
      intervalo = poner(senal, cadaCuanto)
    },
    senal,
    pedir,
    /**
     * Suelta el turno sin cerrar el editor (al ceder con «Editar yo»): si
     * alguien lo pidió, pasa a esa persona. La señal sigue, ya para mirar.
     */
    async soltar() {
      if (parado) return ultimo
      const r = await cliente.del(ruta, { token })
      if (!parado) fijar(r.turno)
      return r.turno
    },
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

/** «10:42»: la hora (local) de una fecha ISO. */
export function horaDe(iso) {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/**
 * Los textos del turno de una página o un bloque (tableros T1 a T4), en un
 * solo sitio para las pantallas, el lector de pantalla y las pruebas.
 * @param {object} o
 * @param {'pagina'|'bloque'} o.tipo
 * @param {string} o.titulo      «Stands» o «Presupuesto»
 * @param {object|null} o.turno  el último estado de la API (quién lo tiene)
 */
export function textosTurno({ tipo, titulo, turno }) {
  const pagina = tipo === 'pagina'
  const que = pagina ? `«${titulo}»` : `el bloque «${titulo}»`
  const la = pagina ? 'la' : 'lo'
  const de = turno?.de?.nombre || 'Otra persona'
  const mismo = Boolean(turno?.misma_persona)
  const h = horaDe(turno?.desde)
  const desde = h ? ` desde las ${h}` : ''
  const boton = mismo ? 'Editar aquí' : 'Editar yo'
  const banda = mismo
    ? { fuerte: `Ya estás editando ${que} en otra pestaña${h ? `, desde las ${h}` : ''}.`, resto: `Aquí solo puedes mirar${la}.`, corto: `Aquí solo puedes mirar${la}.` }
    : { fuerte: `${de} está editando ${que}${desde}.`, resto: `Puedes mirar${la}, pero no cambiar nada mientras tanto.`, corto: `Puedes mirar${la}, pero no cambiar nada.` }
  return {
    boton,
    banda,
    /** La frase de la banda entera: descripción de cada campo de solo lectura. */
    frase: `${banda.fuerte} ${banda.resto}`,
    /** Al abrir en solo lectura (lector de pantalla). */
    alAbrir: `Solo lectura. ${banda.fuerte}`,
    /** Al intentar cambiar algo (una vez, lector de pantalla). */
    intento: mismo ? `Solo lectura: ya estás editando ${que} en otra pestaña.` : `Solo lectura: ${de} está editando ${que}.`,
    nota: `Puedes cambiar de pestaña${pagina ? ', de sección' : ''} y de idioma para mirar. Para editar, «${boton}» arriba.`,
    esperando: mismo
      ? { fuerte: 'Guardando lo que tenías a medias en la otra pestaña…', resto: 'Enseguida podrás editar aquí.' }
      : { fuerte: `Guardando lo que ${de} tenía a medias…`, resto: 'Enseguida podrás editar.' },
    confirmar: {
      titulo: pagina ? `¿Editar «${titulo}» tú?` : `¿Editar el bloque «${titulo}» tú?`,
      subtitulo: `${de} ${la} está editando${desde}.`,
      puntos: [
        `Lo que ${de} tenga a medias se guarda antes: no se pierde nada.`,
        'Su pantalla pasa a solo lectura y le avisamos de que ahora editas tú.',
        'Ella puede pedir el turno igual, con «Editar yo».',
      ],
    },
    /** «Editar yo» (o «Editar aquí») ha ido bien. */
    ganado: mismo ? `Ahora editas ${que} en esta pestaña.` : `Ahora editas tú ${que}.`,
  }
}

/** Quien tenía el turno lo suelta (cierra el editor) y lo coge sola quien miraba. */
export function textoLibre({ tipo, titulo, antes }) {
  const que = tipo === 'pagina' ? `«${titulo}»` : `el bloque «${titulo}»`
  if (antes?.misma_persona) return `Has cerrado ${que} en la otra pestaña. Ahora editas aquí.`
  return `${antes?.de?.nombre || 'La otra persona'} ha cerrado ${que}. Ahora editas tú.`
}

/** A quien pierde el turno: quién lo ha cogido y si lo suyo está guardado. */
export function textoPerdido({ tipo, titulo, quien, mismaPersona = false, guardado = true }) {
  const que = tipo === 'pagina' ? `«${titulo}»` : `el bloque «${titulo}»`
  if (mismaPersona) {
    return `Has pasado a editar ${que} en otra pestaña. ${guardado ? 'Lo de aquí ya está guardado.' : 'Lo último que cambiaste aquí no se ha podido guardar.'}`
  }
  return `${quien || 'Otra persona'} ha tomado el turno. ${guardado ? 'Lo tuyo ya está guardado.' : 'Lo último que cambiaste no se ha podido guardar.'}`
}

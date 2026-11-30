// Deshacer y rehacer durante la sesión (especificación §3.0). JavaScript puro,
// sin React; se prueba sin navegador (tests/web/historial.test.js).
//
// Hay dos clases de pasos:
//  - «valor»: un cambio en un formulario (una sección, un bloque, los ajustes
//    de la página). Lo escrito sin pausa es UN paso: los cambios seguidos de
//    lo mismo se juntan mientras no pase la pausa (1,5 s, como el guardado).
//    Deshacer vuelve a poner el valor de antes (y se guarda solo).
//  - «accion»: ordenar las secciones. Deshacer vuelve al orden de antes.
//    Si ya no se puede (alguien ha añadido o borrado secciones), el paso se
//    quita y se avisa.
// Hacer un cambio nuevo después de deshacer borra lo que se podía rehacer.

export const PAUSA_HISTORIAL = 1500
export const LIMITE_HISTORIAL = 200

/**
 * @param {{ pausa?: number, limite?: number, ahora?: () => number }} [o]
 */
export function crearHistorial({ pausa = PAUSA_HISTORIAL, limite = LIMITE_HISTORIAL, ahora = () => Date.now() } = {}) {
  let atras = []
  let adelante = []
  let ocupado = false
  const oyentes = new Set()
  const avisar = () => { for (const f of [...oyentes]) f() }

  function poner(paso) {
    atras.push(paso)
    if (atras.length > limite) atras = atras.slice(-limite)
    adelante = []
    avisar()
  }

  async function aplicar(paso, sentido) {
    if (paso.tipo === 'valor') {
      paso.aplicar(sentido === 'deshacer' ? paso.antes : paso.despues, sentido)
      return
    }
    await (sentido === 'deshacer' ? paso.deshacer() : paso.rehacer())
  }

  async function mover(desde, hacia, sentido) {
    if (ocupado || !desde.length) return null
    const paso = desde.pop()
    ocupado = true
    avisar()
    try {
      await aplicar(paso, sentido)
      paso.cerrado = true
      hacia.push(paso)
      return paso
    } catch (e) {
      // El paso ya no se puede aplicar: se quita (y se avisa a quien llama).
      throw Object.assign(e instanceof Error ? e : new Error(String(e)), { paso })
    } finally {
      ocupado = false
      avisar()
    }
  }

  return {
    /**
     * Un cambio en un formulario.
     * @param {{ clave: string, antes: any, despues: any, etiqueta: string,
     *           aplicar: (valor: any, sentido: string) => void, agrupar?: boolean }} p
     */
    valor({ clave, antes, despues, etiqueta, aplicar: fn, agrupar = true }) {
      const ultimo = atras.at(-1)
      const t = ahora()
      if (agrupar && ultimo && ultimo.tipo === 'valor' && ultimo.clave === clave && !ultimo.cerrado && t - ultimo.t < pausa && !adelante.length) {
        ultimo.despues = despues
        ultimo.t = t
        ultimo.aplicar = fn
        avisar()
        return
      }
      if (JSON.stringify(antes) === JSON.stringify(despues)) return
      poner({ tipo: 'valor', clave, antes, despues, etiqueta, aplicar: fn, t, cerrado: !agrupar })
    },

    /** Una acción con su forma de deshacerla (ordenar). */
    accion({ clave, etiqueta, deshacer, rehacer }) {
      poner({ tipo: 'accion', clave, etiqueta, deshacer, rehacer, t: ahora(), cerrado: true })
    },

    /** Lo siguiente que se escriba empieza un paso nuevo. */
    cortar() { const u = atras.at(-1); if (u) u.cerrado = true },

    deshacer() { return mover(atras, adelante, 'deshacer') },
    rehacer() { return mover(adelante, atras, 'rehacer') },

    get puedeDeshacer() { return !ocupado && atras.length > 0 },
    get puedeRehacer() { return !ocupado && adelante.length > 0 },
    get siguienteDeshacer() { return atras.at(-1)?.etiqueta ?? null },
    get siguienteRehacer() { return adelante.at(-1)?.etiqueta ?? null },
    get tamano() { return { atras: atras.length, adelante: adelante.length } },

    /** Quita los pasos de una cosa (al borrarla o al recargarla tras un conflicto). */
    olvidar(clave) {
      atras = atras.filter((p) => p.clave !== clave)
      adelante = adelante.filter((p) => p.clave !== clave)
      avisar()
    },

    /** Lo vacía todo (después de «Descartar cambios»: no se puede volver a lo descartado). */
    vaciar() {
      atras = []
      adelante = []
      avisar()
    },

    suscribir(fn) { oyentes.add(fn); return () => oyentes.delete(fn) },
  }
}

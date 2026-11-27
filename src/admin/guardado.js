// Guardado automático del panel (especificación §3.0). JavaScript puro, sin
// React: lo usan el editor de página y el de bloques, y se prueba sin
// navegador (tests/web/guardado.test.js).
//
// Un «guardador» se encarga de UNA cosa que se guarda con su versión: una
// sección, un bloque global o los ajustes de una página.
//  - Cada cambio reinicia la espera: se guarda 1,5 s después del último
//    («Guardando…» → «Guardado»). Ocultar o mostrar se guarda al momento.
//  - Nunca hay dos guardados a la vez de lo mismo: si se cambia algo mientras
//    se guarda, se espera a la respuesta y se guarda otra vez con la versión
//    nueva (el updated_at que devuelve la API).
//  - 409 (otra persona lo ha cambiado): se para; lo escrito se conserva en
//    pantalla y no se vuelve a intentar hasta que se pulse «Recargar».
//  - 400 (un campo no vale): se espera al siguiente cambio para volver a intentarlo.
//  - Sin conexión o error del servidor: «No se ha guardado · Reintentar». También
//    se vuelve a intentar con el siguiente cambio.
//  - Lo que devuelve la API NO sustituye a lo que hay en pantalla (si se
//    sigue escribiendo, no se pierde nada): solo se toma la versión nueva.

export const ESPERA_GUARDADO = 1500

/**
 * Fases:
 *  - 'guardado'    nada pendiente (si nunca se ha guardado, guardadoEn es null)
 *  - 'pendiente'   hay cambios y se está esperando a que se deje de escribir
 *  - 'guardando'   petición en marcha
 *  - 'invalido'    la API ha rechazado un campo (400); se espera a otro cambio
 *  - 'error'       sin conexión o error del servidor; «Reintentar»
 *  - 'conflicto'   otra persona lo ha cambiado (409); se para hasta «Recargar»
 *  - 'recargando'  se ha pulsado «Recargar» y se espera a los datos nuevos
 */
export const FASES = ['guardado', 'pendiente', 'guardando', 'invalido', 'error', 'conflicto', 'recargando']

const PARADO = new Set(['conflicto', 'recargando'])

/**
 * Las claves de primer nivel de `valor` que han cambiado respecto a `base`
 * (para enviar solo lo que cambia: { hidden } al ocultar, { content } al escribir…).
 */
export function cambiosArriba(base = {}, valor = {}) {
  const r = {}
  for (const k of Object.keys(valor)) {
    if (JSON.stringify(valor[k]) !== JSON.stringify(base?.[k])) r[k] = valor[k]
  }
  return r
}

/**
 * @param {object} o
 * @param {any} o.valor              valor inicial (el que está guardado)
 * @param {string|null} o.version    updated_at leído
 * @param {(valor: any, version: string|null, base: any) => Promise<{ version: string|null, respuesta?: any }>} o.guardar
 * @param {number} [o.espera]        ms tras el último cambio (1500)
 * @param {(respuesta: any) => void} [o.alGuardar]   tras cada guardado correcto
 * @param {{ poner: Function, quitar: Function }} [o.reloj]   temporizador (pruebas)
 * @param {() => number} [o.ahora]
 */
export function crearGuardador({ valor, version, guardar, espera = ESPERA_GUARDADO, alGuardar, reloj, ahora = () => Date.now() }) {
  const poner = reloj?.poner ?? ((fn, ms) => setTimeout(fn, ms))
  const quitar = reloj?.quitar ?? ((t) => clearTimeout(t))

  let actual = valor
  let base = valor
  let ver = version ?? null
  let sucio = false
  let temporizador = null
  let enVuelo = null
  let fase = 'guardado'
  let error = null
  let guardadoEn = null
  const oyentes = new Set()

  const avisar = () => { for (const f of [...oyentes]) f() }
  const fijarFase = (f, e = null) => { fase = f; error = e; avisar() }
  const cancelar = () => { if (temporizador !== null) { quitar(temporizador); temporizador = null } }

  function programar(ms) {
    cancelar()
    temporizador = poner(() => { temporizador = null; enviar() }, ms)
    if (!enVuelo) fijarFase('pendiente')
    else avisar()
  }

  function enviar() {
    if (enVuelo) return enVuelo
    if (!sucio || PARADO.has(fase)) return Promise.resolve()
    cancelar()
    const enviado = actual
    sucio = false
    fijarFase('guardando')
    enVuelo = Promise.resolve()
      .then(() => guardar(enviado, ver, base))
      .then(
        (r) => {
          ver = r?.version ?? ver
          base = enviado
          guardadoEn = ahora()
          enVuelo = null
          try { alGuardar?.(r?.respuesta) } catch { /* lo que haga la pantalla no para el guardado */ }
          if (sucio) {
            // Cambios durante el guardado: si ya no se está esperando a que se
            // deje de escribir, se guardan ya con la versión nueva.
            if (temporizador === null) return enviar()
            fijarFase('pendiente')
          } else fijarFase('guardado')
          return undefined
        },
        (e) => {
          enVuelo = null
          sucio = true
          cancelar()
          if (e?.tipo === 'conflicto') fijarFase('conflicto', e)
          else if (e?.tipo === 'validacion') fijarFase('invalido', e)
          else fijarFase('error', e)
        },
      )
    return enVuelo
  }

  return {
    get valor() { return actual },
    get version() { return ver },
    get estado() { return { fase, error, guardadoEn, sucio: sucio || Boolean(enVuelo) } },
    get pendiente() { return sucio || Boolean(enVuelo) },

    /** Un cambio hecho en pantalla. `inmediato`: sin esperar (ocultar o mostrar). */
    cambiar(v, { inmediato = false } = {}) {
      actual = v
      if (JSON.stringify(v) === JSON.stringify(base) && !enVuelo) {
        // Se ha vuelto exactamente a lo guardado (p. ej. deshaciendo): nada que guardar.
        sucio = false
        cancelar()
        if (!PARADO.has(fase)) fijarFase('guardado')
        else avisar()
        return
      }
      sucio = true
      if (PARADO.has(fase)) { avisar(); return }
      programar(inmediato ? 0 : espera)
    },

    /** Guarda ya lo pendiente (al salir de la pantalla o antes de ordenar o borrar). */
    async ya() {
      cancelar()
      for (let i = 0; i < 5; i++) {
        if (enVuelo) await enVuelo
        if (!sucio || PARADO.has(fase) || fase === 'invalido' || fase === 'error') break
        await enviar()
      }
      return fase
    },

    /** «Reintentar» después de un error de conexión o del servidor. */
    reintentar() {
      if (PARADO.has(fase)) return Promise.resolve()
      return enviar()
    },

    /** «Recargar» después de un 409: se descarta lo de pantalla al llegar los datos nuevos. */
    recargar() {
      cancelar()
      fijarFase('recargando', null)
    },

    /** Datos nuevos de la API (al recargar la pantalla). */
    sincronizar({ valor: v, version: nv }) {
      if (fase === 'recargando') {
        actual = v; base = v; ver = nv ?? null; sucio = false
        fijarFase('guardado')
        return true
      }
      if ((nv ?? null) === ver) return false
      // Otra persona lo ha cambiado. Si aquí no hay nada pendiente, se toma lo
      // suyo; si lo hay, el próximo guardado dará el aviso de conflicto.
      if (!sucio && !enVuelo && !PARADO.has(fase)) {
        actual = v; base = v; ver = nv ?? null
        avisar()
        return true
      }
      return false
    },

    /** La versión ha cambiado por otra escritura propia (p. ej. cambiar la página madre). */
    fijarVersion(nv) { ver = nv ?? null },

    suscribir(fn) { oyentes.add(fn); return () => oyentes.delete(fn) },

    /** Para el temporizador (sin guardar). */
    parar() { cancelar(); oyentes.clear() },
  }
}

/**
 * El estado de varios guardadores juntos, para el aviso de la cabecera:
 * conflicto > error > inválido > guardando > guardado.
 * @returns {{ fase: 'nada'|'guardado'|'guardando'|'invalido'|'error'|'conflicto', guardadoEn: number|null }}
 */
export function estadoConjunto(guardadores) {
  const lista = [...guardadores]
  const fases = new Set(lista.map((g) => g.estado.fase))
  const guardadoEn = Math.max(0, ...lista.map((g) => g.estado.guardadoEn ?? 0)) || null
  if (fases.has('conflicto') || fases.has('recargando')) return { fase: 'conflicto', guardadoEn }
  if (fases.has('error')) return { fase: 'error', guardadoEn }
  if (fases.has('invalido')) return { fase: 'invalido', guardadoEn }
  if (fases.has('guardando') || fases.has('pendiente')) return { fase: 'guardando', guardadoEn }
  return { fase: guardadoEn ? 'guardado' : 'nada', guardadoEn }
}

// Piezas comunes de las pantallas del panel.
import { useCallback, useEffect, useRef, useState } from 'react'
import { usePanel } from '../contexto.js'
import { textoConflicto } from '../api.js'
import Modal from './Modal.jsx'
import { BotonAyuda } from './Ayuda.jsx'
import { ayudaDe } from '../manual/indice.js'
import { PANTALLAS } from '../rutas.js'

/**
 * Carga una o varias rutas de la API.
 * @param {string|string[]|null} rutas  null: no cargar todavía
 * @returns {{ datos: any, error: Error|null, cargando: boolean, recargar: () => void, setDatos: Function }}
 */
export function useCarga(rutas) {
  const { cliente } = usePanel()
  const clave = rutas === null ? null : JSON.stringify(rutas)
  const [vuelta, setVuelta] = useState(0)
  const [s, setS] = useState({ datos: null, error: null, cargando: rutas !== null })
  useEffect(() => {
    if (clave === null) return undefined
    let vivo = true
    const lista = JSON.parse(clave)
    setS((x) => ({ ...x, cargando: true, error: null }))
    const pedir = Array.isArray(lista) ? Promise.all(lista.map((r) => cliente.get(r))) : cliente.get(lista)
    pedir.then(
      (datos) => { if (vivo) setS({ datos, error: null, cargando: false }) },
      (error) => { if (vivo) setS({ datos: null, error, cargando: false }) },
    )
    return () => { vivo = false }
  }, [clave, vuelta, cliente])
  const recargar = useCallback(() => setVuelta((v) => v + 1), [])
  const setDatos = useCallback((f) => setS((x) => ({ ...x, datos: typeof f === 'function' ? f(x.datos) : f })), [])
  return { ...s, recargar, setDatos }
}

/**
 * Ejecuta acciones (guardar, borrar…) con su estado: ocupado, error y aviso «Guardado».
 */
export function useAccion() {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState(null)
  const [hecho, setHecho] = useState(null)
  const temporizador = useRef(null)
  useEffect(() => () => clearTimeout(temporizador.current), [])
  const ejecutar = useCallback(async (fn, textoHecho = 'Guardado') => {
    setOcupado(true)
    setError(null)
    setHecho(null)
    try {
      const r = await fn()
      setHecho(textoHecho)
      clearTimeout(temporizador.current)
      temporizador.current = setTimeout(() => setHecho(null), 4000)
      return r
    } catch (e) {
      setError(e)
      return undefined
    } finally {
      setOcupado(false)
    }
  }, [])
  return { ocupado, error, hecho, ejecutar, limpiar: () => { setError(null); setHecho(null) } }
}

/**
 * Título de la pantalla (recibe el foco al cambiar de pantalla, para lectores de pantalla).
 * Lleva el botón «?» con el apartado del manual de la pantalla en la que se está
 * (manual/indice.js); `ayuda` lo cambia (por ejemplo, el editor del menú o del pie).
 */
export function Cabecera({ titulo, descripcion, acciones, antes, ayuda }) {
  const { ruta } = usePanel()
  const apartado = ayuda === undefined ? ayudaDe(ruta) : ayuda
  // Para el lector de pantalla, el nombre de la pantalla del menú («Ayuda: Inicio», no «Ayuda: Hola, Silvana»).
  const nombre = PANTALLAS[ruta?.pantalla]?.titulo ?? (typeof titulo === 'string' ? titulo : undefined)
  return (
    <header className="op-cabecera">
      {antes ? <div className="op-cabecera__antes">{antes}</div> : null}
      <div className="op-cabecera__fila">
        <h1 className="op-cabecera__titulo" tabIndex={-1} data-titulo-pantalla>{titulo}</h1>
        {acciones || apartado ? (
          <div className="op-cabecera__acciones">{acciones}{apartado ? <BotonAyuda apartado={apartado} nombre={nombre} /> : null}</div>
        ) : null}
      </div>
      {descripcion ? <p className="op-cabecera__descripcion">{descripcion}</p> : null}
    </header>
  )
}

export function Cargando({ texto = 'Cargando…' }) {
  return <p className="op-cargando" role="status">{texto}</p>
}

/** Enlace interno del panel (sin recargar la página). */
export function Enlace({ a, children, className, ...resto }) {
  const { navegar } = usePanel()
  return (
    <a
      href={a}
      className={className}
      onClick={(e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        navegar(a)
      }}
      {...resto}
    >
      {children}
    </a>
  )
}

/**
 * Hueco de algo que todavía no existe. Dice «Todavía no está disponible», sin hablar
 * de fases (decisión 25); `fase` queda solo como nota para el código.
 */
// eslint-disable-next-line no-unused-vars
export function Hueco({ fase, titulo, children }) {
  return (
    <div className="op-hueco" role="note">
      <p className="op-hueco__fase">Todavía no está disponible</p>
      {titulo ? <p className="op-hueco__titulo">{titulo}</p> : null}
      {children ? <div className="op-hueco__texto">{children}</div> : null}
    </div>
  )
}

export function Insignia({ tono = 'neutro', children, titulo }) {
  return <span className={`op-insignia op-insignia--${tono}`} title={titulo}>{children}</span>
}

/**
 * Aviso de un error de la API, con lo que se puede hacer:
 * - conflicto (409): «Mireia ha cambiado esto. Recargar»
 * - validación (400): el mensaje (los errores por campo se ven junto a cada campo)
 * - lo demás: el mensaje y «Reintentar»
 */
export function AvisoError({ error, alRecargar, alReintentar, queEs }) {
  const { nombres, yo } = usePanel()
  if (!error) return null
  if (error.tipo === 'conflicto') {
    return (
      <div className="op-aviso op-aviso--ambar" role="alert">
        <p>
          {textoConflicto(error, { nombres, yo: yo?.email, que: queEs })}{' '}
          {queEs ? 'Lo que has cambiado después no se ha guardado: al recargar verás su versión. ' : null}
          {alRecargar ? null : 'Recarga la página para ver los cambios.'}
        </p>
        {alRecargar ? <button type="button" className="op-boton" onClick={alRecargar}>Recargar</button> : null}
      </div>
    )
  }
  const tono = error.tipo === 'validacion' || error.tipo === 'rechazo' ? 'ambar' : 'rojo'
  return (
    <div className={`op-aviso op-aviso--${tono}`} role="alert">
      <p>{error.message || 'Se ha producido un error.'}</p>
      {alReintentar && !['validacion', 'rechazo'].includes(error.tipo) ? <button type="button" className="op-boton" onClick={alReintentar}>Reintentar</button> : null}
    </div>
  )
}

/** Error al cargar una pantalla. */
export function ErrorCarga({ error, alReintentar }) {
  return <AvisoError error={error} alReintentar={alReintentar} />
}

/** «Guardado» y similares (anunciado por lectores de pantalla). */
export function Hecho({ texto }) {
  return <span className="op-hecho" role="status" aria-live="polite">{texto ? `✓ ${texto}` : ''}</span>
}

/** Ventana de confirmación (borrar, apagar un idioma…). */
export function Confirmar({ titulo, children, textoBoton = 'Confirmar', peligro = false, alConfirmar, alCerrar, ocupado = false, error }) {
  return (
    <Modal
      titulo={titulo}
      alCerrar={alCerrar}
      pie={(
        <>
          <button type="button" className="op-boton" onClick={alCerrar}>Cancelar</button>
          <button type="button" className={`op-boton ${peligro ? 'op-boton--peligro' : 'op-boton--principal'}`} onClick={alConfirmar} disabled={ocupado} data-autofoco>
            {ocupado ? 'Un momento…' : textoBoton}
          </button>
        </>
      )}
    >
      {children}
      <AvisoError error={error} />
    </Modal>
  )
}

/** Tarjeta / bloque de contenido de una pantalla. */
export function Panel({ titulo, children, acciones, id }) {
  return (
    <section className="op-tarjeta" aria-labelledby={titulo && id ? id : undefined}>
      {titulo ? (
        <div className="op-tarjeta__cabecera">
          <h2 className="op-tarjeta__titulo" id={id}>{titulo}</h2>
          {acciones ? <div className="op-tarjeta__acciones">{acciones}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  )
}

/** Lista vacía. */
export function Vacio({ children }) {
  return <p className="op-vacio">{children}</p>
}

/** Páginas y medios para los selectores de los formularios (enlaces, imágenes…). */
export function useReferencias() {
  const r = useCarga(['/paginas', '/media'])
  const { setDatos, recargar } = r
  // Una imagen recién subida desde «Cambiar imagen» entra en la lista sin recargar.
  const anadirMedio = useCallback((medio) => setDatos((d) => {
    if (!d || !medio?.id) return d
    const [paginas, media] = d
    return [paginas, { ...media, medios: [medio, ...(media?.medios ?? []).filter((m) => m.id !== medio.id)] }]
  }), [setDatos])
  return {
    referencias: { paginas: r.datos?.[0]?.paginas ?? [], medios: r.datos?.[1]?.medios ?? [], anadirMedio, recargarMedios: recargar },
    cargando: r.cargando,
    error: r.error,
    recargar: r.recargar,
  }
}

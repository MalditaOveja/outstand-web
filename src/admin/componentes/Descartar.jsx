// «Descartar cambios de esta página» en el editor (especificación §7.3;
// decisión 28; tablero L, 1, 2 y 4).
//
// - useDescartable: pregunta a la API si la página se puede descartar (está en
//   la web, la versión publicada tiene su copia y hay cambios) cada vez que
//   cambia lo guardado, con una pausa corta.
// - BotonDescartar: en la cabecera del editor, SOLO si se puede. No es rojo
//   (lo rojo es la confirmación). Mientras algo se está guardando, apagado y
//   dice por qué.
// - VentanaDescartar: la confirmación en rojo, con lo que se pierde sección por
//   sección y los Ajustes de la página, «No se puede deshacer» y el foco en
//   Cancelar (reglas B.2: Tab no sale, Escape cierra y el foco vuelve).
// - AvisoDescartado: «Cambios descartados: «Stands» está como en la web.»
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { usePanel } from '../contexto.js'
import Modal from './Modal.jsx'
import { AvisoError } from './comun.jsx'
import { Icono } from './Iconos.jsx'
import { fechaCorta } from '../formato.js'
import { frasesPerdidas } from '../../shared/descartar.js'

/** Pausa antes de volver a preguntar (lo guardado cambia a menudo mientras se escribe). */
export const PAUSA_DESCARTABLE = 600

/**
 * ¿Se puede descartar? { disponible, perdidas, publicacion, huella } o null mientras no se sabe.
 * @param {string} id      la página
 * @param {unknown} firma  lo guardado (cuando cambia, se vuelve a preguntar)
 * @param {boolean} quieto  nada pendiente de guardar
 */
export function useDescartable(id, firma, quieto) {
  const { cliente, estado } = usePanel()
  const [datos, setDatos] = useState(null)
  const [vuelta, setVuelta] = useState(0)
  const publicada = estado?.publicado?.id ?? null
  useEffect(() => {
    if (!quieto) return undefined
    let vivo = true
    const t = setTimeout(() => {
      cliente.get(`/paginas/${id}/descartar`).then((r) => { if (vivo) setDatos(r) }, () => { if (vivo) setDatos(null) })
    }, PAUSA_DESCARTABLE)
    return () => { vivo = false; clearTimeout(t) }
  }, [cliente, id, firma, quieto, publicada, vuelta])
  const recargar = useCallback(() => setVuelta((v) => v + 1), [])
  return { datos, recargar, limpiar: () => setDatos(null) }
}

/** El botón de la cabecera (tablero L, 1). */
export function BotonDescartar({ guardando, alPulsar }) {
  const id = useId()
  return (
    <>
      <button type="button" className="op-boton op-descartar" aria-haspopup="dialog" onClick={alPulsar} disabled={guardando}
        aria-describedby={guardando ? id : undefined}>
        <Icono nombre="restablecer" tam={18} />Descartar cambios
      </button>
      {guardando ? <span id={id} className="op-oculto">Espera a que se guarde lo último que has cambiado.</span> : null}
    </>
  )
}

/**
 * La confirmación (tablero L, 2). Lee otra vez qué se perdería al abrirse (por
 * si ha cambiado algo) y manda su «huella»: si alguien cambia la página
 * mientras tanto, la API responde 409 y la ventana lo dice.
 */
export function VentanaDescartar({ pagina, alCerrar, alDescartar }) {
  const { cliente } = usePanel()
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [vuelta, setVuelta] = useState(0)

  useEffect(() => {
    let vivo = true
    setError(null)
    cliente.get(`/paginas/${pagina.id}/descartar`).then((r) => { if (vivo) setDatos(r) }, (e) => { if (vivo) setError(e) })
    return () => { vivo = false }
  }, [cliente, pagina.id, vuelta])

  const confirmar = async () => {
    setOcupado(true)
    setError(null)
    try {
      const r = await cliente.post(`/paginas/${pagina.id}/descartar`, { huella: datos.huella })
      alDescartar(r)
    } catch (e) {
      setError(e)
      setOcupado(false)
    }
  }

  const nombre = pagina.internal_name
  const v = datos?.publicacion
  const frases = datos?.disponible ? frasesPerdidas(datos.perdidas) : []
  const listo = Boolean(datos?.disponible) && !ocupado
  return (
    <Modal
      titulo={`¿Descartar los cambios de «${nombre}»?`}
      subtitulo={v ? `La página vuelve a estar como en la web (versión ${v.id}, ${fechaCorta(v.fecha, { conDe: true })}).` : 'La página vuelve a estar como en la web.'}
      alCerrar={alCerrar}
      role="alertdialog"
      className="op-modal op-modal--normal op-descartar__ventana"
      pie={(
        <>
          <button type="button" className="op-boton" onClick={alCerrar} data-autofoco>Cancelar</button>
          <button type="button" className="op-boton op-boton--peligro" onClick={confirmar} disabled={!listo}
            aria-describedby={!listo && !ocupado ? 'op-descartar-espera' : undefined}>
            {ocupado ? 'Descartando…' : 'Descartar los cambios'}
          </button>
          {!listo && !ocupado ? <span id="op-descartar-espera" className="op-oculto">{datos && !datos.disponible ? datos.mensaje : 'Un momento: se está comprobando qué se pierde.'}</span> : null}
        </>
      )}
    >
      {!datos && !error ? <p className="op-ayuda" role="status">Comprobando qué se pierde…</p> : null}
      {datos?.disponible ? (
        <div>
          <p className="op-descartar__titulo">Se pierde:</p>
          <ul className="op-descartar__lista">
            {frases.map((f) => <li key={f}>{f}</li>)}
          </ul>
        </div>
      ) : null}
      {datos && !datos.disponible ? <p className="op-aviso op-aviso--ambar">{datos.mensaje}</p> : null}
      <div className="op-descartar__aviso">
        <span className="op-descartar__icono" aria-hidden="true"><Icono nombre="aviso" tam={20} /></span>
        <p><strong>No se puede deshacer.</strong> Las demás páginas, los bloques globales y las fotos no cambian.</p>
      </div>
      <AvisoError error={error} queEs="esta página" alRecargar={error?.tipo === 'conflicto' ? () => setVuelta((x) => x + 1) : undefined} />
    </Modal>
  )
}

/** «Cambios descartados: «Stands» está como en la web.» (tablero L, 4). Se va sola a los 10 s. */
export function AvisoDescartado({ nombre, alCerrar }) {
  const cerrar = useRef(alCerrar)
  cerrar.current = alCerrar
  useEffect(() => {
    const t = setTimeout(() => cerrar.current?.(), 10_000)
    return () => clearTimeout(t)
  }, [])
  return (
    <div className="op-descartado" role="status">
      <span className="op-descartado__ok" aria-hidden="true"><Icono nombre="ok" tam={20} /></span>
      <p>Cambios descartados: «{nombre}» está como en la web.</p>
      <button type="button" className="op-boton op-boton--icono op-descartado__cerrar" onClick={alCerrar} aria-label="Cerrar el aviso">✕</button>
    </div>
  )
}

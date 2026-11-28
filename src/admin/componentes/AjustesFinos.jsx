// Ajustes finos en el panel (decisiones 18 y 19, maqueta del editor, tableros 1 y 2).
//
// - useAjustesFinos(): el estado de una pantalla (editor de página o de bloque):
//   interruptor, elemento elegido, Escritorio | Móvil (va con el ancho de la
//   vista previa: la tableta escala desde el escritorio), lo que se arrastra y
//   los avisos. Cada cambio pasa por el guardado automático y el deshacer de la
//   pantalla: soltar un asa es un paso; las flechas seguidas, un solo paso.
// - <PestanaFinos>: la tercera pestaña del formulario de la sección, con la
//   cifra de cada asa. Es el camino con el teclado.
// - <CapaFinos>: la selección en azul sobre la vista previa (recuadro, nombre,
//   asas de 44 px, zonas de aire con sus px y topes en ámbar). La dibuja
//   VistaEnVivo.jsx con las medidas de la página real.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  elementosParaPanel, fijarFinos, restablecerFinos, tieneAjustes, valoresActuales, pasoFlecha, arrastrarAsa,
  etiquetaCambio, textoValor, nombreCorto, dispositivoDeAncho, claseDelElemento, unidad,
  LIMITES, NOMBRES, PROPORCIONES, NOMBRE_DISPOSITIVO, PAUSA_FLECHAS, PASO, PASO_GRANDE,
} from '../finos.js'
import { tieneFinos, validarFinos, conFinos } from '../../shared/finos.js'
import { pxDe } from '../vista-en-vivo.js'

const cx = (...c) => c.filter(Boolean).join(' ')
const DISPOSITIVO_TITULO = { escritorio: 'Escritorio', movil: 'Móvil' }

/**
 * @param {{
 *   seccionId: string|null,      la sección (o bloque) que se edita
 *   tipo: string|null,           su tipo (null: no tiene ajustes finos, p. ej. un bloque global en una página)
 *   design: object, content: object,
 *   cambiar: (design: object, o: { etiqueta: string, agrupar: boolean }) => void,
 *   historial: object,           el historial de la pantalla (para cortar las rachas de flechas)
 *   nombre: string,              «3. Texto» (para las etiquetas)
 *   ancho: string, setAncho: (a: string) => void,   el ancho de la vista previa
 *   idioma: string,
 * }} p
 */
export function useAjustesFinos({ seccionId, tipo, design = {}, content = {}, cambiar, historial, nombre = '', ancho, setAncho, idioma = 'es' }) {
  const [activo, setActivo] = useState(false)
  const [eleccion, setEleccion] = useState({ seccion: null, clave: null })
  const [temporal, setTemporal] = useState(null) // diseño mientras se arrastra un asa
  const [medidas, setMedidasEstado] = useState({})
  const [aviso, setAviso] = useState(null) // { texto, tope, t }
  const [pide, setPide] = useState(0) // pide abrir la pestaña «Ajustes finos»
  const dispositivo = dispositivoDeAncho(ancho)
  const disponible = Boolean(tipo && tieneFinos(tipo))

  // El diseño más reciente (las flechas seguidas no esperan a que se vuelva a dibujar).
  const designRef = useRef(design)
  const ultimoPropio = useRef(null)
  if (design !== ultimoPropio.current) { designRef.current = design; ultimoPropio.current = design }

  const elementos = useMemo(() => (disponible ? elementosParaPanel(tipo, content, idioma) : []), [disponible, tipo, content, idioma])
  const claveElegida = eleccion.seccion === seccionId ? eleccion.clave : null
  const elegido = claveElegida && claseDelElemento(tipo, claveElegida, content) ? elementos.find((e) => e.clave === claveElegida) ?? null : null

  const racha = useRef({ timer: null, activa: false })
  useEffect(() => () => clearTimeout(racha.current.timer), [])

  const anunciar = useCallback((texto, tope = false) => setAviso(texto ? { texto, tope, t: Date.now() } : null), [])
  useEffect(() => {
    if (!aviso) return undefined
    const t = setTimeout(() => setAviso(null), aviso.tope ? 6000 : 2500)
    return () => clearTimeout(t)
  }, [aviso])

  const elegir = useCallback((clave, seccion = seccionId, { abrir = true } = {}) => {
    setEleccion({ seccion, clave })
    setMedidasEstado({})
    if (abrir) setPide((n) => n + 1)
  }, [seccionId])

  const setMedidas = useCallback((m) => {
    setMedidasEstado((v) => (JSON.stringify(v) === JSON.stringify(m) ? v : m))
  }, [])

  /**
   * Aplica unos cambios al elemento elegido.
   * modo: 'paso' (soltar un asa, un botón: un paso de deshacer), 'flecha' (las
   * seguidas son un solo paso) o 'escribir' (como el resto de campos).
   */
  const aplicar = useCallback((cambios, { modo = 'paso', elemento = elegido, etiqueta } = {}) => {
    if (!elemento || !cambios) return
    const nuevo = fijarFinos(designRef.current, dispositivo, elemento.clave, cambios)
    designRef.current = nuevo
    const texto = etiqueta ?? etiquetaCambio(Object.keys(cambios), elemento.etiqueta, dispositivo)
    if (modo === 'flecha') {
      if (!racha.current.activa) historial?.cortar?.()
      racha.current.activa = true
      clearTimeout(racha.current.timer)
      racha.current.timer = setTimeout(() => { racha.current.activa = false; historial?.cortar?.() }, PAUSA_FLECHAS)
      cambiar(nuevo, { etiqueta: texto, agrupar: true })
    } else {
      cambiar(nuevo, { etiqueta: texto, agrupar: modo === 'escribir' })
    }
  }, [elegido, dispositivo, cambiar, historial])

  const previsualizar = useCallback((cambios) => {
    setTemporal(cambios && elegido ? fijarFinos(designRef.current, dispositivo, elegido.clave, cambios) : null)
  }, [elegido, dispositivo])

  const restablecer = useCallback(({ todo = false } = {}) => {
    if (todo) {
      if (!conFinos(designRef.current)) return
      const nuevo = restablecerFinos(designRef.current)
      designRef.current = nuevo
      cambiar(nuevo, { etiqueta: `Restablecer los ajustes finos de ${nombre || 'la sección'}`, agrupar: false })
      anunciar('Sección restablecida: vuelve al diseño automático.')
      return
    }
    if (!elegido || !tieneAjustes(designRef.current, dispositivo, elegido.clave)) return
    const nuevo = restablecerFinos(designRef.current, { elemento: elegido.clave, dispositivo })
    designRef.current = nuevo
    cambiar(nuevo, { etiqueta: `Restablecer «${nombreCorto(elegido.etiqueta)}» · ${NOMBRE_DISPOSITIVO[dispositivo]}`, agrupar: false })
    anunciar(`«${nombreCorto(elegido.etiqueta)}» restablecido en ${NOMBRE_DISPOSITIVO[dispositivo]}.`)
  }, [elegido, dispositivo, cambiar, nombre, anunciar])

  const alineacion = (designRef.current?.alineacion ?? design.alineacion) === 'izquierda' ? 'izquierda' : 'centrada'

  /** Una flecha (1 px; 10 px con Mayús). Devuelve true si la ha usado. */
  const flecha = useCallback((tecla, mayus = false) => {
    if (!elegido) return false
    const r = pasoFlecha({ tecla, mayus, design: designRef.current, dispositivo, elemento: elegido.clave, clase: elegido.clase, medidas, alineacion })
    if (r.cambios) {
      aplicar(r.cambios, { modo: 'flecha', etiqueta: `Mover «${nombreCorto(elegido.etiqueta)}» · ${NOMBRE_DISPOSITIVO[dispositivo]}` })
      const partes = Object.entries(r.cambios).filter(([p]) => p !== 'ancho').map(([p, v]) => textoValor(p, v))
      anunciar(r.mensaje ?? `${nombreCorto(elegido.etiqueta)}: ${partes.join(', ')}`, Boolean(r.tope))
    } else if (r.mensaje) anunciar(r.mensaje, true)
    return Boolean(r.cambios || r.mensaje)
  }, [elegido, dispositivo, medidas, alineacion, aplicar, anunciar])

  const errores = useMemo(() => {
    if (!disponible) return {}
    const r = validarFinos(tipo, designRef.current?.finos ?? design.finos, content, 'design.finos')
    return Object.fromEntries(r.errores.map((e) => [e.campo, e.mensaje]))
  }, [disponible, tipo, design, content])

  return {
    disponible, activo, setActivo, elementos, elegido, elegir, soltar: () => setEleccion({ seccion: seccionId, clave: null }),
    seccionId, tipo, design: temporal ?? design, guardado: design, temporal, content, dispositivo, ancho, setAncho,
    setDispositivo: (d) => setAncho(d === 'movil' ? 'movil' : 'escritorio'),
    medidas, setMedidas, aviso, anunciar, aplicar, previsualizar, restablecer, flecha, alineacion, pide, errores,
    u: unidad(dispositivo, pxDe(ancho)),
  }
}

/** Una cifra de la pestaña: número con su nombre, «automático» o «hereda» debajo y su error. */
function Cifra({ id, prop, finos, actual, error, compacta = false }) {
  const { dispositivo, elegido } = finos
  const [min, max] = LIMITES[dispositivo][prop]
  const propio = actual?.origen === 'propio'
  const [texto, setTexto] = useState(propio ? String(actual.valor) : '')
  useEffect(() => { setTexto(propio ? String(actual.valor) : '') }, [propio, actual?.valor, elegido?.clave, dispositivo])
  const nota = actual?.origen === 'heredado' ? `Hereda del escritorio: ${actual.valor} px`
    : actual?.origen === 'automatico' && prop !== 'mover_x' ? `Automático: ${actual.valor} px` : prop === 'mover_x' && !propio ? 'En su sitio' : ''
  const idNota = `${id}-nota`
  const idError = `${id}-error`
  return (
    <div className={cx('op-finos__cifra', compacta && 'op-finos__cifra--compacta')}>
      <label className="op-finos__etiqueta" htmlFor={id}>{NOMBRES[prop]}</label>
      <span className="op-finos__entrada">
        <input id={id} className="op-entrada op-finos__numero" type="number" inputMode="numeric" step={1} min={min} max={max}
          value={texto} placeholder={actual?.valor !== undefined ? String(actual.valor) : 'auto'}
          aria-invalid={error ? 'true' : undefined} aria-describedby={cx(nota && idNota, error && idError) || undefined}
          onChange={(e) => {
            const v = e.target.value
            setTexto(v)
            if (v === '') { finos.aplicar({ [prop]: null }, { modo: 'escribir' }); return }
            const n = Number(v)
            if (Number.isFinite(n)) finos.aplicar({ [prop]: Math.round(n) }, { modo: 'escribir' })
          }} />
        <span aria-hidden="true">px</span>
      </span>
      {nota ? <span className="op-finos__nota" id={idNota}>{nota}</span> : null}
      {error ? <span className="op-error-campo" id={idError} role="alert">{error}</span> : null}
    </div>
  )
}

/**
 * Tercera pestaña del formulario de la sección: elemento, Escritorio | Móvil,
 * las cifras de cada asa, mover con botones y restablecer.
 * @param {{ finos: object, porCampo?: Record<string,string> }} p
 */
export function PestanaFinos({ finos, porCampo = {} }) {
  const id = useId()
  const { elementos, elegido, dispositivo, design, medidas } = finos
  const actuales = elegido ? valoresActuales(design, dispositivo, elegido.clave, medidas) : {}
  const error = (prop) => {
    if (!elegido) return null
    const c = `design.finos.${dispositivo}.${elegido.clave}.${prop}`
    return porCampo[c] ?? finos.errores[c] ?? null
  }
  const props = elegido?.propiedades ?? []
  const conAjustes = elegido ? tieneAjustes(design, dispositivo, elegido.clave) : false
  const mover = (tecla, e) => finos.flecha(tecla, e?.shiftKey)

  return (
    <div className="op-finos">
      {!finos.activo ? (
        <p className="op-ayuda">Con «Ajustes finos» encendido en la vista previa, un clic elige un elemento y se ajusta con sus asas. Aquí se hace lo mismo con el teclado.</p>
      ) : null}
      <fieldset className="op-finos__grupo">
        <legend className="op-finos__etiqueta">Elemento</legend>
        <div className="op-finos__elementos">
          {elementos.map((e) => (
            <button key={e.clave} type="button" className={cx('op-boton op-finos__elemento', tieneAjustes(design, dispositivo, e.clave) && 'op-finos__elemento--ajustado')}
              aria-pressed={elegido?.clave === e.clave} onClick={() => finos.elegir(e.clave, undefined, { abrir: false })}>
              {e.etiqueta}{tieneAjustes(design, dispositivo, e.clave) ? <span className="op-oculto"> (con ajustes)</span> : null}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="op-finos__grupo">
        <legend className="op-finos__etiqueta">Se ajusta en</legend>
        <div className="op-finos__dispositivos" role="group" aria-label="Dispositivo">
          {['escritorio', 'movil'].map((d) => (
            <button key={d} type="button" className="op-finos__dispositivo" aria-pressed={dispositivo === d} onClick={() => finos.setDispositivo(d)}>
              {DISPOSITIVO_TITULO[d]}
            </button>
          ))}
        </div>
        <p className="op-ayuda">La tableta se ve proporcional al escritorio. El móvil usa la mitad del aire del escritorio hasta que lo cambies; anchos y movimientos a los lados no se heredan.</p>
      </fieldset>

      {elegido ? (
        <section className="op-finos__caja" aria-label={`Ajustes de «${nombreCorto(elegido.etiqueta)}» en ${NOMBRE_DISPOSITIVO[dispositivo]}`}>
          {props.includes('aire_arriba') ? <Cifra id={`${id}-at`} prop="aire_arriba" finos={finos} actual={actuales.aire_arriba} error={error('aire_arriba')} /> : null}
          <div className="op-finos__medio">
            <div className="op-finos__elegido" aria-hidden="true">
              <strong>{nombreCorto(elegido.etiqueta)}</strong>
              {props.includes('ancho') ? <span>ancho: {actuales.ancho?.origen === 'propio' ? `${actuales.ancho.valor} px` : 'automático'}</span> : null}
            </div>
            {props.includes('ancho') ? <Cifra id={`${id}-w`} prop="ancho" finos={finos} actual={actuales.ancho} error={error('ancho')} compacta /> : null}
            {props.includes('mover_x') ? <Cifra id={`${id}-x`} prop="mover_x" finos={finos} actual={actuales.mover_x} error={error('mover_x')} compacta /> : null}
          </div>
          {props.includes('aire_abajo') ? <Cifra id={`${id}-ab`} prop="aire_abajo" finos={finos} actual={actuales.aire_abajo} error={error('aire_abajo')} /> : null}
          {props.includes('alto') ? <Cifra id={`${id}-h`} prop="alto" finos={finos} actual={actuales.alto} error={error('alto')} /> : null}
          {props.includes('proporcion') ? (
            <fieldset className="op-finos__grupo">
              <legend className="op-finos__etiqueta">Proporción <span className="op-ayuda">(o el alto: nunca los dos)</span></legend>
              <div className="op-finos__proporciones">
                <button type="button" className="op-finos__proporcion" aria-pressed={!actuales.proporcion || actuales.proporcion.origen === 'automatico'}
                  onClick={() => finos.aplicar({ proporcion: null })}>Automática</button>
                {PROPORCIONES.map((p) => (
                  <button key={p} type="button" className="op-finos__proporcion" aria-pressed={actuales.proporcion?.valor === p && actuales.alto?.origen !== 'propio'}
                    onClick={() => finos.aplicar({ proporcion: p })}>{p}</button>
                ))}
              </div>
              {actuales.proporcion?.origen === 'heredado' ? <p className="op-finos__nota">Hereda del escritorio: {actuales.proporcion.valor}</p> : null}
              {error('proporcion') ? <p className="op-error-campo" role="alert">{error('proporcion')}</p> : null}
            </fieldset>
          ) : null}

          {props.includes('aire_arriba') ? (
            <fieldset className="op-finos__grupo">
              <legend className="op-finos__etiqueta">Mover</legend>
              <div className="op-finos__flechas">
                <button type="button" className="op-boton op-boton--icono op-finos__flecha op-finos__flecha--arriba" aria-label={`Subir ${PASO} px (con Mayús, ${PASO_GRANDE} px)`} onClick={(e) => mover('ArrowUp', e)}>↑</button>
                <button type="button" className="op-boton op-boton--icono op-finos__flecha op-finos__flecha--izquierda" aria-label={`A la izquierda ${PASO} px (con Mayús, ${PASO_GRANDE} px)`} disabled={!props.includes('mover_x')} onClick={(e) => mover('ArrowLeft', e)}>←</button>
                <button type="button" className="op-boton op-boton--icono op-finos__flecha op-finos__flecha--abajo" aria-label={`Bajar ${PASO} px (con Mayús, ${PASO_GRANDE} px)`} onClick={(e) => mover('ArrowDown', e)}>↓</button>
                <button type="button" className="op-boton op-boton--icono op-finos__flecha op-finos__flecha--derecha" aria-label={`A la derecha ${PASO} px (con Mayús, ${PASO_GRANDE} px)`} disabled={!props.includes('mover_x')} onClick={(e) => mover('ArrowRight', e)}>→</button>
              </div>
              <p className="op-ayuda">Subir y bajar pasa aire de arriba a abajo; a los lados, solo dentro de su columna. En la vista previa, con el elemento elegido: <kbd>←↑↓→</kbd> 1 px, <kbd>Mayús</kbd> + flechas 10 px, <kbd>Esc</kbd> lo suelta.</p>
            </fieldset>
          ) : null}

          <div className="op-finos__restablecer">
            <button type="button" className="op-boton" disabled={!conAjustes} onClick={() => finos.restablecer()}>
              ↺ Restablecer «{nombreCorto(elegido.etiqueta)}» · {NOMBRE_DISPOSITIVO[dispositivo]}
            </button>
            <button type="button" className="op-boton" disabled={!conFinos(design)} onClick={() => finos.restablecer({ todo: true })}>Restablecer toda la sección</button>
          </div>
        </section>
      ) : <p className="op-ayuda">Elige un elemento aquí arriba o con un clic en la vista previa.</p>}
      {/* Lo anuncia la vista previa (role="status"); aquí solo se ve. */}
      <p className={cx('op-finos__aviso', finos.aviso?.tope && 'op-finos__aviso--tope')}>{finos.aviso?.texto ?? ''}</p>
    </div>
  )
}

/** Aviso, en la pestaña Diseño, de que los ajustes finos mandan sobre la proporción o la altura. */
export function NotaFinosDiseno({ design }) {
  const hay = ['escritorio', 'movil'].some((d) => Object.values(design?.finos?.[d] ?? {}).some((v) => v && (v.alto !== undefined || v.proporcion !== undefined)))
  if (!hay) return null
  return <p className="op-aviso op-aviso--ambar">Esta sección tiene el tamaño de una imagen ajustado en «Ajustes finos»: manda sobre «Proporción» y «Altura». Para volver a estas opciones, restablécelo allí.</p>
}

/**
 * Selección sobre la vista previa (la dibuja VistaEnVivo con las medidas reales).
 * @param {{
 *   finos: object,
 *   sel: null | { arriba, izquierda, ancho, alto, mt, mb, imagen?: {arriba, izquierda, ancho, alto}, columna?: {izquierda, ancho} },
 *   encima: null | { arriba, izquierda, ancho, alto, etiqueta },
 *   escala: number,
 *   nombreSeccion: string,
 * }} p   Todas las medidas en px de la pantalla (ya escaladas), relativas a la vista previa.
 */
export function CapaFinos({ finos, sel, encima, escala, nombreSeccion }) {
  const [arrastre, setArrastre] = useState(null) // { asa, x, y, inicio, cambios, tope, mensaje }
  const { elegido, dispositivo } = finos
  const clase = elegido?.clase
  const props = elegido?.propiedades ?? []
  const aire = props.includes('aire_arriba')
  const conAncho = props.includes('ancho')
  const conAlto = props.includes('alto')

  const empezar = (asa) => (e) => {
    if (e.button !== 0 || !elegido) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const inicio = valoresActuales(finos.guardado, dispositivo, elegido.clave, finos.medidas)
    setArrastre({ asa, x: e.clientX, y: e.clientY, inicio, cambios: null, tope: null, mensaje: null })
  }
  const mover = (e) => {
    if (!arrastre) return
    const r = arrastrarAsa({
      asa: arrastre.asa, inicio: arrastre.inicio, dx: e.clientX - arrastre.x, dy: e.clientY - arrastre.y,
      escala, u: finos.u, dispositivo, medidas: finos.medidas, alineacion: finos.alineacion,
    })
    setArrastre((a) => ({ ...a, ...r }))
    finos.previsualizar(r.cambios)
  }
  const soltar = () => {
    if (!arrastre) return
    const { cambios, mensaje, tope } = arrastre
    setArrastre(null)
    finos.previsualizar(null)
    if (cambios) {
      finos.aplicar(cambios)
      const partes = Object.entries(cambios).map(([p, v]) => textoValor(p, v))
      finos.anunciar(mensaje ?? `${nombreCorto(elegido.etiqueta)}: ${partes.join(', ')}`, Boolean(tope))
    }
  }

  if (!sel || !elegido) {
    return encima ? <Encima encima={encima} /> : null
  }
  const v = valoresActuales(finos.design, dispositivo, elegido.clave, finos.medidas)
  const mt = sel.mt ?? 0
  const mb = sel.mb ?? 0
  const imagen = sel.imagen ?? sel
  const tope = arrastre?.tope
  const pill = (texto, estilo, clave) => <span key={clave} className="op-finos-capa__cifra" style={estilo}>{texto}</span>
  const etiquetaAsa = { arriba: 'aire_arriba', abajo: 'aire_abajo', izquierda: 'ancho', derecha: 'ancho', alto: 'alto' }

  return (
    <div className={cx('op-finos-capa', arrastre && 'op-finos-capa--arrastrando')} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
      {encima ? <Encima encima={encima} /> : null}
      {/* Zonas de aire (relleno en la sección, margen en los elementos), rayadas. */}
      {aire && mt > 0 ? (
        <div className={cx('op-finos-capa__aire', clase === 'seccion' && 'op-finos-capa__aire--dentro')} aria-hidden="true"
          style={clase === 'seccion' ? { top: sel.arriba, left: sel.izquierda, width: sel.ancho, height: mt } : { top: sel.arriba - mt, left: sel.izquierda, width: sel.ancho, height: mt }}>
          {mt >= 14 ? <span>{v.aire_arriba?.valor ?? 0} px</span> : null}
        </div>
      ) : null}
      {aire && mb > 0 ? (
        <div className={cx('op-finos-capa__aire', clase === 'seccion' && 'op-finos-capa__aire--dentro')} aria-hidden="true"
          style={clase === 'seccion' ? { top: sel.arriba + sel.alto - mb, left: sel.izquierda, width: sel.ancho, height: mb } : { top: sel.arriba + sel.alto, left: sel.izquierda, width: sel.ancho, height: mb }}>
          {mb >= 14 ? <span>{v.aire_abajo?.valor ?? 0} px</span> : null}
        </div>
      ) : null}
      {/* Las dos líneas de la columna: el ancho máximo y el hueco para moverlo. */}
      {conAncho && sel.columna && (arrastre?.asa === 'izquierda' || arrastre?.asa === 'derecha' || v.mover_x?.origen === 'propio') ? (
        <>
          <div className="op-finos-capa__guia" aria-hidden="true" style={{ top: sel.arriba - 16, left: sel.columna.izquierda, height: sel.alto + 32 }} />
          <div className="op-finos-capa__guia" aria-hidden="true" style={{ top: sel.arriba - 16, left: sel.columna.izquierda + sel.columna.ancho, height: sel.alto + 32 }} />
        </>
      ) : null}
      <div className={cx('op-finos-capa__sel', tope && 'op-finos-capa__sel--tope')} aria-hidden="true"
        style={{ top: sel.arriba, left: sel.izquierda, width: sel.ancho, height: sel.alto }}>
        <span className="op-finos-capa__nombre">{nombreCorto(elegido.etiqueta)} · {nombreSeccion}</span>
      </div>
      {tope ? (
        <div className="op-finos-capa__tope" aria-hidden="true"
          style={tope === 'izquierda' || tope === 'derecha' || tope === 'lados'
            ? { top: sel.arriba - 8, height: sel.alto + 16, left: tope === 'izquierda' ? sel.izquierda : sel.izquierda + sel.ancho, width: 0 }
            : { left: sel.izquierda - 8, width: sel.ancho + 16, top: tope === 'arriba' ? sel.arriba : tope === 'alto' ? imagen.arriba + imagen.alto : sel.arriba + sel.alto + (clase === 'seccion' ? 0 : mb), height: 0 }} />
      ) : null}
      {/* Asas: 44 × 44 px para el puntero; con el teclado, la pestaña «Ajustes finos». */}
      {aire ? <Asa nombre="arriba" titulo="Aire arriba" activa={arrastre?.asa === 'arriba'} onPointerDown={empezar('arriba')}
        style={{ top: sel.arriba, left: sel.izquierda + sel.ancho / 2 }} /> : null}
      {aire ? <Asa nombre="abajo" titulo="Aire abajo" activa={arrastre?.asa === 'abajo'} onPointerDown={empezar('abajo')}
        style={{ top: sel.arriba + sel.alto + (clase === 'seccion' ? 0 : mb), left: sel.izquierda + sel.ancho / 2 }} /> : null}
      {conAncho ? <Asa nombre="izquierda" titulo="Ancho" vertical activa={arrastre?.asa === 'izquierda'} onPointerDown={empezar('izquierda')}
        style={{ top: sel.arriba + sel.alto / 2, left: sel.izquierda }} /> : null}
      {conAncho ? <Asa nombre="derecha" titulo="Ancho" vertical activa={arrastre?.asa === 'derecha'} onPointerDown={empezar('derecha')}
        style={{ top: sel.arriba + sel.alto / 2, left: sel.izquierda + sel.ancho }} /> : null}
      {conAlto ? <Asa nombre="alto" titulo="Alto" esquina activa={arrastre?.asa === 'alto'} onPointerDown={empezar('alto')}
        style={{ top: imagen.arriba + imagen.alto, left: imagen.izquierda + imagen.ancho }} /> : null}
      {arrastre?.cambios ? pill(
        textoValor(etiquetaAsa[arrastre.asa], arrastre.cambios[etiquetaAsa[arrastre.asa]]),
        { top: arrastre.asa === 'arriba' ? sel.arriba - 34 : arrastre.asa === 'abajo' ? sel.arriba + sel.alto + mb + 8 : sel.arriba + sel.alto / 2 - 14, left: arrastre.asa === 'izquierda' ? sel.izquierda + 26 : arrastre.asa === 'derecha' ? sel.izquierda + sel.ancho - 26 : sel.izquierda + sel.ancho / 2 - 26, transform: arrastre.asa === 'izquierda' ? undefined : 'translateX(-100%)' },
        'cifra',
      ) : null}
      {arrastre?.mensaje ? <span className="op-finos-capa__mensaje" style={{ top: sel.arriba + sel.alto + mb + 40, left: sel.izquierda }}>{arrastre.mensaje}</span> : null}
      {/* Restablecer, fuera de la selección para no tapar nada: encima a la derecha (o debajo si no cabe). */}
      <div className="op-finos-capa__acciones" style={{ top: sel.arriba - (clase === 'seccion' ? 0 : mt) - 54 >= 0 ? sel.arriba - (clase === 'seccion' ? 0 : mt) - 54 : sel.arriba + sel.alto + (clase === 'seccion' ? 0 : mb) + 8, left: sel.izquierda + sel.ancho }}>
        <span className="op-finos-capa__dispositivo">{DISPOSITIVO_TITULO[dispositivo]}</span>
        <button type="button" className="op-boton op-boton--mini" disabled={!tieneAjustes(finos.guardado, dispositivo, elegido.clave)}
          onClick={() => finos.restablecer()}>↺ Restablecer<span className="op-oculto"> «{nombreCorto(elegido.etiqueta)}» en {NOMBRE_DISPOSITIVO[dispositivo]}</span></button>
      </div>
    </div>
  )
}

function Encima({ encima }) {
  return (
    <div className="op-finos-capa__encima" aria-hidden="true" style={{ top: encima.arriba, left: encima.izquierda, width: encima.ancho, height: encima.alto }}>
      {encima.etiqueta ? <span className="op-finos-capa__encima-nombre">{encima.etiqueta}</span> : null}
    </div>
  )
}

function Asa({ nombre, titulo, vertical = false, esquina = false, activa = false, style, onPointerDown }) {
  return (
    <span className={cx('op-finos-capa__asa', `op-finos-capa__asa--${nombre}`, vertical && 'op-finos-capa__asa--vertical', esquina && 'op-finos-capa__asa--esquina', activa && 'op-finos-capa__asa--activa')}
      style={style} title={titulo} aria-hidden="true" data-asa={nombre} onPointerDown={onPointerDown}>
      <span className="op-finos-capa__asa-marca" />
    </span>
  )
}

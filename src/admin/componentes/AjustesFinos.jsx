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
//   VistaEnVivo.jsx con las medidas de la página real. Sin botones flotantes:
//   Restablecer está en la pestaña, para no tapar la web.
// Fase 3, parte 5b: la pestaña es un esquema de caja (boceto aprobado el 28/11).
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  elementosParaPanel, fijarFinos, restablecerFinos, tieneAjustes, valoresActuales, pasoFlecha, arrastrarAsa,
  etiquetaCambio, textoValor, nombreCorto, dispositivoDeAncho, claseDelElemento, unidad, pasoCifra, topeCifra,
  NOMBRES, PROPORCIONES, NOMBRE_DISPOSITIVO, PAUSA_FLECHAS, PASO_GRANDE,
} from '../finos.js'
import { tieneFinos, validarFinos, conFinos } from '../../shared/finos.js'
import { pxDe } from '../vista-en-vivo.js'
import { Icono } from './Iconos.jsx'
import MenuAcciones from './MenuAcciones.jsx'
import { useSoloLectura, camposSoloLectura } from './SoloLectura.jsx'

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

  const restablecer = useCallback(({ todo = false, dispositivo: disp = dispositivo } = {}) => {
    if (todo) {
      if (!conFinos(designRef.current)) return
      const nuevo = restablecerFinos(designRef.current)
      designRef.current = nuevo
      cambiar(nuevo, { etiqueta: `Restablecer los ajustes finos de ${nombre || 'la sección'}`, agrupar: false })
      anunciar('Sección restablecida: vuelve al diseño automático.')
      return
    }
    if (!elegido || !tieneAjustes(designRef.current, disp, elegido.clave)) return
    const nuevo = restablecerFinos(designRef.current, { elemento: elegido.clave, dispositivo: disp })
    designRef.current = nuevo
    cambiar(nuevo, { etiqueta: `Restablecer «${nombreCorto(elegido.etiqueta)}» · ${NOMBRE_DISPOSITIVO[disp]}`, agrupar: false })
    anunciar(`«${nombreCorto(elegido.etiqueta)}» restablecido en ${NOMBRE_DISPOSITIVO[disp]}.`)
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

  /** − o + de una cifra de la pestaña (1 px; 10 px con Mayús). Las pulsaciones seguidas son un paso. */
  const paso = useCallback((prop, sentido, mayus = false) => {
    if (!elegido) return
    const r = pasoCifra({ prop, sentido, mayus, design: designRef.current, dispositivo, elemento: elegido.clave, clase: elegido.clase, medidas, alineacion })
    if (r.cambios) {
      aplicar(r.cambios, { modo: 'flecha', etiqueta: etiquetaCambio([prop], elegido.etiqueta, dispositivo) })
      anunciar(r.mensaje ?? `${nombreCorto(elegido.etiqueta)}: ${textoValor(prop, r.cambios[prop])}`, Boolean(r.tope))
    } else if (r.mensaje) anunciar(r.mensaje, true)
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
    medidas, setMedidas, aviso, anunciar, aplicar, previsualizar, restablecer, flecha, paso, alineacion, pide, errores,
    u: unidad(dispositivo, pxDe(ancho)),
  }
}

const MENOS = { aire_arriba: 'Menos aire arriba', aire_abajo: 'Menos aire abajo', ancho: 'Más estrecho', alto: 'Menos alto', mover_x: 'Mover a la izquierda' }
const MAS = { aire_arriba: 'Más aire arriba', aire_abajo: 'Más aire abajo', ancho: 'Más ancho', alto: 'Más alto', mover_x: 'Mover a la derecha' }

/**
 * Una cifra de la pestaña: su nombre, − y + (1 px; con Mayús, 10 px) y el
 * número, que también se escribe. Cuatro estados que se distinguen sin
 * depender del color: automático («auto» en cursiva, borde discontinuo),
 * propio (azul, con ✕ para volver a automático), heredado del escritorio
 * («hereda» escrito) y tope (ámbar, «tope» escrito y el botón que ya no hace
 * nada, apagado).
 */
function Cifra({ id, prop, finos, actual, error, tope }) {
  const { dispositivo, elegido } = finos
  // Solo lectura (turno de edición): la cifra se ve, sin − ni + ni ✕.
  const sl = useSoloLectura()
  const propio = actual?.origen === 'propio'
  const heredado = actual?.origen === 'heredado'
  const [texto, setTexto] = useState(propio ? String(actual.valor) : '')
  useEffect(() => { setTexto(propio ? String(actual.valor) : '') }, [propio, actual?.valor, elegido?.clave, dispositivo])
  const estado = tope ? 'tope' : propio ? 'propio' : heredado ? 'heredado' : 'auto'
  const nota = heredado ? `Hereda del escritorio: ${actual.valor} px`
    : actual?.origen === 'automatico' && prop !== 'mover_x' ? `Automático: ahora ${actual.valor} px` : prop === 'mover_x' && !propio ? 'En su sitio' : ''
  const idNota = `${id}-nota`
  const idError = `${id}-error`
  const lateral = prop === 'mover_x'
  return (
    <div className={cx('op-finos__cifra', `op-finos__cifra--${estado}`)}>
      <div className="op-finos__lab">
        <label className="op-finos__etiqueta" htmlFor={id}>{NOMBRES[prop]}</label>
        {heredado ? <span className="op-finos__estado">· hereda</span> : null}
        {tope ? <span className="op-finos__estado op-finos__estado--tope"><Icono nombre="aviso" tam={14} />tope</span> : null}
        {propio && !sl ? (
          <button type="button" className="op-finos__quitar" title={lateral ? 'Volver a su sitio' : 'Volver a automático'}
            aria-label={`${lateral ? 'Volver a su sitio' : 'Volver a automático'}: ${NOMBRES[prop]}`}
            onClick={() => finos.aplicar({ [prop]: null })}>
            <Icono nombre="cerrar" tam={12} />
          </button>
        ) : null}
      </div>
      <div className={cx('op-finos__stepper', sl && 'op-finos__stepper--lectura')}>
        {sl ? null : (
          <button type="button" className="op-finos__paso" aria-label={`${MENOS[prop]} (con Mayús, ${PASO_GRANDE} px)`} disabled={tope?.lado === 'min'}
            onClick={(e) => finos.paso(prop, -1, e.shiftKey)}>{lateral ? '←' : '−'}</button>
        )}
        <input id={id} className="op-finos__numero" type="text" inputMode="numeric" autoComplete="off" spellCheck={false}
          value={texto} placeholder={heredado ? String(actual.valor) : lateral ? '0' : 'auto'}
          aria-invalid={error ? 'true' : undefined} {...camposSoloLectura(sl, cx(nota && idNota, error && idError, tope && `${id}-tope`) || undefined)}
          onBlur={() => {
            if (sl) return
            // Un ancho escrito por encima de su columna se queda en la columna al salir del campo.
            const col = finos.medidas?.columna ? Math.floor(finos.medidas.columna) : 0
            if (prop === 'ancho' && propio && col && actual.valor > col && actual.valor <= 1440) finos.aplicar({ ancho: col })
          }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
            e.preventDefault()
            if (sl) { sl.avisar(); return }
            finos.paso(prop, e.key === 'ArrowUp' ? 1 : -1, e.shiftKey)
          }}
          onChange={(e) => {
            const v = e.target.value.trim().replace(/[^0-9-]/g, '')
            setTexto(v)
            if (v === '') { finos.aplicar({ [prop]: null }, { modo: 'escribir' }); return }
            if (v === '-') return
            const n = Number(v)
            if (Number.isFinite(n)) finos.aplicar({ [prop]: Math.round(n) }, { modo: 'escribir' })
          }} />
        {sl ? null : (
          <button type="button" className="op-finos__paso" aria-label={`${MAS[prop]} (con Mayús, ${PASO_GRANDE} px)`} disabled={tope?.lado === 'max'}
            onClick={(e) => finos.paso(prop, 1, e.shiftKey)}>{lateral ? '→' : '+'}</button>
        )}
      </div>
      {nota ? <span className="op-oculto" id={idNota}>{nota}</span> : null}
      {tope ? <span className="op-oculto" id={`${id}-tope`}>{tope.mensaje}</span> : null}
      {error ? <span className="op-error-campo" id={idError} role="alert">{error}</span> : null}
    </div>
  )
}

/** «Restablecer»: solo lo que existe. Con una sola cosa, un botón; con varias, un menú. */
function Restablecer({ finos }) {
  const { elegido, dispositivo, design } = finos
  if (!elegido) return null
  const corto = nombreCorto(elegido.etiqueta)
  const otro = dispositivo === 'movil' ? 'escritorio' : 'movil'
  const opciones = [
    ...(tieneAjustes(design, dispositivo, elegido.clave) ? [{ texto: `«${corto}» en ${NOMBRE_DISPOSITIVO[dispositivo]}`, alElegir: () => finos.restablecer() }] : []),
    ...(tieneAjustes(design, otro, elegido.clave) ? [{ texto: `«${corto}» en ${NOMBRE_DISPOSITIVO[otro]}`, alElegir: () => finos.restablecer({ dispositivo: otro }) }] : []),
  ]
  // «Toda la sección» solo si hay algo más que lo de arriba (si no, sería lo mismo).
  const total = ['escritorio', 'movil'].reduce((n, d) => n + Object.keys(design?.finos?.[d] ?? {}).filter((k) => tieneAjustes(design, d, k)).length, 0)
  if (conFinos(design) && total > opciones.length) opciones.push({ texto: 'Toda la sección', alElegir: () => finos.restablecer({ todo: true }), separar: true })
  if (!opciones.length) return null
  if (opciones.length === 1 && opciones[0].texto !== 'Toda la sección') {
    return (
      <button type="button" className="op-boton op-finos__restablecer" onClick={opciones[0].alElegir}>
        <Icono nombre="restablecer" tam={18} />Restablecer<span className="op-finos__restablecer-que">{opciones[0].texto}</span>
      </button>
    )
  }
  return (
    <MenuAcciones className="op-boton op-finos__restablecer" alinear="izquierda" etiqueta="Restablecer: elige qué vuelve al diseño automático"
      contenido={<><Icono nombre="restablecer" tam={18} />Restablecer<Icono nombre="desplegar" tam={16} /></>}
      opciones={opciones.map((o) => ({ ...o, icono: undefined }))} />
  )
}

/**
 * Tercera pestaña del formulario de la sección: un esquema de caja. El aire
 * va fuera de la caja (bandas de arriba y abajo); mover, el ancho, el alto y
 * la proporción, dentro. El dispositivo lo decide la barra de la vista previa
 * (aquí solo se dice): Escritorio y Tableta ajustan el escritorio; Móvil, el móvil.
 * @param {{ finos: object, porCampo?: Record<string,string> }} p
 */
export function PestanaFinos({ finos, porCampo = {} }) {
  const id = useId()
  const sl = useSoloLectura()
  const { elementos, elegido, dispositivo, design, medidas, alineacion } = finos
  const actuales = elegido ? valoresActuales(design, dispositivo, elegido.clave, medidas) : {}
  const error = (prop) => {
    if (!elegido) return null
    const c = `design.finos.${dispositivo}.${elegido.clave}.${prop}`
    return porCampo[c] ?? finos.errores[c] ?? null
  }
  const props = elegido?.propiedades ?? []
  const tope = (prop) => topeCifra({ prop, actual: actuales[prop], dispositivo, medidas, alineacion, ancho: actuales.ancho?.valor })
  const cifra = (prop) => (props.includes(prop)
    ? <Cifra id={`${id}-${prop}`} prop={prop} finos={finos} actual={actuales[prop]} error={error(prop)} tope={tope(prop)} />
    : null)
  const topes = elegido ? ['aire_arriba', 'mover_x', 'ancho', 'alto', 'aire_abajo'].filter((p) => props.includes(p)).map(tope).filter(Boolean) : []
  const heredaAlgo = dispositivo === 'movil' && Object.values(actuales).some((v) => v?.origen === 'heredado')
  const dentro = ['mover_x', 'ancho', 'alto'].some((p) => props.includes(p))
  const corto = elegido ? nombreCorto(elegido.etiqueta) : ''

  return (
    <div className="op-finos">
      <fieldset className="op-finos__grupo">
        <legend className="op-finos__etiqueta">Elemento</legend>
        <div className="op-finos__elementos">
          {elementos.map((e) => (
            <button key={e.clave} type="button" className={cx('op-finos__elemento', tieneAjustes(design, dispositivo, e.clave) && 'op-finos__elemento--ajustado')}
              aria-pressed={elegido?.clave === e.clave} onClick={() => finos.elegir(e.clave, undefined, { abrir: false })}>
              {e.etiqueta}{tieneAjustes(design, dispositivo, e.clave) ? <span className="op-oculto"> (con ajustes)</span> : null}
            </button>
          ))}
        </div>
      </fieldset>

      {elegido ? (
        <section className="op-finos__caja" aria-label={`Ajustes de «${corto}» en ${NOMBRE_DISPOSITIVO[dispositivo]}`}>
          <div className="op-finos__cab">
            <span className="op-finos__titulo">Caja de «{corto}»</span>
            <span className={cx('op-finos__dispositivo', dispositivo === 'movil' && 'op-finos__dispositivo--movil')}
              title="Lo decide el tamaño de la vista previa">
              <Icono nombre={dispositivo === 'movil' ? 'movil' : 'escritorio'} tam={14} />
              {DISPOSITIVO_TITULO[dispositivo]}{finos.ancho === 'tableta' ? ' · viendo la tableta' : ''}
            </span>
          </div>
          {props.includes('aire_arriba') ? <div className="op-finos__banda">{cifra('aire_arriba')}</div> : null}
          <div className="op-finos__elem">
            <span className="op-finos__elem-nombre" aria-hidden="true">{corto}</span>
            {props.includes('proporcion') ? (
              <fieldset className="op-finos__grupo op-finos__grupo--proporcion">
                <legend className="op-finos__etiqueta">Proporción</legend>
                {sl ? (
                  <p className="op-finos__nota">{actuales.proporcion?.valor && actuales.proporcion.origen !== 'automatico' ? actuales.proporcion.valor : 'Automática'}</p>
                ) : (<div className="op-finos__proporciones">
                  <button type="button" className="op-finos__proporcion" aria-pressed={!actuales.proporcion || actuales.proporcion.origen === 'automatico'}
                    aria-label="Proporción automática" onClick={() => finos.aplicar({ proporcion: null })}>Auto</button>
                  {PROPORCIONES.map((p) => (
                    <button key={p} type="button" className="op-finos__proporcion" aria-pressed={actuales.proporcion?.valor === p && actuales.alto?.origen !== 'propio'}
                      onClick={() => finos.aplicar({ proporcion: p })}>{p}</button>
                  ))}
                </div>)}
                {actuales.proporcion?.origen === 'heredado' ? <p className="op-finos__nota">Hereda del escritorio: {actuales.proporcion.valor}</p> : null}
                {error('proporcion') ? <p className="op-error-campo" role="alert">{error('proporcion')}</p> : null}
              </fieldset>
            ) : null}
            {dentro ? (
              <div className="op-finos__elem-fila">
                {cifra('mover_x')}
                {cifra('ancho')}
                {cifra('alto')}
              </div>
            ) : null}
          </div>
          {props.includes('aire_abajo') ? <div className="op-finos__banda">{cifra('aire_abajo')}</div> : null}
          {topes.length ? <p className="op-finos__tope" aria-hidden="true"><Icono nombre="aviso" tam={16} />{topes[0].mensaje}</p> : null}
          {heredaAlgo ? <p className="op-finos__nota">Hasta que lo toques aquí, el móvil usa la mitad del aire del escritorio.</p> : null}
        </section>
      ) : <p className="op-ayuda">Elige un elemento aquí arriba o con un clic en la vista previa.</p>}

      {sl ? null : (
        <div className="op-finos__pie">
          <Restablecer finos={finos} />
        </div>
      )}
      {sl ? null : elegido && finos.activo ? (
        <p className="op-finos__pista">Arrastra las asas o usa <kbd>← ↑ ↓ →</kbd> · <kbd>Mayús</kbd> 10 px</p>
      ) : !finos.activo ? (
        <p className="op-finos__pista op-finos__pista--interruptor">Enciende «Ajustes finos» en la vista previa para ajustar con las asas.</p>
      ) : null}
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
 *   ancho: number,               ancho de la vista previa en pantalla (para que las cifras no se salgan)
 * }} p   Todas las medidas en px de la pantalla (ya escaladas), relativas a la vista previa.
 */
export function CapaFinos({ finos, sel, encima, escala, ancho: anchoCapa = 0 }) {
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
  // Una zona de aire fina lleva su cifra fuera: a la derecha si cabe, si no a la izquierda o debajo.
  const fuera = !anchoCapa || sel.izquierda + sel.ancho + 96 <= anchoCapa ? 'op-finos-capa__aire-fuera'
    : sel.izquierda >= 96 ? 'op-finos-capa__aire-fuera op-finos-capa__aire-fuera--izquierda' : 'op-finos-capa__aire-fuera op-finos-capa__aire-fuera--debajo'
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
      {aire && mt > 0 && (v.aire_arriba?.origen !== 'automatico' || arrastre?.asa === 'arriba') ? (
        <div className={cx('op-finos-capa__aire', clase === 'seccion' && 'op-finos-capa__aire--dentro', v.aire_arriba?.origen === 'heredado' && 'op-finos-capa__aire--hereda')} aria-hidden="true"
          style={clase === 'seccion' ? { top: sel.arriba, left: sel.izquierda, width: sel.ancho, height: mt } : { top: sel.arriba - mt, left: sel.izquierda, width: sel.ancho, height: mt }}>
          <span className={mt < 14 ? fuera : undefined}>{v.aire_arriba?.origen === 'heredado' ? 'hereda ' : ''}{v.aire_arriba?.valor ?? 0} px</span>
        </div>
      ) : null}
      {aire && mb > 0 && (v.aire_abajo?.origen !== 'automatico' || arrastre?.asa === 'abajo') ? (
        <div className={cx('op-finos-capa__aire', clase === 'seccion' && 'op-finos-capa__aire--dentro', v.aire_abajo?.origen === 'heredado' && 'op-finos-capa__aire--hereda')} aria-hidden="true"
          style={clase === 'seccion' ? { top: sel.arriba + sel.alto - mb, left: sel.izquierda, width: sel.ancho, height: mb } : { top: sel.arriba + sel.alto, left: sel.izquierda, width: sel.ancho, height: mb }}>
          <span className={mb < 14 ? fuera : undefined}>{v.aire_abajo?.origen === 'heredado' ? 'hereda ' : ''}{v.aire_abajo?.valor ?? 0} px</span>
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
        <span className="op-finos-capa__nombre">{nombreCorto(elegido.etiqueta)}</span>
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

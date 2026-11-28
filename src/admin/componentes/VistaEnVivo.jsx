// Vista previa en vivo (especificación §3.4, §3.6 y §8.2): la web dibujada con
// sus mismos componentes (src/site/Sitio.jsx) dentro del panel, sin iframe.
//
// - Botones Escritorio (1440), Tableta (820) y Móvil (390): la web se dibuja
//   en una caja de ese ancho y se escala para que quepa en la columna. Como los
//   estilos de la web usan container queries (se adaptan al ancho de .os-site,
//   no al de la ventana), a 390 se ve la versión móvil de verdad.
// - Idioma: ES · EN · CA, también los apagados (para revisar traducciones).
// - Un clic en una sección la elige en el formulario (data-seccion), y lo que
//   está elegido se marca con un recuadro. Los enlaces no navegan y los
//   formularios no se envían.
// - En la sección elegida, cada foto lleva encima un botón «Imagen · clic para
//   cambiar» que abre «Cambiar imagen» con ese campo (data-os-imagen, que la
//   web solo pone en la vista previa).
// - Los estilos no se mezclan: la web va bajo .os-site y la caja que la
//   contiene parte de los valores iniciales de CSS (all: initial), como si
//   fuera una página aparte; el panel usa el prefijo op- y sus reglas
//   generales no entran en .os-site (src/admin/admin.css).
import { Component, useCallback, useDeferredValue, useEffect, useLayoutEffect, useRef, useState } from 'react'
import '../../site/site.css'
import Sitio from '../../site/Sitio.jsx'
import { usePanel } from '../contexto.js'
import { rutaVistaPrevia } from '../rutas.js'
import { ANCHOS, ANCHO_POR_DEFECTO, pxDe, escalaPara, rutaParaIdioma, idiomaValido, seccionDelClic } from '../vista-en-vivo.js'
import { CapaFinos } from './AjustesFinos.jsx'

const CLAVE_ANCHO = 'os_panel_ancho_previa'
const IDIOMAS = ['es', 'en', 'ca']
const NOMBRES = { es: 'Español', en: 'English', ca: 'Català' }
const EN_ESPANOL = { es: 'español', en: 'inglés', ca: 'catalán' }
const RE_ID = /^[A-Za-z0-9_-]{1,80}$/
const RE_FINO = /^[a-z_]{1,40}(?:\.[a-z0-9]{1,16}\.[a-z_]{1,40})?$/
const num = (v) => Number.parseFloat(v) || 0
const cx = (...c) => c.filter(Boolean).join(' ')

/** El último ancho elegido (se recuerda en este navegador). */
export function anchoGuardado(inicial) {
  try {
    const v = window.localStorage.getItem(CLAVE_ANCHO)
    if (ANCHOS.some((a) => a.clave === v)) return v
  } catch { /* sin almacenamiento: el de por defecto */ }
  return ANCHOS.some((a) => a.clave === inicial) ? inicial : ANCHO_POR_DEFECTO
}

/**
 * Si un cambio a medio escribir hace fallar algún componente, la vista previa
 * lo dice y el formulario sigue funcionando. Con el siguiente cambio lo vuelve
 * a intentar.
 */
class ErrorDeVista extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    console.error('[vista previa]', error)
  }

  componentDidUpdate(antes) {
    if (this.state.error && antes.sitio !== this.props.sitio) this.setState({ error: null })
  }

  render() {
    if (this.state.error) {
      return (
        <p className="op-previa__fallo" role="status">
          La vista previa no puede dibujar este cambio todavía. Lo que has escrito no se pierde: sigue editando o guarda.
        </p>
      )
    }
    return this.props.children
  }
}

/**
 * En el móvil (panel a una columna, §3.4) la vista previa no ocupa sitio: se
 * abre con un botón y tapa la pantalla hasta cerrarla (botón o Escape). Al
 * abrir, el foco va a «Cerrar la vista previa»; al cerrar, vuelve al botón.
 */
export function useVistaMovil() {
  const [abierta, setAbierta] = useState(false)
  const botonAbrir = useRef(null)
  const botonCerrar = useRef(null)
  const cerrar = useCallback(({ devolverFoco = true } = {}) => {
    setAbierta(false)
    if (devolverFoco) botonAbrir.current?.focus()
  }, [])
  useEffect(() => {
    if (!abierta) return undefined
    botonCerrar.current?.focus()
    // Con otra ventana abierta encima («Cambiar imagen»), Escape solo cierra esa.
    const alTeclado = (e) => { if (e.key === 'Escape' && document.querySelectorAll('[aria-modal="true"]').length <= 1) cerrar() }
    document.addEventListener('keydown', alTeclado)
    return () => document.removeEventListener('keydown', alTeclado)
  }, [abierta, cerrar])
  return { abierta, abrir: () => setAbierta(true), cerrar, botonAbrir, botonCerrar }
}

/** Botón «Ver la vista previa» (solo se ve con el panel a una columna). */
export function BotonVerVista({ vista, controla }) {
  return (
    <button ref={vista.botonAbrir} type="button" className="op-boton op-boton--principal op-editor__abrir-vista"
      aria-expanded={vista.abierta} aria-controls={controla} onClick={vista.abrir}>
      Ver la vista previa
    </button>
  )
}

/** La columna de la vista previa (en el móvil, abierta, es una ventana a pantalla completa). */
export function ColumnaVista({ vista, id, children }) {
  return (
    <aside id={id} className={cx('op-editor__vista', vista.abierta && 'op-editor__vista--abierta')} aria-label="Vista previa"
      {...(vista.abierta ? { role: 'dialog', 'aria-modal': 'true' } : {})}>
      {children}
    </aside>
  )
}

/** Ancho con el que se abre la vista previa la primera vez: móvil en pantallas estrechas. */
export function anchoSegunPantalla() {
  try {
    return window.matchMedia('(max-width: 900px)').matches ? 'movil' : ANCHO_POR_DEFECTO
  } catch {
    return ANCHO_POR_DEFECTO
  }
}

/** Busca en la vista previa los elementos de una marca: 'cabecera', 'pie' o { seccion }. */
function elementosDe(lienzo, marca) {
  const site = lienzo.querySelector('.os-site')
  if (!site) return []
  if (marca === 'cabecera' || marca === 'pie') {
    const etiqueta = marca === 'cabecera' ? 'HEADER' : 'FOOTER'
    return [...site.children].filter((c) => c.tagName === etiqueta)
  }
  if (!marca?.seccion || !RE_ID.test(marca.seccion)) return []
  return [...site.querySelectorAll(`[data-seccion="${marca.seccion}"]`)]
}

/**
 * @param {{
 *   sitio: object,                el sitio ya con los cambios sin guardar (src/admin/vista-en-vivo.js)
 *   paginaId: string,             página que se enseña
 *   marcas?: Array<'cabecera' | 'pie' | { seccion: string }>,  lo que se marca con un recuadro
 *   etiquetaMarca?: string,       texto del recuadro («Sección elegida»…)
 *   alElegir?: (idSeccion: string) => void,   clic en una sección
 *   avisos?: React.ReactNode,     avisos encima de la vista previa
 *   extra?: React.ReactNode,      controles añadidos a la barra (p. ej. «Ver en»)
 *   anchoInicial?: 'escritorio' | 'tableta' | 'movil',
 *   alCerrar?: () => void,        botón «Cerrar» (en el móvil, la vista previa ocupa la pantalla)
 *   botonCerrar?: React.Ref,
 *   alActualizar?: () => void,    vuelve a leer el resto de la web
 *   actualizando?: boolean,
 *   imagenesDe?: string,          id de la sección cuyas fotos se pueden cambiar con un clic
 *   alCambiarImagen?: (ruta: Array<string|number>, nombre: string) => void,   clic en una de esas fotos
 *   finos?: object,               ajustes finos (componentes/AjustesFinos.jsx → useAjustesFinos)
 *   ancho?: string, alCambiarAncho?: (a: string) => void,   el ancho, si lo lleva la pantalla (ajustes finos)
 *   nombreSeccion?: string,       «3. Texto» (para la etiqueta de la selección)
 * }} props
 */
export default function VistaEnVivo({
  sitio, paginaId, marcas = [], etiquetaMarca = 'Sección elegida', alElegir, avisos = null, extra = null,
  anchoInicial, alCerrar, botonCerrar, alActualizar, actualizando = false, imagenesDe, alCambiarImagen,
  finos, ancho: anchoControlado, alCambiarAncho, nombreSeccion = '',
}) {
  const { idioma: idiomaPanel } = usePanel()
  const [anchoInterno, setAnchoEstado] = useState(() => anchoGuardado(anchoInicial))
  const ancho = anchoControlado ?? anchoInterno
  const [idioma, setIdioma] = useState(() => idiomaValido(idiomaPanel))
  // Si cambia el idioma de edición del panel, la vista previa lo sigue.
  useEffect(() => { setIdioma(idiomaValido(idiomaPanel)) }, [idiomaPanel])
  const setAncho = (v) => {
    if (alCambiarAncho) alCambiarAncho(v)
    else setAnchoEstado(v)
    try { window.localStorage.setItem(CLAVE_ANCHO, v) } catch { /* solo esta sesión */ }
  }

  // Mientras se escribe, el formulario va primero; la vista previa, justo después.
  const diferido = useDeferredValue(sitio)
  const pagina = diferido?.paginas?.[paginaId] ?? null
  const ruta = rutaParaIdioma(pagina, idioma)
  const datosAncho = ANCHOS.find((a) => a.clave === ancho) ?? ANCHOS[0]
  const px = pxDe(ancho)
  const apagado = diferido?.idiomas?.find((i) => i.code === idioma)?.enabled === false

  const marco = useRef(null)
  const escalaRef = useRef(null)
  const lienzo = useRef(null)
  const [medida, setMedida] = useState({ ancho: 0, altoMarco: 0, alto: 0, marcas: [], imagenes: [], sel: null })
  const claveMarcas = JSON.stringify(marcas)
  const finosActivo = Boolean(finos?.activo)
  const conImagenes = Boolean(alCambiarImagen && imagenesDe && RE_ID.test(imagenesDe)) && !finosActivo
  const elementoFino = finosActivo && finos.disponible && finos.elegido && RE_FINO.test(finos.elegido.clave) ? finos.elegido : null
  const uFinos = finos?.u ?? 1
  const setMedidasFinos = finos?.setMedidas

  // Medidas: ancho de la columna (para la escala), alto de la web y posición
  // de lo marcado. Se repiten si cambia la columna o la web (fotos que cargan…).
  const medir = useCallback(() => {
    const m = marco.current
    const l = lienzo.current
    if (!m || !l) return
    const lr = l.getBoundingClientRect()
    const rects = []
    for (const marca of JSON.parse(claveMarcas)) {
      for (const el of elementosDe(l, marca)) {
        const r = el.getBoundingClientRect()
        rects.push({ arriba: Math.round(r.top - lr.top), alto: Math.round(r.height) })
      }
    }
    // Las fotos de la sección elegida (para el botón «Imagen · clic para cambiar»).
    const imagenes = []
    if (conImagenes) {
      for (const sec of l.querySelectorAll(`[data-seccion="${imagenesDe}"]`)) {
        for (const img of sec.querySelectorAll('[data-os-imagen]')) {
          const r = img.getBoundingClientRect()
          if (!r.width || !r.height) continue
          // Solo lo que se ve (una foto agrandada con zoom no se sale de su caja).
          const caja = img.parentElement?.getBoundingClientRect() ?? r
          const arriba = Math.max(r.top, caja.top)
          const izquierda = Math.max(r.left, caja.left)
          const abajo = Math.min(r.bottom, caja.bottom)
          const derecha = Math.min(r.right, caja.right)
          imagenes.push({
            ruta: img.getAttribute('data-os-imagen'),
            arriba: Math.round(arriba - lr.top), izquierda: Math.round(izquierda - lr.left),
            alto: Math.round(Math.max(abajo - arriba, 24)), ancho: Math.round(Math.max(derecha - izquierda, 24)),
          })
        }
      }
    }
    // El elemento elegido de los ajustes finos: su caja, su aire, su columna y su imagen.
    let sel = null
    if (elementoFino) {
      const s = lr.width && l.offsetWidth ? lr.width / l.offsetWidth : 1
      const raiz = elementosDe(l, JSON.parse(claveMarcas)[0])[0]
      const clave = elementoFino.clave
      const el = raiz ? (clave === 'seccion' ? (raiz.matches('[data-os-fino="seccion"]') ? raiz : raiz.querySelector('[data-os-fino="seccion"]')) : raiz.querySelector(`[data-os-fino="${clave}"]`)) : null
      if (el) {
        const r = el.getBoundingClientRect()
        const cs = window.getComputedStyle(el)
        const relleno = clave === 'seccion'
        const arriba = relleno ? num(cs.paddingTop) : num(cs.marginTop)
        const abajo = relleno ? num(cs.paddingBottom) : num(cs.marginBottom)
        const caja = (x) => ({ arriba: Math.round(x.top - lr.top), izquierda: Math.round(x.left - lr.left), ancho: Math.round(x.width), alto: Math.round(x.height) })
        sel = { ...caja(r), mt: Math.round(arriba * s), mb: Math.round(abajo * s) }
        const medidasFinos = { aire_arriba: arriba / uFinos, aire_abajo: abajo / uFinos, ancho: el.offsetWidth / uFinos }
        const padre = el.parentElement
        if (!relleno && padre) {
          const pr = padre.getBoundingClientRect()
          const pcs = window.getComputedStyle(padre)
          const izq = num(pcs.paddingLeft) + num(pcs.borderLeftWidth)
          const anchoCol = padre.clientWidth - num(pcs.paddingLeft) - num(pcs.paddingRight)
          sel.columna = { izquierda: Math.round(pr.left - lr.left + izq * s), ancho: Math.round(anchoCol * s) }
          medidasFinos.columna = anchoCol / uFinos
        }
        if (['imagen', 'grupo', 'grupo_alto'].includes(elementoFino.clase)) {
          const im = el.matches('img, .os-img-vacia, .os-pildora, .os-ti__media') ? el : el.querySelector('.os-ti__media, .os-pildora, img, .os-img-vacia')
          if (im) {
            sel.imagen = caja(im.getBoundingClientRect())
            medidasFinos.alto = im.offsetHeight / uFinos
          }
        }
        for (const k of Object.keys(medidasFinos)) medidasFinos[k] = Math.round(medidasFinos[k])
        setMedidasFinos?.(medidasFinos)
      }
    }
    const nueva = { ancho: m.clientWidth, altoMarco: m.clientHeight, alto: l.offsetHeight, marcas: rects, imagenes, sel }
    setMedida((v) => (JSON.stringify(v) === JSON.stringify(nueva) ? v : nueva))
  }, [claveMarcas, conImagenes, imagenesDe, elementoFino, uFinos, setMedidasFinos])

  useLayoutEffect(() => { medir() }, [medir, diferido, ruta, px])
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(() => medir())
    if (marco.current) ro.observe(marco.current)
    if (lienzo.current) ro.observe(lienzo.current)
    return () => ro.disconnect()
  }, [medir])

  // Al elegir otra sección (en la lista), cambiar de ancho o de idioma, lo
  // marcado se lleva a la vista. Si se eligió con un clic en la propia vista
  // previa, ya está a la vista: no se mueve.
  const desdeClic = useRef(null) // id de la sección elegida con un clic aquí
  const irAMarca = useRef(true)
  useEffect(() => {
    const elegidaAqui = marcas.some((m) => m?.seccion && m.seccion === desdeClic.current)
    desdeClic.current = null
    irAMarca.current = !elegidaAqui
  }, [claveMarcas]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { irAMarca.current = true }, [px, idioma])
  useEffect(() => {
    const primera = medida.marcas[0]
    const m = marco.current
    if (!irAMarca.current || !primera || !m) return
    irAMarca.current = false
    const arriba = primera.arriba + (escalaRef.current?.offsetTop ?? 0)
    const abajo = arriba + Math.min(primera.alto, m.clientHeight)
    if (arriba < m.scrollTop || abajo > m.scrollTop + m.clientHeight) m.scrollTop = Math.max(0, arriba - 16)
  }, [medida])

  // Los enlaces de la web no navegan, y un clic en una sección la elige.
  const alHacerClic = (e) => {
    if (e.target?.closest?.('a[href]')) e.preventDefault()
    const id = seccionDelClic(e.target, lienzo.current)
    if (finosActivo) {
      // Con «Ajustes finos» encendido, un clic elige el elemento (y su sección).
      const raices = JSON.parse(claveMarcas).flatMap((mk) => elementosDe(lienzo.current, mk))
      const fino = e.target?.closest?.('[data-os-fino]')
      const clave = fino?.getAttribute('data-os-fino')
      if (alElegir) {
        if (id) {
          desdeClic.current = id
          alElegir(id)
          finos.elegir(clave && RE_FINO.test(clave) ? clave : 'seccion', id)
        }
      } else if (fino && raices.some((r) => r.contains(fino))) {
        finos.elegir(RE_FINO.test(clave) ? clave : 'seccion')
      }
      marco.current?.focus({ preventScroll: true })
      return
    }
    if (id && alElegir) {
      desdeClic.current = id
      alElegir(id)
    }
  }

  // Al pasar el ratón con «Ajustes finos» encendido: un contorno discontinuo dice qué es.
  const [encima, setEncima] = useState(null)
  const cuadro = useRef(0)
  const alMoverRaton = (e) => {
    if (!finosActivo) return
    const objetivo = e.target
    cancelAnimationFrame(cuadro.current)
    cuadro.current = requestAnimationFrame(() => {
      const l = lienzo.current
      const fino = objetivo?.closest?.('[data-os-fino]')
      if (!l || !fino || !l.contains(fino)) { setEncima(null); return }
      const lr = l.getBoundingClientRect()
      const r = fino.getBoundingClientRect()
      const clave = fino.getAttribute('data-os-fino')
      const enEsta = finos.elementos.find((x) => x.clave === clave)
      const mismaSeccion = fino.closest('[data-seccion]')?.getAttribute('data-seccion') === JSON.parse(claveMarcas)[0]?.seccion
      const nueva = {
        arriba: Math.round(r.top - lr.top), izquierda: Math.round(r.left - lr.left), ancho: Math.round(r.width), alto: Math.round(r.height),
        etiqueta: enEsta && mismaSeccion ? enEsta.etiqueta.replace(/ \(«.*»\)$/, '') : clave === 'seccion' ? 'Sección' : 'Clic para elegir',
      }
      setEncima((v) => (JSON.stringify(v) === JSON.stringify(nueva) ? v : nueva))
    })
  }
  useEffect(() => { if (!finosActivo) setEncima(null) }, [finosActivo])

  // Con un elemento elegido, las flechas lo mueven (1 px; 10 px con Mayús) y Esc lo suelta.
  const alTeclado = (e) => {
    if (!finosActivo || !finos.elegido || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finos.soltar(); return }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && finos.flecha(e.key, e.shiftKey)) e.preventDefault()
  }

  const s = escalaPara(medida.ancho, px)
  const estiloLienzo = { width: `${px}px`, transform: `scale(${s})` }
  // El menú del móvil ocupa «la pantalla»: aquí, lo que se ve de la caja.
  if (medida.altoMarco) estiloLienzo['--os-alto-pantalla'] = `${Math.round(medida.altoMarco / s)}px`

  return (
    <div className="op-previa" data-ancho={ancho} data-idioma={idioma}>
      <div className="op-previa__barra">
        <div className="op-previa__grupo" role="group" aria-label="Ancho de la vista previa">
          {ANCHOS.map((a) => (
            <button key={a.clave} type="button" className="op-previa__opcion" aria-pressed={ancho === a.clave} onClick={() => setAncho(a.clave)}>
              {a.nombre} <span className="op-previa__px">{a.px}</span>
            </button>
          ))}
        </div>
        <div className="op-previa__grupo" role="group" aria-label="Idioma de la vista previa">
          {IDIOMAS.map((c) => {
            const off = diferido?.idiomas?.find((i) => i.code === c)?.enabled === false
            return (
              <button key={c} type="button" className={cx('op-previa__opcion', off && 'op-previa__opcion--apagado')} aria-pressed={idioma === c}
                title={`${NOMBRES[c]}${off ? ' · apagado en la web' : ''}`} onClick={() => setIdioma(c)}>
                {c.toUpperCase()}{off ? <span className="op-oculto"> (apagado en la web)</span> : null}
              </button>
            )
          })}
        </div>
        {extra}
        {finos ? (
          <button type="button" role="switch" aria-checked={finosActivo} className="op-previa__finos" disabled={!finos.disponible && !finosActivo}
            title={finos.disponible ? 'Apagado: un clic elige la sección. Encendido: el elemento, con asas.' : 'Esta sección no tiene ajustes finos'}
            onClick={() => finos.setActivo(!finosActivo)}>
            <span className="op-previa__interruptor" aria-hidden="true" />Ajustes finos
          </button>
        ) : null}
        {alActualizar ? (
          <button type="button" className="op-boton op-previa__accion" onClick={alActualizar} disabled={actualizando}
            title="Vuelve a leer el resto de la web (menú, pie, bloques y otras páginas)">
            {actualizando ? 'Actualizando…' : 'Actualizar'}
          </button>
        ) : null}
        {alCerrar ? <button ref={botonCerrar} type="button" className="op-boton op-boton--principal op-previa__accion op-previa__cerrar" onClick={alCerrar}>Cerrar la vista previa</button> : null}
      </div>
      <p className="op-previa__estado">
        {datosAncho.nombre} · {px} px{s < 1 ? ` · al ${Math.round(s * 100)} %` : ''} · {NOMBRES[idioma]}
        {finosActivo ? <span> · Ajustes finos: haz clic en un elemento.</span> : alElegir ? <span> · Haz clic en una sección para editarla.</span> : null}
      </p>
      {apagado ? (
        <p className="op-previa__aviso">El {EN_ESPANOL[idioma]} está apagado en la web: aquí lo puedes revisar, y lo que falte se ve en español.</p>
      ) : null}
      {avisos}
      {finos ? (
        <p className={cx('op-previa__aviso-finos', finos.aviso?.tope && 'op-previa__aviso-finos--tope')} role="status" aria-live="polite">{finos.aviso?.texto ?? ''}</p>
      ) : null}
      <div ref={marco} className={cx('op-previa__marco', finosActivo && 'op-previa__marco--finos')} tabIndex={0}
        aria-label={`Vista previa: ${datosAncho.nombre.toLowerCase()}, ${NOMBRES[idioma]}${finosActivo && finos.elegido ? `. Elegido: ${finos.elegido.etiqueta}. Flechas para mover, Esc para soltar` : ''}`}
        onKeyDown={alTeclado}>
        <div ref={escalaRef} className="op-previa__escala" style={{ width: `${Math.round(px * s)}px`, height: medida.alto ? `${Math.ceil(medida.alto * s)}px` : undefined }}>
          <div ref={lienzo} className={cx('op-previa__lienzo', alElegir && 'op-previa__lienzo--elegible')} style={estiloLienzo}
            onClickCapture={alHacerClic} onSubmitCapture={(e) => e.preventDefault()}
            onMouseMove={finosActivo ? alMoverRaton : undefined} onMouseLeave={finosActivo ? () => setEncima(null) : undefined}>
            <ErrorDeVista sitio={diferido}>
              {pagina
                ? <Sitio sitio={diferido} ruta={ruta} rutaA={rutaVistaPrevia} modo="vista_previa" />
                : <p className="op-previa__fallo">No se encuentra esta página en la vista previa. Pulsa «Actualizar».</p>}
            </ErrorDeVista>
          </div>
          {finosActivo ? <CapaFinos finos={finos} sel={elementoFino ? medida.sel : null} encima={encima} escala={s} nombreSeccion={nombreSeccion || etiquetaMarca} /> : null}
          {medida.marcas.map((m, i) => (
            <div key={i} className="op-previa__marca" style={{ top: `${m.arriba}px`, height: `${m.alto}px` }} aria-hidden="true">
              {i === 0 && etiquetaMarca && !finosActivo ? <span className="op-previa__marca-etiqueta">{etiquetaMarca}</span> : null}
            </div>
          ))}
          {conImagenes ? medida.imagenes.map((m, i) => {
            let ruta
            try { ruta = JSON.parse(m.ruta) } catch { return null }
            if (!Array.isArray(ruta) || !ruta.every((p) => typeof p === 'number' || /^[a-z_]{1,40}$/.test(p))) return null
            const nombre = `Imagen ${medida.imagenes.length > 1 ? `${i + 1} de ${medida.imagenes.length}` : ''}`.trim()
            // Con el teclado se llega por el formulario («Cambiar imagen»): aquí no recibe el foco con Tab.
            return (
              <button key={`${m.ruta}:${i}`} type="button" tabIndex={-1} className="op-previa__imagen"
                style={{ top: `${m.arriba}px`, left: `${m.izquierda}px`, width: `${m.ancho}px`, height: `${m.alto}px` }}
                aria-label={`Cambiar ${nombre.toLowerCase()}`} onClick={() => alCambiarImagen(ruta, nombre)}>
                <span className="op-previa__imagen-etiqueta" aria-hidden="true">Imagen · clic para cambiar</span>
              </button>
            )
          }) : null}
        </div>
      </div>
    </div>
  )
}

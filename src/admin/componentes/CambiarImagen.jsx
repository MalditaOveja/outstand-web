// Ventana «Cambiar imagen» (especificación §3.10 y tablero 4 de la maqueta del
// editor). Se abre desde cualquier campo de imagen del panel (formulario de una
// sección, ajustes y ficha de la página, SEO, Marca) o con un clic en la foto
// de la vista previa. Dos pasos:
//   1. Elegir una foto de la biblioteca (con buscador) o subir una nueva ahí
//      mismo, arrastrándola o con el botón (la misma cola de Medios).
//   2. Encuadre: el punto focal (arrastrando o con las flechas) y el zoom
//      (100–200 %), viendo cómo queda en escritorio y en móvil con la
//      proporción real de ese uso, y «Volver al centro y 100 %».
// Debajo, la casilla «Imagen decorativa» y el texto alternativo de la
// biblioteca, con «Editar en Medios».
//
// Los cambios se aplican al momento (la vista previa de detrás los enseña) y
// cada uno es UN paso de deshacer: elegir otra foto, soltar el punto focal,
// soltar el zoom, marcar «decorativa». Mientras se arrastra, solo cambia la
// ventana. Con el teclado, las pulsaciones seguidas (las flechas) son un solo
// paso: se confirma al parar 0,7 s o al salir del control. «Cancelar» devuelve el campo a como estaba al abrirla; «Usar esta
// imagen», Esc y ✕ cierran y se quedan con lo que hay.
import { useEffect, useId, useRef, useState } from 'react'
import { AYUDA_VENTANA } from '../manual/indice.js'
import { usePanel } from '../contexto.js'
import Modal from './Modal.jsx'
import { urlMiniatura } from '../formato.js'
import { crearCola, textoFase } from '../medios/cola.js'
import { prepararArchivo } from '../medios/preparar.js'
import { TIPOS_ACEPTADOS } from '../../shared/medios.js'
import { estiloEncuadre, encuadre } from '../../shared/images.js'
import {
  alCentro, campoConFoto, conEncuadre, estaAlCentro, focoDesdePuntero, porcentaje, teclaEncuadre, ZOOM_MAX, ZOOM_MIN, PASO_ZOOM,
} from '../../shared/encuadre.js'

/** Pulsaciones seguidas de las flechas = un paso: se cierra al parar este tiempo. */
export const PAUSA_TECLAS = 700

const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Texto alternativo de una imagen en un idioma (con el español de respaldo). */
export const altDe = (medio, idioma) => medio?.alt?.[idioma] || medio?.alt?.es || ''

/** Busca en la biblioteca por nombre y texto alternativo de cualquier idioma, sin tildes ni mayúsculas. */
export function buscarMedios(medios, texto) {
  const q = normalizar(String(texto ?? '').trim())
  if (!q) return medios
  return medios.filter((m) => normalizar(`${m.title} ${Object.values(m.alt ?? {}).join(' ')}`).includes(q))
}

/**
 * @param {object} p
 * @param {object} p.campo        el campo del catálogo o del modelo (tipo 'imagen' o 'medio')
 * @param {any} p.valor           { media, x, y, zoom, decorativa } (o el id, en un campo 'medio')
 * @param {(nuevo: any, o: { etiqueta: string, paso: true }) => void} p.alCambiar
 * @param {() => void} p.alCerrar
 * @param {string} [p.donde]      «Stands › 2. Galería › Imagen 1 de 3»
 * @param {object} [p.proporciones]  shared/encuadre.js → proporcionesDe()
 * @param {{ medios: object[], anadirMedio?: Function, recargarMedios?: Function }} p.referencias
 * @param {string} [p.idioma]
 * @param {number} [p.pausaTeclas]  ms sin pulsar teclas para cerrar el paso (0,7 s)
 */
export default function CambiarImagen({ campo, valor, alCambiar, alCerrar, donde, proporciones, referencias, idioma = 'es', pausaTeclas = PAUSA_TECLAS }) {
  const { cliente } = usePanel()
  const id = useId()
  const esMedio = campo?.tipo === 'medio'
  const [local, setLocal] = useState(valor)
  const [buscar, setBuscar] = useState('')
  const [subidas, setSubidas] = useState([])
  const [soltando, setSoltando] = useState(false)
  const inicial = useRef(valor)
  const archivo = useRef(null)
  const foto = useRef(null)
  const arrastrando = useRef(false)
  const pendiente = useRef(null) // etiqueta del paso que se confirma al soltar

  // Lo último de esta ventana, para las funciones que se crean una sola vez.
  const ultimo = useRef({})
  ultimo.current = { valor, local, alCambiar, referencias, esMedio }

  // Si el valor cambia desde fuera (al confirmar un paso), la ventana lo sigue.
  useEffect(() => {
    if (!arrastrando.current && !pendiente.current) setLocal(valor)
  }, [valor])

  const temporizador = useRef(null)
  useEffect(() => () => clearTimeout(temporizador.current), [])

  /** Confirma un paso (si cambia algo). */
  const confirmar = (nuevo, etiqueta) => {
    clearTimeout(temporizador.current)
    pendiente.current = null
    const { valor: v, alCambiar: f } = ultimo.current
    if (!igual(nuevo, v)) f(nuevo, { etiqueta, paso: true })
  }

  /** Antes de otro paso, se cierra el que esté a medias (flechas pulsadas hace menos de 0,7 s). */
  const cerrarPendiente = () => { if (pendiente.current) confirmar(ultimo.current.local, pendiente.current) }

  const elegir = (idMedio) => {
    cerrarPendiente()
    const { valor: v, esMedio: m } = ultimo.current
    const nuevo = m ? idMedio : campoConFoto(v, idMedio)
    setLocal(nuevo)
    confirmar(nuevo, 'Cambiar imagen')
  }

  // Subir: la misma cola que Medios (de una en una). La primera que queda
  // subida se elige para este campo; las demás se quedan en la biblioteca.
  const elegirSubida = useRef(true)
  const cola = useRef(null)
  if (!cola.current) {
    cola.current = crearCola({
      preparar: prepararArchivo,
      subir: (form) => cliente.subir('/media', form),
      alCambiar: setSubidas,
      alSubir: (medio) => {
        ultimo.current.referencias?.anadirMedio?.(medio)
        if (elegirSubida.current) {
          elegirSubida.current = false
          elegir(medio.id)
        }
      },
    })
  }
  const anadir = (archivos) => {
    if (!archivos?.length) return
    elegirSubida.current = true
    cola.current.anadir(archivos)
  }

  // Al volver de «Editar en Medios» (otra pestaña), el texto alternativo se lee otra vez.
  useEffect(() => {
    const alVolver = () => ultimo.current.referencias?.recargarMedios?.()
    window.addEventListener('focus', alVolver)
    return () => window.removeEventListener('focus', alVolver)
  }, [])

  const medios = referencias?.medios ?? []
  const idActual = esMedio ? local : local?.media
  const medio = idActual ? medios.find((m) => m.id === idActual) ?? null : null
  const lista = buscarMedios(medios, buscar)
  const conEncuadreSi = !esMedio && campo?.encuadre !== false && proporciones?.recorta !== false
  const e = encuadre(local ?? {})

  // ── Punto focal: arrastrar sobre la foto ──
  const desdePuntero = (ev) => {
    const r = foto.current?.getBoundingClientRect()
    return conEncuadre(ultimo.current.local, focoDesdePuntero(r, ev.clientX, ev.clientY))
  }
  const alBajar = (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return
    ev.preventDefault()
    cerrarPendiente()
    try { ev.currentTarget.setPointerCapture?.(ev.pointerId) } catch { /* sin captura: sigue funcionando */ }
    arrastrando.current = true
    setLocal(desdePuntero(ev))
  }
  const alMover = (ev) => { if (arrastrando.current) setLocal(desdePuntero(ev)) }
  const alSoltar = (ev) => {
    if (!arrastrando.current) return
    arrastrando.current = false
    const nuevo = desdePuntero(ev)
    setLocal(nuevo)
    confirmar(nuevo, 'Mover el punto focal')
  }

  // ── Con el teclado: flechas (1 %, con Mayús 10 %), Inicio, + y − ──
  const alTecla = (ev) => {
    const nuevo = teclaEncuadre(ultimo.current.local, ev.key, { mayus: ev.shiftKey })
    if (!nuevo) return
    ev.preventDefault()
    pendiente.current = ['+', '=', '-', '_'].includes(ev.key) ? 'Cambiar el zoom' : 'Mover el punto focal'
    setLocal(nuevo)
  }
  // Al soltar la tecla, el paso se cierra si no se pulsa otra en 0,7 s; al salir del control, ya.
  const alSoltarTecla = () => {
    if (!pendiente.current) return
    clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => { if (pendiente.current) confirmar(ultimo.current.local, pendiente.current) }, pausaTeclas)
  }
  const alSalir = cerrarPendiente

  // ── Zoom ──
  const alZoom = (ev) => {
    pendiente.current = 'Cambiar el zoom'
    setLocal(conEncuadre(ultimo.current.local, { zoom: Number(ev.target.value) / 100 }))
  }

  const cerrar = () => {
    cerrarPendiente()
    alCerrar()
  }
  const cancelar = () => {
    pendiente.current = null
    if (!igual(ultimo.current.valor, inicial.current)) ultimo.current.alCambiar(inicial.current, { etiqueta: 'Cancelar el cambio de imagen', paso: true })
    alCerrar()
  }
  const quitar = () => {
    pendiente.current = null
    ultimo.current.alCambiar(undefined, { etiqueta: 'Quitar imagen', paso: true })
    alCerrar()
  }

  // Soltar archivos sobre la ventana.
  const conArchivos = (ev) => [...(ev.dataTransfer?.types ?? [])].includes('Files')
  const eventosSoltar = {
    onDragEnter: (ev) => { if (conArchivos(ev)) { ev.preventDefault(); setSoltando(true) } },
    onDragOver: (ev) => { if (conArchivos(ev)) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy' } },
    onDragLeave: (ev) => { if (!ev.currentTarget.contains(ev.relatedTarget)) setSoltando(false) },
    onDrop: (ev) => {
      if (!conArchivos(ev)) return
      ev.preventDefault()
      setSoltando(false)
      anadir(ev.dataTransfer.files)
    },
  }

  const pie = (
    <>
      {!campo?.obligatorio && idActual ? (
        <button type="button" className="op-boton op-boton--peligro-suave op-cambiar__quitar" onClick={quitar}>Quitar la imagen</button>
      ) : null}
      <button type="button" className="op-boton" onClick={cancelar}>Cancelar</button>
      <button type="button" className="op-boton op-boton--principal" onClick={cerrar}>{idActual ? 'Usar esta imagen' : 'Cerrar'}</button>
    </>
  )

  return (
    <Modal titulo={idActual ? 'Cambiar imagen' : 'Elegir imagen'} subtitulo={donde} alCerrar={cerrar} pie={pie} ancho="imagen" ayuda={AYUDA_VENTANA.cambiar_imagen}
      className={`op-modal op-modal--imagen op-cambiar${soltando ? ' op-cambiar--soltando' : ''}`} {...eventosSoltar}>
      {soltando ? <div className="op-cambiar__soltar" aria-hidden="true">Suelta la foto para subirla</div> : null}
      <div className="op-cambiar__pasos">
        <section className="op-cambiar__elegir" aria-labelledby={`${id}-p1`}>
          <h3 id={`${id}-p1`} className="op-cambiar__paso">1 · Elige una foto</h3>
          <div className="op-campo op-campo--buscar">
            <label className="op-oculto" htmlFor={`${id}-buscar`}>Buscar en Medios</label>
            <input id={`${id}-buscar`} type="search" className="op-entrada" placeholder="Buscar en Medios" value={buscar}
              onChange={(ev) => setBuscar(ev.target.value)} data-autofoco="" />
          </div>
          <ul className="op-cambiar__rejilla" aria-label="Fotos de la biblioteca">
            <li>
              <button type="button" className="op-cambiar__foto op-cambiar__subir" onClick={() => archivo.current?.click()}>
                <span aria-hidden="true" className="op-cambiar__mas">+</span>Subir nueva
              </button>
              <input ref={archivo} type="file" multiple accept={TIPOS_ACEPTADOS} className="op-oculto" tabIndex={-1} aria-hidden="true"
                onChange={(ev) => { anadir(ev.target.files); ev.target.value = '' }} />
            </li>
            {lista.map((m) => {
              const url = urlMiniatura(m, 480)
              const elegida = m.id === idActual
              return (
                <li key={m.id}>
                  <button type="button" className="op-cambiar__foto" aria-pressed={elegida} onClick={() => elegir(m.id)}
                    title={m.title || 'Imagen sin nombre'} style={m.dominant_color ? { backgroundColor: m.dominant_color } : undefined}>
                    {url ? <img src={url} alt="" loading="lazy" /> : null}
                    <span className="op-oculto">{m.title || 'Imagen sin nombre'}{elegida ? ' (elegida)' : ''}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          {!lista.length ? <p className="op-vacio">{buscar ? `Ninguna foto con «${buscar}».` : 'La biblioteca está vacía: sube la primera.'}</p> : null}
          <p className="op-ayuda">También puedes soltar aquí una foto desde tu ordenador. Se prepara en tu navegador: 4 tamaños en WebP, sin datos de ubicación.</p>
          {subidas.length ? (
            <ul className="op-cambiar__subidas" aria-label="Subidas" aria-live="polite">
              {subidas.map((s) => (
                <li key={s.id} className={`op-cambiar__subida op-cambiar__subida--${s.fase}`}>
                  <span className="op-cambiar__subida-nombre">{s.nombre}</span>
                  <span>{s.fase === 'lista' ? '✓ ' : s.fase === 'error' ? '✕ ' : ''}{textoFase(s)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="op-cambiar__encuadre" aria-labelledby={`${id}-p2`}>
          <h3 id={`${id}-p2`} className="op-cambiar__paso">{esMedio ? '2 · Cómo se ve' : '2 · Encuadre'}</h3>
          {!idActual ? (
            <p className="op-vacio">Elige una foto (o súbela) para ver cómo queda.</p>
          ) : !medio ? (
            <p className="op-aviso op-aviso--ambar" role="status">Esta imagen no está en la biblioteca (puede que la hayan borrado). Elige otra.</p>
          ) : conEncuadreSi ? (
            <Encuadre id={id} medio={medio} local={local} e={e} foto={foto} proporciones={proporciones}
              eventos={{ onPointerDown: alBajar, onPointerMove: alMover, onPointerUp: alSoltar, onPointerCancel: alSoltar }}
              alTecla={alTecla} alSoltarTecla={alSoltarTecla} alSalir={alSalir} alZoom={alZoom}
              alCentrar={() => { cerrarPendiente(); const n = alCentro(ultimo.current.local); setLocal(n); confirmar(n, 'Volver al centro y 100 %') }} />
          ) : (
            <div className="op-cambiar__entera">
              <img src={urlMiniatura(medio, 960)} alt="" className="op-cambiar__entera-img" />
              <p className="op-ayuda">{proporciones?.nota ?? 'Esta imagen se ve entera: no tiene encuadre.'}</p>
            </div>
          )}

          {idActual && medio ? (
            <div className="op-cambiar__accesible">
              {!esMedio ? (
                <Decorativa id={id} campo={campo} valor={local} alCambiar={(deco) => {
                  cerrarPendiente()
                  const nuevo = { ...ultimo.current.local, decorativa: deco }
                  setLocal(nuevo)
                  confirmar(nuevo, deco ? 'Marcar como decorativa' : 'Quitar «decorativa»')
                }} />
              ) : null}
              <TextoAlternativo medio={medio} idioma={idioma} campo={campo} decorativa={!esMedio && (campo?.decorativa === 'siempre' || local?.decorativa === true)} />
            </div>
          ) : null}
        </section>
      </div>
    </Modal>
  )
}

/** Paso 2: la foto entera con el punto focal, el zoom y las dos vistas. */
function Encuadre({ id, medio, local, e, foto, proporciones, eventos, alTecla, alSoltarTecla, alSalir, alZoom, alCentrar }) {
  const url = urlMiniatura(medio, 960)
  const proporcion = `${medio.width} / ${medio.height}`
  return (
    <div className="op-cambiar__editor">
      <div className="op-cambiar__principal">
        <div ref={foto} className="op-cambiar__lienzo" style={{ aspectRatio: proporcion, '--op-proporcion': medio.width / medio.height }} {...eventos}>
          <img src={url} alt="" draggable={false} className="op-cambiar__lienzo-img" />
          <button type="button" className="op-cambiar__foco" style={{ left: `${e.x}%`, top: `${e.y}%` }}
            aria-label={`Punto focal: ${porcentaje(e.x)} horizontal, ${porcentaje(e.y)} vertical. Muévelo con las flechas (con Mayús, de 10 en 10); + y − cambian el zoom; Inicio lo lleva al centro.`}
            onKeyDown={alTecla} onKeyUp={alSoltarTecla} onBlur={alSalir}>
            <span aria-hidden="true" className="op-cambiar__foco-centro" />
          </button>
          <span className="op-cambiar__pista" aria-hidden="true">Arrastra el punto a lo más importante de la foto</span>
        </div>
        <div className="op-cambiar__zoom">
          <label htmlFor={`${id}-zoom`} className="op-campo__etiqueta">Zoom</label>
          <span className="op-ayuda" aria-hidden="true">100 %</span>
          <input id={`${id}-zoom`} type="range" min={ZOOM_MIN * 100} max={ZOOM_MAX * 100} step={PASO_ZOOM * 100}
            value={Math.round(e.zoom * 100)} onChange={alZoom} onPointerUp={alSalir} onKeyUp={alSoltarTecla} onBlur={alSalir}
            aria-valuetext={porcentaje(e.zoom * 100)} />
          <span className="op-ayuda" aria-hidden="true">200 %</span>
          <output htmlFor={`${id}-zoom`} className="op-cambiar__cifra">{porcentaje(e.zoom * 100)}</output>
        </div>
        <button type="button" className="op-boton op-cambiar__centro" onClick={alCentrar} disabled={estaAlCentro(local)}>↺ Volver al centro y 100 %</button>
      </div>
      <div className="op-cambiar__vistas">
        <Muestra medio={medio} campo={local} proporcion={proporciones?.escritorio} etiqueta={proporciones?.etiquetaEscritorio ?? 'Así se verá en escritorio'} ancho={300} />
        <div className="op-cambiar__fila-movil">
          <Muestra medio={medio} campo={local} proporcion={proporciones?.movil} etiqueta={proporciones?.etiquetaMovil ?? 'En móvil'} movil />
          <p className="op-ayuda">El recorte cambia con el ancho de la pantalla, pero el punto focal siempre queda dentro.</p>
        </div>
        {proporciones?.nota ? <p className="op-ayuda">{proporciones.nota}</p> : null}
      </div>
    </div>
  )
}

/** Una vista del recorte con la proporción real de ese uso. */
function Muestra({ medio, campo, proporcion, etiqueta, ancho, movil = false }) {
  const p = proporcion ?? { ancho: 4, alto: 3 }
  const apaisada = p.ancho / p.alto > 1.2
  const w = ancho ?? (apaisada ? 200 : 128)
  return (
    <figure className={`op-cambiar__muestra${movil ? ' op-cambiar__muestra--movil' : ''}`}>
      <figcaption className="op-cambiar__muestra-titulo">{etiqueta}</figcaption>
      <div className="op-cambiar__recorte" style={{ width: `${w}px`, aspectRatio: `${p.ancho} / ${p.alto}` }}>
        <img src={urlMiniatura(medio, 960)} alt="" style={estiloEncuadre(campo)} />
      </div>
    </figure>
  )
}

function Decorativa({ id, campo, valor, alCambiar }) {
  const siempre = campo?.decorativa === 'siempre'
  const marcada = siempre || valor?.decorativa === true
  return (
    <label className="op-casilla op-cambiar__decorativa" htmlFor={`${id}-deco`}>
      <input id={`${id}-deco`} type="checkbox" checked={marcada} disabled={siempre} onChange={(ev) => alCambiar(ev.target.checked)} />
      <span>
        <span className="op-cambiar__deco-titulo">Imagen decorativa</span>
        <span className="op-ayuda">{siempre
          ? 'Aquí la foto es siempre decorativa: el texto va encima y es lo que leen los lectores de pantalla.'
          : 'Solo adorna: los lectores de pantalla se la saltan y no necesita texto alternativo.'}</span>
      </span>
    </label>
  )
}

function TextoAlternativo({ medio, idioma, campo, decorativa }) {
  const alt = altDe(medio, idioma)
  const enMedios = `/admin/medios?imagen=${encodeURIComponent(medio.id)}`
  const editar = <a href={enMedios} target="_blank" rel="noopener">Editar en Medios<span className="op-oculto"> (se abre en otra pestaña)</span></a>
  return (
    <div className="op-cambiar__alt">
      <p className="op-campo__etiqueta">Texto alternativo (de Medios)</p>
      {campo?.alt ? (
        <p className="op-ayuda">{campo.alt}</p>
      ) : decorativa ? (
        <p>No hace falta: en la web sale con <code>alt=""</code>. · {editar}</p>
      ) : alt ? (
        <p>«{alt}» · {editar}</p>
      ) : (
        <div className="op-aviso op-aviso--ambar">
          <p>Esta imagen no tiene texto alternativo. Escríbelo en Medios o márcala como decorativa; la revisión antes de publicar lo avisará.</p>
          <p>{editar}</p>
        </div>
      )}
    </div>
  )
}

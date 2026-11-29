// Pantalla «Manual» (/admin/manual y /admin/manual/<apartado>): índice,
// buscador (sin tildes ni mayúsculas, con lo encontrado resaltado) y el
// apartado de cada pantalla. Decisión 23; fase 3, parte 6.
import { useEffect, useMemo, useRef, useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera } from '../componentes/comun.jsx'
import { Articulo, Buscador, Resultados, indiceDe, irAParte, Marcas } from '../componentes/Ayuda.jsx'
import { APARTADOS, LISTA, GRUPOS_MANUAL, rutaManual, leerDestino } from '../manual/indice.js'
import { palabrasDe } from '../manual/texto.js'
import { Icono } from '../componentes/Iconos.jsx'

const enCampo = (el) => el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

export default function Manual({ params }) {
  const { navegar } = usePanel()
  const apartado = params.apartado ? APARTADOS[params.apartado] : null
  const noExiste = Boolean(params.apartado) && !apartado
  const [consulta, setConsulta] = useState('')
  const [indiceAbierto, setIndiceAbierto] = useState(false)
  const campo = useRef(null)
  const lista = useRef(null)
  const articulo = useRef(null)
  const titulo = useRef(null)
  const palabras = useMemo(() => palabrasDe(params.buscar ?? ''), [params.buscar])

  const ir = (destino, buscar) => {
    setConsulta('')
    setIndiceAbierto(false)
    const { clave, parte } = leerDestino(destino)
    if (clave === params.apartado && !buscar) {
      // Misma página: solo bajar a la parte.
      if (parte) { window.history.replaceState(null, '', rutaManual(destino, { buscar: params.buscar })); irAParte(articulo.current, parte) }
      return
    }
    navegar(rutaManual(destino, { buscar }))
  }

  // «/» lleva al buscador (si no se está escribiendo en otro campo).
  useEffect(() => {
    const alTeclear = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || enCampo(document.activeElement) || document.querySelector('[aria-modal="true"]')) return
      e.preventDefault()
      campo.current?.focus()
    }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [])

  // Al cambiar de apartado: a su parte (#parte) o arriba, y el foco en su título.
  const primera = useRef(true)
  useEffect(() => {
    const t = setTimeout(() => {
      const parte = window.location.hash.slice(1)
      const fue = parte && irAParte(articulo.current, parte)
      if (!primera.current) titulo.current?.focus({ preventScroll: Boolean(fue) })
      primera.current = false
    }, 0)
    return () => clearTimeout(t)
  }, [params.apartado])

  const quitarResaltado = () => navegar(rutaManual(params.apartado ?? ''), { reemplazar: true })
  const partes = apartado ? indiceDe(apartado) : []

  return (
    <div className="op-manual-pantalla">
      <Cabecera titulo="Manual" acciones={(
        <Buscador grande atajo valor={consulta} alCambiar={setConsulta} campoRef={campo}
          alBajar={() => lista.current?.querySelector('a')?.focus()} />
      )} />

      <div className={`op-manual-rejilla${partes.length > 1 && !consulta ? ' op-manual-rejilla--con-partes' : ''}`}>
        <div className="op-manual-indice">
          <button type="button" className="op-manual-indice__boton" aria-expanded={indiceAbierto} aria-controls="op-manual-indice"
            onClick={() => setIndiceAbierto(!indiceAbierto)}>
            <span><small>Índice{apartado ? ` · ${apartado.grupo}` : ''}</small>{apartado?.titulo ?? 'Todos los apartados'}</span>
            <Icono nombre="desplegar" tam={18} />
          </button>
          <nav id="op-manual-indice" className="op-manual-indice__lista" data-abierto={indiceAbierto ? 'si' : 'no'} aria-label="Índice del manual">
            {GRUPOS_MANUAL.map((g) => (
              <div key={g} className="op-manual-indice__grupo">
                <p className="op-manual-indice__titulo" id={`mi-${g}`}>{g}</p>
                <ul aria-labelledby={`mi-${g}`}>
                  {LISTA.filter((a) => a.grupo === g).map((a) => (
                    <li key={a.clave}>
                      <a href={rutaManual(a.clave)} aria-current={a.clave === params.apartado ? 'page' : undefined}
                        onClick={(e) => { if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); ir(a.clave) }}>
                        {a.titulo}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="op-manual-principal">
          {consulta ? (
            <section className="op-tarjeta op-manual op-manual-articulo" aria-label="Resultados de la búsqueda">
              <Resultados consulta={consulta} listaRef={lista} alElegir={(d, q) => ir(d, q)} />
            </section>
          ) : apartado ? (
            <article ref={articulo} className="op-tarjeta op-manual op-manual-articulo" aria-labelledby="ap-titulo">
              <p className="op-manual__migas">{apartado.grupo}</p>
              <h2 ref={titulo} id="ap-titulo" className="op-manual__titulo" tabIndex={-1}>{apartado.titulo}</h2>
              {palabras.length ? (
                <p className="op-manual__resaltando">
                  <span>Resaltado: <mark className="op-manual__marca">{palabras.join(' ')}</mark></span>
                  <button type="button" className="op-boton op-boton--pequeno" onClick={quitarResaltado}>Quitar</button>
                </p>
              ) : null}
              <Articulo apartado={apartado} nivel={3} palabras={palabras} alEnlace={(d) => ir(d)} />
            </article>
          ) : (
            <section className="op-tarjeta op-manual op-manual-articulo" aria-labelledby="ap-titulo">
              {noExiste ? (
                <div className="op-aviso op-aviso--ambar" role="alert"><p>Este apartado no existe. Elige uno en el índice o búscalo.</p></div>
              ) : null}
              <h2 ref={titulo} id="ap-titulo" className="op-manual__titulo" tabIndex={-1}>Para qué sirve cada cosa</h2>
              <p className="op-manual__lead">Un apartado por pantalla del panel. En cada pantalla, el botón <strong>?</strong> abre el suyo sin salir de lo que estás haciendo.</p>
              {GRUPOS_MANUAL.map((g) => (
                <section key={g} className="op-manual__seccion" aria-labelledby={`mp-${g}`}>
                  <h3 className="op-manual__h" id={`mp-${g}`}>{g}</h3>
                  <dl className="op-manual__dl">
                    {LISTA.filter((a) => a.grupo === g).map((a) => (
                      <div key={a.clave} className="op-manual__opcion">
                        <dt><Marcas texto={`[[${a.clave}]]`} alEnlace={(d) => ir(d)} /></dt>
                        <dd><Marcas texto={primeraFrase(a.para)} alEnlace={(d) => ir(d)} /></dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </section>
          )}
        </div>

        {partes.length > 1 && !consulta ? (
          <nav className="op-manual-partes" aria-label="En este apartado">
            <p className="op-manual-indice__titulo">En este apartado</p>
            <ul>
              {partes.map((p) => (
                <li key={p.id}>
                  <a href={`#${p.id}`} onClick={(e) => { e.preventDefault(); ir(`${apartado.clave}#${p.id}`) }}>{p.titulo}</a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
    </div>
  )
}

/** La primera frase de un texto (para la portada del manual). */
function primeraFrase(s) {
  const m = String(s).match(/^.*?[.!?](?=\s|$)/)
  return m ? m[0] : s
}

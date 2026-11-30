// Panel de Outstand (/admin): estructura común del §3.0.
// - Menú lateral con las pantallas (desplegable en el móvil).
// - Barra superior fija: estado («Todo publicado» o «Cambios sin publicar»),
//   botón Publicar (con la revisión antes de publicar, §8.4), idioma de
//   edición (ES · EN · CA) y la persona que ha entrado.
// - Si la API responde 401/403: «Acceso no autorizado» y botón de salir.
//
// Este archivo y todo lo que importa se cargan con import() diferido desde
// src/admin/main.js: la web pública no los descarga.
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/tiktok-sans/standard.css'
import './admin.css'
import { crearCliente } from './api.js'
import { TOKEN_PESTANA } from './turno.js'
import { ContextoPanel, ContextoPublicacion, usePanel } from './contexto.js'
import { leerRuta, menuVisible, rutaDe, pantallaDelMenu, PANTALLAS } from './rutas.js'
import { IconoPantalla, Icono } from './componentes/Iconos.jsx'
import { Cargando, AvisoError } from './componentes/comun.jsx'
import Inicio from './pantallas/Inicio.jsx'
import Paginas from './pantallas/Paginas.jsx'
import EditorPagina from './pantallas/EditorPagina.jsx'
import { Bloques, EditorBloque, MenuPie } from './pantallas/Bloques.jsx'
import Trabajos from './pantallas/Trabajos.jsx'
import Blog from './pantallas/Blog.jsx'
import Medios from './pantallas/Medios.jsx'
import Marca from './pantallas/Marca.jsx'
import Legal from './pantallas/Legal.jsx'
import Cookies from './pantallas/Cookies.jsx'
import Idiomas from './pantallas/Idiomas.jsx'
import Newsletter from './pantallas/Newsletter.jsx'
import Mensajes from './pantallas/Mensajes.jsx'
import Ajustes from './pantallas/Ajustes.jsx'
import Seguridad from './pantallas/Seguridad.jsx'
import { NoEncontrada, SinAcceso } from './pantallas/Varias.jsx'
import VistaPrevia from './pantallas/VistaPrevia.jsx'
import Manual from './pantallas/Manual.jsx'
import { PanelAyuda } from './componentes/Ayuda.jsx'
import { usePublicacion, EstadoPublicacion, BotonPublicar, AvisoPublicacion, VentanaPublicar } from './componentes/Publicar.jsx'

const PANTALLA = {
  inicio: Inicio, paginas: Paginas, editor: EditorPagina, bloques: Bloques, bloque: EditorBloque, menu_pie: MenuPie,
  trabajos: Trabajos, blog: Blog, medios: Medios, marca: Marca, legal: Legal, cookies: Cookies, idiomas: Idiomas,
  newsletter: Newsletter, mensajes: Mensajes, ajustes: Ajustes, seguridad: Seguridad, manual: Manual,
  vista_previa: VistaPrevia, no_encontrada: NoEncontrada,
}

const CLAVE_IDIOMA = 'os_panel_idioma'
function idiomaGuardado() {
  try {
    const v = window.localStorage.getItem(CLAVE_IDIOMA)
    return ['es', 'en', 'ca'].includes(v) ? v : 'es'
  } catch {
    return 'es'
  }
}

/** Sale de Cloudflare Access (en local no hay sesión que cerrar). */
export const URL_SALIR = '/cdn-cgi/access/logout'

export function montar(raiz) {
  elegirIdentidadLocal()
  createRoot(raiz).render(<StrictMode><App /></StrictMode>)
}

/**
 * Solo para probar en local «dos personas a la vez»: /admin/?identidad=2 hace
 * que este navegador entre como la segunda identidad de desarrollo
 * (DEV_ADMIN_2_EMAIL); ?identidad=1 vuelve a la primera. La API solo hace caso
 * de esta cookie en local y en localhost (functions/api/admin/_middleware.js).
 */
function elegirIdentidadLocal() {
  const u = new URL(window.location.href)
  const n = u.searchParams.get('identidad')
  if (n !== '1' && n !== '2') return
  document.cookie = n === '2' ? 'os_identidad_local=2; path=/; SameSite=Strict' : 'os_identidad_local=; path=/; max-age=0; SameSite=Strict'
  u.searchParams.delete('identidad')
  window.history.replaceState(window.history.state, '', `${u.pathname}${u.search}${u.hash}`)
}

function App() {
  const [ruta, setRuta] = useState(() => leerRuta(window.location.pathname, window.location.search))
  const [sinAcceso, setSinAcceso] = useState(null)
  const [arranque, setArranque] = useState({ cargando: true, error: null })
  const [yo, setYo] = useState(null)
  const [estado, setEstado] = useState(null)
  const [idiomas, setIdiomas] = useState([])
  const [modulos, setModulos] = useState({ blog: true, trabajos: true, newsletter: false })
  const [nombres, setNombres] = useState({})
  const [idioma, setIdiomaEstado] = useState(idiomaGuardado)
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [desplegado, setDesplegado] = useState(desplegadoGuardado)
  // Panel lateral del «?» (manual): el apartado abierto, o null.
  const [ayuda, setAyuda] = useState(null)
  const abrirAyuda = useCallback((destino) => setAyuda(destino), [])
  const cerrarAyuda = useCallback(() => setAyuda(null), [])
  const alEscribir = useRef(() => {})
  const salirSinGuardar = useRef(null)

  const cliente = useMemo(() => crearCliente({
    // Turno de edición: cada escritura dice de qué pestaña viene.
    turno: TOKEN_PESTANA,
    alSinAcceso: (e) => setSinAcceso(e),
    alEscribir: (...a) => alEscribir.current(...a),
  }), [])

  const refrescarEstado = useCallback(() => {
    cliente.get('/estado').then((e) => setEstado(e), () => {})
  }, [cliente])
  alEscribir.current = refrescarEstado

  // Publicar (§8.3): la ventana con la revisión y el estado «Publicando… / Publicado ✓».
  // En local la web se genera en unos segundos (el chip no dice «1–3 minutos»).
  const publicacion = usePublicacion({ estado, refrescarEstado, local: yo?.entorno === 'local' })
  const [ventanaPublicar, setVentanaPublicar] = useState(false)
  const abrirPublicar = useCallback(() => setVentanaPublicar(true), [])

  const recargarIdiomas = useCallback(() => cliente.get('/idiomas').then((r) => setIdiomas(r.idiomas), () => {}), [cliente])
  const recargarModulos = useCallback(() => cliente.get('/ajustes').then((r) => setModulos(r.ajustes.modulos?.value ?? {}), () => {}), [cliente])

  const arrancar = useCallback(() => {
    setArranque({ cargando: true, error: null })
    Promise.all([cliente.get('/yo'), cliente.get('/estado'), cliente.get('/idiomas'), cliente.get('/ajustes'), cliente.get('/administradoras')])
      .then(([y, e, i, a, adm]) => {
        setYo(y)
        setEstado(e)
        setIdiomas(i.idiomas)
        setModulos(a.ajustes.modulos?.value ?? {})
        setNombres(Object.fromEntries(adm.administradoras.map((x) => [x.email, x.name || x.email])))
        setArranque({ cargando: false, error: null })
      })
      .catch((error) => setArranque({ cargando: false, error }))
  }, [cliente])
  useEffect(arrancar, [arrancar])

  // Navegación sin recargar la página.
  const navegar = useCallback((href, { reemplazar = false } = {}) => {
    if (salirSinGuardar.current && !salirSinGuardar.current(href)) return
    if (reemplazar) window.history.replaceState(null, '', href)
    else window.history.pushState(null, '', href)
    const u = new URL(href, window.location.origin)
    setRuta(leerRuta(u.pathname, u.search))
    setMenuAbierto(false)
    setAyuda(null)
  }, [])
  useEffect(() => {
    const alVolver = () => setRuta(leerRuta(window.location.pathname, window.location.search))
    window.addEventListener('popstate', alVolver)
    return () => window.removeEventListener('popstate', alVolver)
  }, [])

  // Al cambiar de pantalla, el foco va a su título (lectores de pantalla y teclado).
  const primeraVez = useRef(true)
  useEffect(() => {
    if (primeraVez.current) { primeraVez.current = false; return undefined }
    const t = setTimeout(() => {
      const h = document.querySelector('[data-titulo-pantalla]')
      if (h) h.focus({ preventScroll: false })
      window.scrollTo(0, 0)
    }, 0)
    return () => clearTimeout(t)
  }, [ruta.pantalla, ruta.params.id])

  // Título de la pestaña del navegador.
  useEffect(() => {
    const p = PANTALLAS[pantallaDelMenu(ruta.pantalla)]
    document.title = `${p ? p.titulo : 'Panel'} · Panel · Outstand`
  }, [ruta.pantalla])

  const setIdioma = useCallback((v) => {
    setIdiomaEstado(v)
    try { window.localStorage.setItem(CLAVE_IDIOMA, v) } catch { /* sin almacenamiento: solo esta sesión */ }
  }, [])

  const contexto = useMemo(() => ({
    cliente, yo, estado, refrescarEstado, idiomas, recargarIdiomas, modulos, recargarModulos, nombres, idioma, setIdioma, navegar, ruta, abrirAyuda, abrirPublicar,
    // Las pantallas con cambios sin guardar pueden avisar antes de salir
    // (reciben la dirección a la que se va: dentro de la misma pantalla no se pregunta).
    registrarSalida: (fn) => { salirSinGuardar.current = fn },
  }), [cliente, yo, estado, refrescarEstado, idiomas, recargarIdiomas, modulos, recargarModulos, nombres, idioma, setIdioma, navegar, ruta, abrirAyuda, abrirPublicar])

  if (sinAcceso) return <SinAcceso error={sinAcceso} />
  if (arranque.cargando) return <div className="op-panel op-panel--arranque"><Cargando texto="Cargando el panel…" /></div>
  if (arranque.error) {
    return (
      <div className="op-panel op-panel--arranque">
        <AvisoError error={arranque.error} alReintentar={arrancar} />
      </div>
    )
  }

  // La vista previa a pantalla completa va sin el menú ni la barra del panel (§8.2).
  if (ruta.pantalla === 'vista_previa') {
    return (
      <ContextoPanel.Provider value={contexto}>
        <VistaPrevia params={ruta.params} />
        {ayuda ? <div className="op-panel op-panel--capa"><PanelAyuda key={ayuda} destino={ayuda} alCerrar={cerrarAyuda} /></div> : null}
      </ContextoPanel.Provider>
    )
  }

  const Pantalla = PANTALLA[ruta.pantalla] ?? NoEncontrada
  const plegado = EN_EDITOR.includes(ruta.pantalla) && !desplegado
  // Una pantalla de un módulo apagado (por ejemplo, la Newsletter) no existe.
  const pantallaMenu = PANTALLAS[ruta.pantalla]
  const oculta = pantallaMenu?.modulo && modulos[pantallaMenu.modulo] !== true && ruta.pantalla !== 'newsletter'

  return (
    <ContextoPanel.Provider value={contexto}>
      <ContextoPublicacion.Provider value={publicacion}>
      <div className="op-panel">
        <a className="op-saltar" href="#contenido">Saltar al contenido</a>
        <BarraSuperior menuAbierto={menuAbierto} setMenuAbierto={setMenuAbierto} publicacion={publicacion} ventanaPublicar={ventanaPublicar} alPublicar={abrirPublicar} />
        <AvisoPublicacion publicacion={publicacion} />
        <div className={`op-cuerpo${plegado ? ' op-cuerpo--plegado' : ''}`}>
          <MenuLateral abierto={menuAbierto} actual={pantallaDelMenu(ruta.pantalla)} plegado={plegado}
            plegable={EN_EDITOR.includes(ruta.pantalla)} alAlternar={() => setDesplegado((v) => { const n = !v; guardarDesplegado(n); return n })} />
          <main id="contenido" className="op-contenido" tabIndex={-1}>
            {oculta ? <NoEncontrada modulo={pantallaMenu.modulo} /> : <Pantalla key={`${ruta.pantalla}:${ruta.params.id ?? ''}`} params={ruta.params} />}
          </main>
        </div>
        {ayuda ? <PanelAyuda key={ayuda} destino={ayuda} alCerrar={cerrarAyuda} /> : null}
        {ventanaPublicar ? (
          <VentanaPublicar cliente={cliente} estado={estado} publicacion={publicacion} alCerrar={() => setVentanaPublicar(false)}
            alPublicado={(r) => { setVentanaPublicar(false); publicacion.empezar(r) }} />
        ) : null}
      </div>
      </ContextoPublicacion.Provider>
    </ContextoPanel.Provider>
  )
}

function BarraSuperior({ menuAbierto, setMenuAbierto, publicacion, ventanaPublicar, alPublicar }) {
  const { estado, idiomas, idioma, setIdioma, yo, nombres, navegar } = usePanel()
  const persona = yo ? (yo.name || nombres[yo.email] || yo.email) : ''
  const local = yo?.entorno === 'local'
  const lista = idiomas.length ? idiomas : [{ code: 'es', name: 'Español', enabled: true }]
  return (
    <header className="op-barra">
      <button type="button" className="op-boton op-boton--icono op-barra__menu" aria-expanded={menuAbierto} aria-controls="op-menu"
        aria-label={menuAbierto ? 'Cerrar el menú' : 'Abrir el menú'} onClick={() => { if (!menuAbierto) window.scrollTo(0, 0); setMenuAbierto(!menuAbierto) }}>
        <Icono nombre={menuAbierto ? 'cerrar' : 'menu'} tam={22} />
      </button>
      <a href="/admin" className="op-barra__marca" onClick={(e) => { if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); navegar('/admin') }}>Outstand <span>panel</span></a>
      <div className="op-barra__estado">
        <span className="op-barra__chip" role="status" aria-live="polite"><EstadoPublicacion estado={estado} publicacion={publicacion} /></span>
        <BotonPublicar estado={estado} publicacion={publicacion} abierta={ventanaPublicar} alAbrir={alPublicar} />
      </div>
      <div className="op-barra__idioma" role="group" aria-labelledby="op-barra-idioma">
        <span id="op-barra-idioma" className="op-barra__etiqueta">Editando en</span>
        <span className="op-barra__idiomas">
          {lista.map((i) => (
            <button key={i.code} type="button" className={`op-barra__idio${i.enabled ? '' : ' op-barra__idio--prep'}`} aria-pressed={idioma === i.code}
              title={`${i.name}${i.enabled ? '' : ' · en preparación (no se ve en la web)'}`} onClick={() => setIdioma(i.code)}>
              {i.code.toUpperCase()}<span className="op-oculto"> · {i.name}{i.enabled ? '' : ' (en preparación)'}</span>
            </button>
          ))}
        </span>
      </div>
      <div className="op-barra__persona">
        <span className="op-barra__inicial" aria-hidden="true">{(persona || '?').trim().charAt(0).toUpperCase()}</span>
        <span className="op-barra__nombre" title={yo?.email}>{persona}</span>
        {local ? <span className="op-insignia op-insignia--lima" title="Identidad de desarrollo: solo en tu ordenador">Local</span> : <a className="op-boton op-boton--fantasma" href={URL_SALIR}>Salir</a>}
      </div>
    </header>
  )
}

// En el editor (de página y de bloque) el menú lateral se pliega a iconos para
// dar ancho a la vista previa (decisión 19). Se puede desplegar; se recuerda.
const EN_EDITOR = ['editor', 'bloque']
const CLAVE_DESPLEGADO = 'os_panel_menu_desplegado'
function desplegadoGuardado() {
  try { return window.localStorage.getItem(CLAVE_DESPLEGADO) === 'si' } catch { return false }
}
function guardarDesplegado(v) {
  try { window.localStorage.setItem(CLAVE_DESPLEGADO, v ? 'si' : 'no') } catch { /* solo esta sesión */ }
}

function MenuLateral({ abierto, actual, plegado = false, plegable = false, alAlternar }) {
  const { modulos, navegar } = usePanel()
  // Plegado: el nombre de cada icono sale en una etiqueta al pasar el ratón o con el foco.
  const [tip, setTip] = useState(null) // { texto, arriba }
  const verTip = (texto) => (e) => {
    if (!plegado) return
    const r = e.currentTarget.getBoundingClientRect()
    setTip({ texto, arriba: Math.round(r.top + r.height / 2) })
  }
  const quitarTip = () => setTip(null)
  useEffect(() => { if (!plegado) setTip(null) }, [plegado])
  const etiquetaPlegar = plegado ? 'Mostrar los nombres del menú' : 'Plegar el menú'
  return (
    <nav id="op-menu" className={`op-menu${plegado ? ' op-menu--plegado' : ''}`} data-abierto={abierto ? 'si' : 'no'} aria-label="Pantallas del panel"
      onScroll={quitarTip}>
      {menuVisible(modulos).map((g) => (
        <div key={g.grupo} className="op-menu__grupo">
          <p className="op-menu__titulo">{g.grupo}</p>
          <ul>
            {g.pantallas.map((p) => {
              const href = rutaDe(p.clave)
              return (
                <li key={p.clave}>
                  <a href={href} className="op-menu__enlace" aria-current={actual === p.clave ? 'page' : undefined}
                    onMouseEnter={verTip(p.titulo)} onMouseLeave={quitarTip} onFocus={verTip(p.titulo)} onBlur={quitarTip}
                    onClick={(e) => { if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); navegar(href) }}>
                    <IconoPantalla clave={p.clave} />
                    <span className="op-menu__texto">{p.titulo}</span>
                  </a>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      {plegable ? (
        <div className="op-menu__pie">
          <button type="button" className="op-boton op-menu__plegar" aria-expanded={!plegado} onClick={() => { setTip(null); alAlternar() }}
            onMouseEnter={verTip('Mostrar los nombres')} onMouseLeave={quitarTip} onFocus={verTip('Mostrar los nombres')} onBlur={quitarTip}>
            <Icono nombre={plegado ? 'riel' : 'riel_plegar'} />
            <span className={plegado ? 'op-oculto' : undefined}>{etiquetaPlegar}</span>
          </button>
        </div>
      ) : null}
      {tip ? <span className="op-menu__tip" aria-hidden="true" style={{ top: `${tip.arriba}px` }}>{tip.texto}</span> : null}
    </nav>
  )
}

// Medios (§3.10): la biblioteca de imágenes, como en la maqueta aprobada.
// - Subir arrastrando varias imágenes a la vez (o con «Subir imágenes»). Se
//   preparan en el navegador (src/admin/medios/preparar.js): 4 anchos en WebP,
//   sin datos de ubicación y con su color dominante; luego se suben de una en una.
// - Buscar por nombre y texto alternativo, y filtrar: en uso, sin usar, sin texto alternativo.
// - La ficha de cada imagen: nombre, texto alternativo en ES · EN · CA,
//   «Dónde se usa» (con enlace a cada sitio) y Borrar, solo si no se usa.
// «Cambiar imagen» desde una sección y su encuadre: componentes/CambiarImagen.jsx.
// Con /admin/medios?imagen=<id> («Editar en Medios») se abre con esa ficha.
import { useEffect, useMemo, useRef, useState } from 'react'
import { usePanel } from '../contexto.js'
import { AvisoError, Cabecera, Cargando, Confirmar, Enlace, ErrorCarga, Hecho, Insignia, Vacio, useAccion, useCarga } from '../componentes/comun.jsx'
import { tamano, urlMiniatura } from '../formato.js'
import { rutaDe } from '../rutas.js'
import { crearCola, textoFase } from '../medios/cola.js'
import { prepararArchivo } from '../medios/preparar.js'
import { ALT_RECOMENDADO, MAX_ALT, MAX_TITULO, TIPOS_ACEPTADOS } from '../../shared/medios.js'

const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const IDIOMAS = [['es', 'ES'], ['en', 'EN'], ['ca', 'CA']]

const FILTROS = [
  ['todas', 'Todas', () => true],
  ['en_uso', 'En uso', (m) => m.usos > 0],
  ['sin_usar', 'Sin usar', (m) => !m.usos],
  ['sin_alt', 'Sin texto alternativo', (m) => !m.alt?.es],
]

/** «Stands › 2. Galería», con el enlace a ese sitio del panel (o null). */
export function describirUso(u) {
  switch (u.tipo) {
    case 'seccion':
      return { texto: `${u.pagina} › ${u.numero ? `${u.numero}. ` : ''}${u.seccion}${u.oculta ? ' (oculta)' : ''}`, a: rutaDe('editor', { id: u.pagina_id, seccion: u.seccion_id }) }
    case 'bloque':
      return { texto: `Bloque global «${u.bloque}»`, a: u.clave === 'menu' || u.clave === 'pie' ? rutaDe('menu_pie') : rutaDe('bloque', { id: u.bloque_id }) }
    case 'pagina':
      return { texto: `${u.pagina} › Ajustes de la página (${u.campo === 'seo' ? 'imagen para compartir' : 'ficha'})`, a: rutaDe('editor', { id: u.pagina_id, pestana: 'ajustes' }) }
    case 'ajuste':
      if (u.clave === 'marca') return { texto: 'Marca › logos y favicon', a: rutaDe('marca') }
      if (u.clave === 'seo') return { texto: 'Ajustes › SEO (imagen para compartir)', a: rutaDe('ajustes') }
      return { texto: `Ajustes › ${u.clave}`, a: rutaDe('ajustes') }
    case 'articulo':
      return { texto: `Blog › «${u.articulo || 'Artículo sin título'}»`, a: rutaDe('blog') }
    case 'legal':
      return { texto: `Legal › «${u.pagina || u.clave}»`, a: rutaDe('legal') }
    case 'publicado':
      return { texto: 'La web publicada (hasta la próxima publicación)', a: null }
    case 'copia':
      return { texto: `Guardada para «Descartar cambios» de «${u.pagina || 'una página'}» (hasta la próxima publicación)`, a: null }
    default:
      return { texto: 'Otro sitio', a: null }
  }
}

const dimensionesDe = (m) => `${m.width} × ${m.height} px`
const anchosDe = (m) => (m.kind === 'svg' ? 'SVG (se adapta a cualquier tamaño)' : `${m.variants.length} ${m.variants.length === 1 ? 'tamaño' : 'tamaños'}: ${m.variants.map((v) => v.w).join(' · ')}`)

export default function Medios({ params = {} }) {
  const { cliente, refrescarEstado } = usePanel()
  const carga = useCarga('/media')
  const [buscar, setBuscar] = useState('')
  const [filtro, setFiltro] = useState('todas')
  const [elegido, setElegido] = useState(params.imagen ?? null)
  const [subidas, setSubidas] = useState([])
  const [arrastrando, setArrastrando] = useState(false)
  const [aviso, setAviso] = useState(null)
  const selector = useRef(null)
  const tituloFicha = useRef(null)
  const enfocarFicha = useRef(Boolean(params.imagen))

  // La cola se crea una vez; siempre llama a lo último de esta pantalla.
  const actual = useRef({})
  actual.current = { setDatos: carga.setDatos, refrescarEstado }
  const cola = useRef(null)
  if (!cola.current) {
    cola.current = crearCola({
      preparar: prepararArchivo,
      subir: (form) => cliente.subir('/media', form),
      alCambiar: setSubidas,
      alSubir: (medio) => {
        actual.current.setDatos((d) => (d ? { ...d, medios: [medio, ...d.medios.filter((m) => m.id !== medio.id)] } : d))
        setElegido((e) => e ?? medio.id)
        actual.current.refrescarEstado?.()
      },
    })
  }

  useEffect(() => {
    if (enfocarFicha.current && elegido && tituloFicha.current) {
      enfocarFicha.current = false
      tituloFicha.current.focus()
    }
  }, [elegido, carga.datos])

  const anadir = (archivos) => {
    if (!archivos?.length) return
    setAviso(null)
    cola.current.anadir(archivos)
  }

  // Arrastrar archivos sobre cualquier parte de la pantalla.
  const conArchivos = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files')
  const eventosArrastre = {
    onDragEnter: (e) => { if (conArchivos(e)) { e.preventDefault(); setArrastrando(true) } },
    onDragOver: (e) => { if (conArchivos(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' } },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setArrastrando(false) },
    onDrop: (e) => {
      if (!conArchivos(e)) return
      e.preventDefault()
      setArrastrando(false)
      anadir(e.dataTransfer.files)
    },
  }

  const medios = carga.datos?.medios ?? []
  const q = normalizar(buscar.trim())
  const [, , cumple] = FILTROS.find(([clave]) => clave === filtro)
  const visibles = medios.filter((m) => cumple(m) && (!q || normalizar(`${m.title} ${Object.values(m.alt ?? {}).join(' ')}`).includes(q)))
  const medioElegido = medios.find((m) => m.id === elegido) ?? null
  const cuantos = useMemo(() => Object.fromEntries(FILTROS.map(([clave, , f]) => [clave, medios.filter(f).length])), [medios])

  const acciones = (
    <>
      <button type="button" className="op-boton op-boton--principal" onClick={() => selector.current?.click()}>↑ Subir imágenes</button>
      <input
        ref={selector} type="file" multiple accept={TIPOS_ACEPTADOS} className="op-oculto" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { anadir(e.target.files); e.target.value = '' }}
      />
    </>
  )

  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Medios" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Medios" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>

  return (
    <div className={`op-medioteca${arrastrando ? ' op-medioteca--arrastrando' : ''}`} {...eventosArrastre}>
      <Cabecera
        titulo="Medios"
        descripcion={`${medios.length} ${medios.length === 1 ? 'imagen' : 'imágenes'} · arrastra fotos aquí desde tu ordenador, varias a la vez. Se preparan en tu navegador: 4 tamaños en WebP, sin datos de ubicación ni de la cámara.`}
        acciones={acciones}
      />
      {arrastrando ? <div className="op-medioteca__soltar" aria-hidden="true">Suelta las imágenes para subirlas</div> : null}

      <div className="op-medioteca__herramientas">
        <div className="op-campo op-campo--buscar">
          <label className="op-campo__etiqueta" htmlFor="md-buscar">Buscar por nombre o texto alternativo</label>
          <input id="md-buscar" className="op-entrada" type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        </div>
        <div className="op-medioteca__filtros" role="group" aria-label="Filtrar">
          {FILTROS.map(([clave, texto]) => (
            <button key={clave} type="button" className="op-chip" aria-pressed={filtro === clave} onClick={() => setFiltro(clave)}>
              {texto} <span className="op-chip__numero">{cuantos[clave]}</span>
            </button>
          ))}
        </div>
      </div>

      <ColaSubidas subidas={subidas} alLimpiar={() => cola.current.limpiar()} alVer={(id) => { enfocarFicha.current = true; setElegido(id) }} />
      {aviso ? <p className="op-aviso op-aviso--verde" role="status">{aviso}</p> : null}

      <div className="op-medioteca__cuerpo">
        <section className="op-medioteca__rejilla-zona" aria-label="Imágenes">
          {visibles.length === 0 ? (
            <Vacio>{medios.length === 0 ? 'Aún no hay imágenes. Arrastra aquí tus fotos o pulsa «Subir imágenes».' : 'No hay imágenes con ese nombre o ese filtro.'}</Vacio>
          ) : (
            <ul className="op-medioteca__rejilla">
              {visibles.map((m) => (
                <li key={m.id}>
                  <Tarjeta medio={m} elegida={m.id === elegido} alElegir={() => { enfocarFicha.current = true; setElegido(m.id) }} />
                </li>
              ))}
            </ul>
          )}
        </section>
        {medioElegido ? (
          <Ficha
            key={medioElegido.id}
            medio={medioElegido}
            refTitulo={tituloFicha}
            alCerrar={() => setElegido(null)}
            alCambiar={(m) => carga.setDatos((d) => ({ ...d, medios: d.medios.map((x) => (x.id === m.id ? { ...x, ...m } : x)) }))}
            alBorrar={(id, titulo) => {
              carga.setDatos((d) => ({ ...d, medios: d.medios.filter((x) => x.id !== id) }))
              setElegido(null)
              setAviso(`✓ Se ha borrado «${titulo}» con todos sus archivos.`)
              refrescarEstado?.()
            }}
          />
        ) : null}
      </div>
    </div>
  )
}

/** Las fotos muy alargadas (logos, bandas) se ven enteras; las demás llenan el hueco. */
const ajuste = (m) => (m.kind === 'svg' || m.width / m.height > 2 || m.height / m.width > 2 ? 'contain' : 'cover')

/**
 * Miniatura: mientras carga, el hueco tiene el color dominante; al cargar,
 * un fondo de cuadros (para que se vean los logos con transparencias).
 */
function Miniatura({ medio: m, ancho, clase }) {
  const [cargada, setCargada] = useState(false)
  const url = urlMiniatura(m, ancho)
  return (
    <span className={`${clase} op-miniatura${cargada ? ' op-miniatura--cargada' : ''}`} style={cargada ? undefined : { background: m.dominant_color ?? '#D5D9D0' }}>
      {url ? <img src={url} alt="" loading="lazy" width={m.width} height={m.height} style={{ objectFit: ajuste(m) }} onLoad={() => setCargada(true)} /> : null}
    </span>
  )
}

function Tarjeta({ medio: m, elegida, alElegir }) {
  return (
    <button type="button" className="op-tarjeta-medio" aria-pressed={elegida} onClick={alElegir}>
      <Miniatura medio={m} ancho={480} clase="op-tarjeta-medio__imagen" />
      <span className="op-tarjeta-medio__datos">
        <span className="op-tarjeta-medio__nombre">{m.title || 'Sin nombre'}</span>
        <span className="op-tarjeta-medio__insignias">
          {m.usos > 0 ? <Insignia tono="verde">En uso · {m.usos}</Insignia> : <Insignia tono="gris">Sin usar</Insignia>}
          {!m.alt?.es ? <Insignia tono="ambar">Sin texto alternativo</Insignia> : null}
        </span>
      </span>
    </button>
  )
}

function ColaSubidas({ subidas, alLimpiar, alVer }) {
  if (!subidas.length) return <div role="status" aria-live="polite" className="op-oculto" />
  const pendientes = subidas.filter((s) => !['lista', 'error'].includes(s.fase)).length
  return (
    <section className="op-subidas" aria-labelledby="md-subidas">
      <div className="op-subidas__cabecera">
        <h2 id="md-subidas" className="op-subtitulo">{pendientes ? `Subiendo ${pendientes} de ${subidas.length}` : `Subidas terminadas (${subidas.length})`}</h2>
        {!pendientes ? <button type="button" className="op-boton" onClick={alLimpiar}>Quitar de la lista</button> : null}
      </div>
      <ul className="op-subidas__lista" aria-live="polite">
        {subidas.map((s) => (
          <li key={s.id} className={`op-subidas__fila op-subidas__fila--${s.fase}`}>
            <span className="op-subidas__nombre">{s.nombre} <span className="op-ayuda">· {tamano(s.bytes)}</span></span>
            {s.fase === 'preparando' || s.fase === 'subiendo' ? (
              <span
                className="op-subidas__barra" role="progressbar" aria-label={`Progreso de ${s.nombre}`} aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={s.fase === 'subiendo' ? 90 : s.total ? Math.round((s.hecho / s.total) * 80) : 5}
              >
                <span style={{ width: `${s.fase === 'subiendo' ? 90 : s.total ? Math.round((s.hecho / s.total) * 80) : 5}%` }} />
              </span>
            ) : null}
            <span className="op-subidas__estado">{s.fase === 'lista' ? '✓ ' : s.fase === 'error' ? '✕ ' : ''}{textoFase(s)}</span>
            {s.avisos?.length ? <span className="op-ayuda op-subidas__aviso">{s.avisos.join(' ')}</span> : null}
            {s.fase === 'lista' && s.medio ? <button type="button" className="op-boton op-boton--pequeno" onClick={() => alVer(s.medio.id)}>Ver su ficha</button> : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Ficha({ medio, refTitulo, alCerrar, alCambiar, alBorrar }) {
  const { cliente, idiomas } = usePanel()
  const detalle = useCarga(`/media/${medio.id}`)
  const accion = useAccion()
  const borrado = useAccion()
  const [version, setVersion] = useState(medio.updated_at)
  const [guardado, setGuardado] = useState({ title: medio.title, alt: medio.alt ?? {} })
  const [borrador, setBorrador] = useState({ title: medio.title, alt: medio.alt ?? {} })
  const [idioma, setIdioma] = useState('es')
  const [confirmar, setConfirmar] = useState(false)
  const usos = detalle.datos?.usos ?? null
  const enUso = usos ? usos.length > 0 : medio.usos > 0
  const sucio = JSON.stringify(borrador) !== JSON.stringify(guardado)
  const porCampo = accion.error?.tipo === 'validacion' ? accion.error.porCampo : {}
  const activos = new Set((idiomas ?? []).filter((i) => i.enabled).map((i) => i.code))
  activos.add('es')
  const alt = borrador.alt?.[idioma] ?? ''

  const guardar = () => accion.ejecutar(async () => {
    const cambios = {}
    if (borrador.title !== guardado.title) cambios.title = borrador.title
    if (JSON.stringify(borrador.alt) !== JSON.stringify(guardado.alt)) cambios.alt = borrador.alt
    const r = await cliente.guardar(`/media/${medio.id}`, cambios, version)
    setVersion(r.medio.updated_at)
    const nuevo = { title: r.medio.title, alt: r.medio.alt ?? {} }
    setGuardado(nuevo)
    setBorrador(nuevo)
    alCambiar({ ...r.medio, usos: medio.usos })
  })

  const recargar = () => {
    accion.limpiar()
    cliente.get(`/media/${medio.id}`).then((r) => {
      setVersion(r.medio.updated_at)
      const nuevo = { title: r.medio.title, alt: r.medio.alt ?? {} }
      setGuardado(nuevo)
      setBorrador(nuevo)
      alCambiar(r.medio)
    }, () => {})
  }

  const borrar = () => borrado.ejecutar(async () => {
    await cliente.del(`/media/${medio.id}`, {})
    setConfirmar(false)
    alBorrar(medio.id, medio.title)
  }, 'Borrada')

  return (
    <aside className="op-ficha-medio" aria-labelledby="md-ficha-titulo">
      <div className="op-ficha-medio__cabecera">
        <h2 id="md-ficha-titulo" className="op-tarjeta__titulo" tabIndex={-1} ref={refTitulo}>{guardado.title || 'Imagen sin nombre'}</h2>
        <button type="button" className="op-boton op-boton--icono" aria-label="Cerrar la ficha" onClick={alCerrar}>✕</button>
      </div>
      <Miniatura medio={medio} ancho={960} clase="op-ficha-medio__vista" />
      <p className="op-ficha-medio__datos">
        <span>{dimensionesDe(medio)}</span>
        <span>{anchosDe(medio)}</span>
        <span>{tamano(medio.bytes)}</span>
        {medio.dominant_color ? <span className="op-ficha-medio__color">Color dominante <span className="op-muestra" style={{ background: medio.dominant_color }} aria-hidden="true" /> {medio.dominant_color}</span> : null}
      </p>

      <div className="op-campo">
        <label className="op-campo__etiqueta" htmlFor="md-nombre">Nombre (solo para el panel)</label>
        <input
          id="md-nombre" className="op-entrada" value={borrador.title} maxLength={MAX_TITULO} aria-invalid={porCampo.title ? 'true' : undefined}
          aria-describedby={porCampo.title ? 'md-nombre-error' : undefined} onChange={(e) => setBorrador((b) => ({ ...b, title: e.target.value }))}
        />
        {porCampo.title ? <p id="md-nombre-error" className="op-error-campo">{porCampo.title}</p> : null}
      </div>

      <div className="op-campo">
        <span className="op-campo__etiqueta" id="md-alt-etiqueta">Texto alternativo</span>
        <div className="op-pestanas op-pestanas--pequenas" role="tablist" aria-labelledby="md-alt-etiqueta">
          {IDIOMAS.map(([codigo, texto]) => (
            <button
              key={codigo} type="button" role="tab" id={`md-alt-${codigo}`} aria-selected={idioma === codigo} aria-controls="md-alt-panel"
              className="op-pestanas__boton" onClick={() => setIdioma(codigo)}
            >
              {texto}{!activos.has(codigo) ? <span className="op-oculto"> (en preparación)</span> : null}
              {borrador.alt?.[codigo] ? null : <span className="op-oculto"> (vacío)</span>}
            </button>
          ))}
        </div>
        <div id="md-alt-panel" role="tabpanel" aria-labelledby={`md-alt-${idioma}`}>
          <label className="op-oculto" htmlFor="md-alt">Texto alternativo en {IDIOMAS.find(([c]) => c === idioma)[1]}</label>
          <textarea
            id="md-alt" className="op-entrada" rows={3} maxLength={MAX_ALT} value={alt}
            aria-invalid={porCampo[`alt.${idioma}`] ? 'true' : undefined} aria-describedby="md-alt-ayuda"
            onChange={(e) => setBorrador((b) => ({ ...b, alt: { ...b.alt, [idioma]: e.target.value } }))}
          />
          {porCampo[`alt.${idioma}`] ? <p className="op-error-campo">{porCampo[`alt.${idioma}`]}</p> : null}
          <p id="md-alt-ayuda" className="op-ayuda">
            Describe lo que se ve, como se lo contarías a alguien por teléfono. {alt.length} / {ALT_RECOMENDADO} recomendados.
            {!activos.has(idioma) ? ` El ${idioma === 'en' ? 'inglés' : 'catalán'} está en preparación: puedes ir escribiéndolo.` : ''}
            {idioma !== 'es' && !alt ? ' Si lo dejas vacío, se usa el texto en español.' : ''}
          </p>
        </div>
      </div>

      <AvisoError error={accion.error} alRecargar={accion.error?.tipo === 'conflicto' ? recargar : undefined} queEs="esta imagen" />
      <div className="op-barra-guardar">
        <button type="button" className="op-boton op-boton--principal" onClick={guardar} disabled={accion.ocupado || !sucio}>{accion.ocupado ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" className="op-boton" onClick={() => { setBorrador(guardado); accion.limpiar() }} disabled={accion.ocupado || !sucio}>Descartar cambios</button>
        <Hecho texto={accion.hecho} />
      </div>

      <section className="op-ficha-medio__usos" aria-labelledby="md-usos">
        <h3 id="md-usos" className="op-subtitulo">Dónde se usa{usos ? ` · ${usos.length}` : ''}</h3>
        {detalle.error ? <ErrorCarga error={detalle.error} alReintentar={detalle.recargar} /> : null}
        {!usos && !detalle.error ? <Cargando texto="Buscando dónde se usa…" /> : null}
        {usos && usos.length === 0 ? <p className="op-ayuda">No se usa en ningún sitio.</p> : null}
        {usos && usos.length ? (
          <ul className="op-ficha-medio__lista-usos">
            {usos.map((u, i) => {
              const d = describirUso(u)
              return <li key={`${u.tipo}-${i}`}>{d.a ? <Enlace a={d.a}>{d.texto}</Enlace> : d.texto}</li>
            })}
          </ul>
        ) : null}
      </section>

      <div className="op-ficha-medio__borrar">
        <button
          type="button" className="op-boton op-boton--peligro-suave" disabled={enUso || !usos}
          aria-describedby="md-borrar-ayuda" onClick={() => { borrado.limpiar(); setConfirmar(true) }}
        >
          Borrar imagen
        </button>
        <p id="md-borrar-ayuda" className="op-ayuda">
          {enUso
            ? `No se puede borrar mientras se use. Cámbiala en ${usos?.length === 1 ? 'ese sitio' : `esos ${usos?.length ?? medio.usos} sitios`} y el botón se activará.`
            : 'Se borrará con todos sus tamaños. No se puede deshacer.'}
        </p>
      </div>

      {confirmar ? (
        <Confirmar
          titulo="¿Borrar esta imagen?" textoBoton="Borrar imagen" peligro ocupado={borrado.ocupado} error={borrado.error}
          alConfirmar={borrar} alCerrar={() => setConfirmar(false)}
        >
          <p>Se borrará «{guardado.title}» con {medio.variants.length === 1 ? 'su archivo' : `sus ${medio.variants.length} archivos`}. No se puede deshacer.</p>
        </Confirmar>
      ) : null}
    </aside>
  )
}

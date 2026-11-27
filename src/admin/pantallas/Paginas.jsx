// Páginas (§3.3): árbol Inicio · Servicios (con sus subservicios) · Trabajos
// (con sus trabajos) · Otras páginas · Blog. Por página: visible u oculta y
// cambios sin publicar. Nueva, duplicar, ocultar / mostrar, ordenar (Subir y
// Bajar; arrastrar llega en la fase 3) y borrar (con redirección).
import { useEffect, useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Enlace, Insignia, Panel, AvisoError, Confirmar, useCarga, useAccion, Hecho } from '../componentes/comun.jsx'
import NuevaPagina from '../componentes/NuevaPagina.jsx'
import { rutaDe } from '../rutas.js'

const TIPOS = { inicio: 'Inicio', servicio: 'Servicio', subservicio: 'Subservicio', pagina: 'Página', trabajo: 'Trabajo' }

/** Agrupa el árbol como en el §3.3. */
export function agrupar(paginas) {
  const hijas = (id) => paginas.filter((p) => p.parent_id === id).sort((a, b) => a.sort_order - b.sort_order)
  const raiz = paginas.filter((p) => !p.parent_id).sort((a, b) => a.sort_order - b.sort_order)
  const conHijas = (p) => ({ ...p, hijas: hijas(p.id).map(conHijas) })
  return [
    { titulo: 'Inicio', paginas: raiz.filter((p) => p.kind === 'inicio').map(conHijas) },
    { titulo: 'Servicios', paginas: raiz.filter((p) => p.kind === 'servicio').map(conHijas) },
    { titulo: 'Trabajos', paginas: raiz.filter((p) => p.system_key === 'trabajos').map(conHijas) },
    { titulo: 'Otras páginas', paginas: raiz.filter((p) => p.kind === 'pagina' && !['trabajos', 'blog'].includes(p.system_key)).map(conHijas) },
    { titulo: 'Blog', paginas: raiz.filter((p) => p.system_key === 'blog').map(conHijas) },
  ]
}

export default function Paginas() {
  const { cliente } = usePanel()
  const carga = useCarga('/paginas')
  const [nueva, setNueva] = useState(false)
  const [borrar, setBorrar] = useState(null)
  const accion = useAccion()

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('nueva')) setNueva(true)
  }, [])

  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Páginas" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Páginas" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const { paginas, plantillas } = carga.datos

  const hacer = (fn, texto) => accion.ejecutar(async () => { const r = await fn(); carga.recargar(); return r }, texto)
  const alternarVisible = (p) => hacer(() => cliente.guardar(`/paginas/${p.id}`, { visible: !p.visible }, p.updated_at), p.visible ? 'Ocultada' : 'Visible')
  const duplicar = (p) => hacer(() => cliente.post(`/paginas/${p.id}/duplicar`), 'Duplicada')
  /** Mueve una página entre sus hermanas del mismo grupo del árbol. */
  const mover = (p, grupo, delta) => {
    const hermanas = paginas.filter((x) => (x.parent_id ?? null) === (p.parent_id ?? null)).sort((a, b) => a.sort_order - b.sort_order)
    const delGrupo = grupo.map((x) => x.id)
    const i = delGrupo.indexOf(p.id)
    const vecina = delGrupo[i + delta]
    if (!vecina) return
    // Se intercambia con su vecina del mismo grupo (aunque entre las dos haya páginas de otro grupo).
    const ids = hermanas.map((x) => x.id)
    const a = ids.indexOf(p.id)
    const b = ids.indexOf(vecina)
    ;[ids[a], ids[b]] = [ids[b], ids[a]]
    hacer(() => cliente.put('/paginas/orden', { parent_id: p.parent_id ?? null, ids }), 'Orden guardado')
  }

  const fila = (p, grupo, nivel = 0) => (
    <li key={p.id} className="op-arbol__item">
      <div className={`op-arbol__fila op-arbol__fila--nivel${nivel}`}>
        <div className="op-arbol__nombre">
          <Enlace a={rutaDe('editor', { id: p.id })}>{p.internal_name}</Enlace>
          <span className="op-arbol__ruta">{p.path?.es ?? ''}</span>
          <span className="op-arbol__insignias">
            <Insignia>{TIPOS[p.kind]}</Insignia>
            {!p.visible ? <Insignia tono="gris">Oculta</Insignia> : null}
            {p.cambios_sin_publicar ? <Insignia tono="ambar">Cambios sin publicar</Insignia> : null}
            {!p.title?.en || !p.title?.ca ? <Insignia tono="gris" titulo="Título sin traducir (EN y CA están en preparación)">EN/CA pendientes</Insignia> : null}
          </span>
        </div>
        <div className="op-arbol__acciones">
          <button type="button" className="op-boton op-boton--icono" aria-label={`Subir ${p.internal_name}`} disabled={accion.ocupado || grupo[0]?.id === p.id} onClick={() => mover(p, grupo, -1)}>↑</button>
          <button type="button" className="op-boton op-boton--icono" aria-label={`Bajar ${p.internal_name}`} disabled={accion.ocupado || grupo.at(-1)?.id === p.id} onClick={() => mover(p, grupo, 1)}>↓</button>
          <button type="button" className="op-boton" disabled={accion.ocupado} onClick={() => alternarVisible(p)} aria-pressed={!p.visible}>{p.visible ? 'Ocultar' : 'Mostrar'}</button>
          <button type="button" className="op-boton" disabled={accion.ocupado || p.kind === 'inicio'} onClick={() => duplicar(p)}>Duplicar</button>
          <button type="button" className="op-boton op-boton--peligro-suave" disabled={accion.ocupado || Boolean(p.system_key) || p.hijas.length > 0}
            title={p.system_key ? 'La web necesita esta página' : p.hijas.length ? 'Tiene subpáginas' : undefined} onClick={() => setBorrar(p)}>Borrar</button>
        </div>
      </div>
      {p.hijas.length ? <ul className="op-arbol">{p.hijas.map((h) => fila(h, p.hijas, nivel + 1))}</ul> : null}
    </li>
  )

  return (
    <>
      <Cabecera titulo="Páginas" descripcion="Todas las páginas de la web. Ordenar arrastrando llega en la fase 3; mientras, con Subir y Bajar."
        acciones={<button type="button" className="op-boton op-boton--principal" onClick={() => setNueva(true)}>Nueva página</button>} />
      <AvisoError error={accion.error} alReintentar={carga.recargar} alRecargar={carga.recargar} />
      <Hecho texto={accion.hecho} />
      {agrupar(paginas).map((g) => (
        <Panel key={g.titulo} titulo={g.titulo} id={`pg-${g.titulo}`}>
          {g.paginas.length ? <ul className="op-arbol">{g.paginas.map((p) => fila(p, g.paginas))}</ul> : <p className="op-vacio">Ninguna.</p>}
        </Panel>
      ))}
      {nueva ? <NuevaPagina paginas={paginas} plantillas={plantillas.filter((x) => x.clave !== 'trabajo')} alCerrar={() => setNueva(false)} /> : null}
      {borrar ? <BorrarPagina pagina={borrar} paginas={paginas} alCerrar={() => setBorrar(null)} alBorrar={() => { setBorrar(null); carga.recargar() }} /> : null}
    </>
  )
}

/** Borrar una página: pregunta a dónde redirigir su URL (por defecto, la madre o Inicio). */
export function BorrarPagina({ pagina, paginas, alCerrar, alBorrar }) {
  const { cliente } = usePanel()
  const inicio = paginas.find((p) => p.kind === 'inicio')
  const [destino, setDestino] = useState(pagina.parent_id ?? inicio?.id ?? '')
  const accion = useAccion()
  const borrar = () => accion.ejecutar(async () => {
    const r = await cliente.del(`/paginas/${pagina.id}`, destino ? { redirigir_a: destino } : {})
    alBorrar()
    return r
  }, 'Borrada')
  return (
    <Confirmar titulo={`Borrar «${pagina.internal_name}»`} textoBoton="Borrar la página" peligro alConfirmar={borrar} alCerrar={alCerrar} ocupado={accion.ocupado} error={accion.error}>
      <p>Se borrará la página con todas sus secciones. No se puede deshacer.</p>
      <div className="op-campo">
        <label className="op-campo__etiqueta" htmlFor="bp-destino">Quien entre en {pagina.path?.es} irá a:</label>
        <select id="bp-destino" className="op-entrada" value={destino} onChange={(e) => setDestino(e.target.value)}>
          <option value="">(lo decide la publicación: la página madre o Inicio)</option>
          {paginas.filter((p) => p.id !== pagina.id).map((p) => <option key={p.id} value={p.id}>{p.internal_name} ({p.path?.es})</option>)}
        </select>
      </div>
    </Confirmar>
  )
}

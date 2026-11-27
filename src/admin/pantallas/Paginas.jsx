// Páginas (§3.3): árbol Inicio · Servicios (con sus subservicios) · Trabajos
// (con sus trabajos) · Otras páginas · Blog. Por página: visible u oculta y
// cambios sin publicar. Nueva, duplicar, ocultar / mostrar, ordenar
// (arrastrando por el asa ⠿ dentro de su grupo, o con Subir y Bajar) y borrar
// (con redirección).
import { useEffect, useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Enlace, Insignia, Panel, AvisoError, Confirmar, useCarga, useAccion, Hecho } from '../componentes/comun.jsx'
import NuevaPagina from '../componentes/NuevaPagina.jsx'
import { useArrastre, Asa } from '../componentes/Arrastre.jsx'
import { reordenarGrupo } from '../arrastre.js'
import { moverId } from '../formularios.js'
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
  /**
   * Ordena un grupo del árbol (los servicios, las subpáginas de un servicio…):
   * las demás hermanas (otros grupos con la misma madre) no se mueven.
   */
  const ordenar = (p, grupoNuevo) => {
    const hermanas = paginas.filter((x) => (x.parent_id ?? null) === (p.parent_id ?? null)).sort((a, b) => a.sort_order - b.sort_order)
    const ids = reordenarGrupo(hermanas.map((x) => x.id), grupoNuevo)
    return hacer(() => cliente.put('/paginas/orden', { parent_id: p.parent_id ?? null, ids }), 'Orden guardado')
  }
  const mover = (p, grupo, delta) => ordenar(p, moverId(grupo.map((x) => x.id), p.id, delta))

  const fila = (p, grupo, nivel, arrastre) => (
    <li key={p.id} className={`op-arbol__item${arrastre.clase(p.id)}`} {...arrastre.elemento(p.id)}>
      <div className={`op-arbol__fila op-arbol__fila--nivel${nivel}`}>
        {grupo.length > 1 ? <Asa {...arrastre.asa(p.id, p.internal_name)} /> : <span className="op-asa op-asa--hueco" aria-hidden="true" />}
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
      {p.hijas.length ? <ListaOrdenable grupo={p.hijas} nivel={nivel + 1} ocupado={accion.ocupado} ordenar={ordenar} fila={fila} /> : null}
    </li>
  )

  return (
    <>
      <Cabecera titulo="Páginas" descripcion="Todas las páginas de la web. Para cambiar el orden, arrastra por el asa ⠿ (dentro de su grupo) o usa ↑ ↓."
        acciones={<button type="button" className="op-boton op-boton--principal" onClick={() => setNueva(true)}>Nueva página</button>} />
      <AvisoError error={accion.error} alReintentar={carga.recargar} alRecargar={carga.recargar} />
      <Hecho texto={accion.hecho} />
      {agrupar(paginas).map((g) => (
        <Panel key={g.titulo} titulo={g.titulo} id={`pg-${g.titulo}`}>
          {g.paginas.length ? <ListaOrdenable grupo={g.paginas} nivel={0} ocupado={accion.ocupado} ordenar={ordenar} fila={fila} /> : <p className="op-vacio">Ninguna.</p>}
        </Panel>
      ))}
      {nueva ? <NuevaPagina paginas={paginas} plantillas={plantillas.filter((x) => x.clave !== 'trabajo')} alCerrar={() => setNueva(false)} /> : null}
      {borrar ? <BorrarPagina pagina={borrar} paginas={paginas} alCerrar={() => setBorrar(null)} alBorrar={() => { setBorrar(null); carga.recargar() }} /> : null}
    </>
  )
}

/** Una lista del árbol que se ordena arrastrando (cada grupo, por separado). */
function ListaOrdenable({ grupo, nivel, ocupado, ordenar, fila }) {
  const arrastre = useArrastre({
    ids: grupo.map((p) => p.id),
    desactivado: ocupado || grupo.length < 2,
    alSoltar: (nuevos) => ordenar(grupo[0], nuevos),
  })
  return <ul className="op-arbol" ref={arrastre.contenedor}>{grupo.map((p) => fila(p, grupo, nivel, arrastre))}</ul>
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

// Blog (§3.9). En esta fase, solo la lista de borradores y publicados (GET
// /api/admin/blog). El editor del artículo (anexo C.2 y C.3, con pestañas de
// idioma, «Publicar también en: EN · CA» y servicios relacionados) llega en la
// fase 7.
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Hueco, Insignia, Vacio, useCarga } from '../componentes/comun.jsx'
import { fecha } from '../formato.js'
import { enIdioma } from '../formularios.js'

export default function Blog() {
  const { idioma } = usePanel()
  const carga = useCarga('/blog')
  const acciones = <button type="button" className="op-boton op-boton--principal" disabled title="Llega en la fase 7">Nuevo artículo · fase 7</button>
  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Blog" acciones={acciones} /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Blog" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const articulos = carga.datos.articulos
  const grupos = [['Borradores', articulos.filter((a) => !a.published)], ['Publicados', articulos.filter((a) => a.published)]]
  return (
    <>
      <Cabecera titulo="Blog" descripcion="Artículos del blog." acciones={acciones} />
      {articulos.length === 0 ? <Vacio>Todavía no hay artículos.</Vacio> : grupos.map(([titulo, lista]) => (
        <section key={titulo} className="op-tarjeta" aria-label={titulo}>
          <h2 className="op-tarjeta__titulo">{titulo} ({lista.length})</h2>
          {lista.length === 0 ? <Vacio>Ninguno.</Vacio> : (
            <ul className="op-lista-simple">
              {lista.map((a) => (
                <li key={a.id}>
                  <strong>{enIdioma(a.title, idioma) || 'Sin título'}</strong>{' '}
                  <span className="op-arbol__ruta">/blog/{a.slug?.es ?? '…'}</span>{' '}
                  {a.locales.map((l) => <Insignia key={l}>{l.toUpperCase()}</Insignia>)}{' '}
                  <span className="op-ayuda">{a.published ? `Publicado el ${fecha(a.published_at)}` : `Creado el ${fecha(a.created_at)}`}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <Hueco fase={7} titulo="Editor de artículos">
        <p>Título, dirección, descripción, portada, cuerpo con el editor de texto enriquecido, idiomas del artículo y servicios relacionados.</p>
      </Hueco>
    </>
  )
}

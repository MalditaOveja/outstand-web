// Medios (§3.10). En esta fase, la biblioteca de imágenes con búsqueda
// (GET /api/admin/media). Subir arrastrando (WebP en 4 anchos, sin datos de
// ubicación), «dónde se usa», texto alternativo por idioma, encuadre y borrar
// llegan en la fase 3.
import { useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Hueco, Insignia, Vacio, useCarga } from '../componentes/comun.jsx'
import { urlMiniatura } from '../formato.js'

const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function Medios() {
  const { idioma } = usePanel()
  const carga = useCarga('/media')
  const [buscar, setBuscar] = useState('')
  const acciones = <button type="button" className="op-boton op-boton--principal" disabled title="Llega en la fase 3">Subir imágenes · fase 3</button>
  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Medios" acciones={acciones} /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Medios" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const q = normalizar(buscar.trim())
  const medios = carga.datos.medios.filter((m) => !q || normalizar(`${m.title} ${Object.values(m.alt ?? {}).join(' ')}`).includes(q))
  return (
    <>
      <Cabecera titulo="Medios" descripcion={`Biblioteca de imágenes (${carga.datos.medios.length}). Las fotos del modelo son provisionales: Outstand las sustituirá por las suyas.`} acciones={acciones} />
      <div className="op-campo op-campo--buscar">
        <label className="op-campo__etiqueta" htmlFor="md-buscar">Buscar por nombre o texto alternativo</label>
        <input id="md-buscar" className="op-entrada" type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      </div>
      {medios.length === 0 ? <Vacio>No hay imágenes{q ? ' con ese nombre' : ''}.</Vacio> : (
        <ul className="op-medios">
          {medios.map((m) => {
            const alt = m.alt?.[idioma] ?? m.alt?.es ?? ''
            return (
              <li key={m.id} className="op-medios__item">
                <img src={urlMiniatura(m, 480) ?? ''} alt={alt} loading="lazy" width={m.width} height={m.height} className="op-medios__img" />
                <p className="op-medios__nombre">{m.title || 'Sin nombre'}</p>
                <p className="op-ayuda">{m.width} × {m.height} px · {m.variants.length} tamaños</p>
                {!alt ? <Insignia tono="ambar">Sin texto alternativo</Insignia> : <p className="op-medios__alt">{alt}</p>}
              </li>
            )
          })}
        </ul>
      )}
      <Hueco fase={3} titulo="Subir, encuadrar y borrar">
        <p>Subir arrastrando varias imágenes, dónde se usa cada una, texto alternativo por idioma, punto focal y zoom, y borrar (bloqueado si está en uso).</p>
      </Hueco>
    </>
  )
}

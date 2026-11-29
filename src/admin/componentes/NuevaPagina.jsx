// Ventana «Nueva página» (§3.3): plantilla (§6.1), página madre si toca,
// nombre, título, dirección y «Añadir al menú principal».
import { useMemo, useState } from 'react'
import { AYUDA_VENTANA } from '../manual/indice.js'
import { usePanel } from '../contexto.js'
import Modal from './Modal.jsx'
import { AvisoError, useAccion } from './comun.jsx'
import { crearSlug } from '../../shared/paths.js'
import { rutaDe } from '../rutas.js'

/**
 * @param {object} p
 * @param {object[]} p.paginas     árbol de páginas (GET /paginas)
 * @param {object[]} p.plantillas  plantillas (GET /paginas)
 * @param {string} [p.plantillaFija]  p. ej. 'trabajo' desde la pantalla Trabajos
 */
export default function NuevaPagina({ paginas, plantillas, plantillaFija, alCerrar }) {
  const { cliente, navegar } = usePanel()
  const [plantilla, setPlantilla] = useState(plantillaFija ?? 'pagina')
  const [madre, setMadre] = useState('')
  const [nombre, setNombre] = useState('')
  const [direccion, setDireccion] = useState('')
  const [direccionTocada, setDireccionTocada] = useState(false)
  const [enMenu, setEnMenu] = useState(false)
  const accion = useAccion()
  const p = plantillas.find((x) => x.clave === plantilla)
  const madres = useMemo(() => {
    if (p?.madre === 'servicio') return paginas.filter((x) => x.kind === 'servicio')
    return []
  }, [p, paginas])
  const porCampo = accion.error?.tipo === 'validacion' ? accion.error.porCampo : {}
  const slug = direccionTocada ? direccion : crearSlug(nombre)

  const crear = () => accion.ejecutar(async () => {
    const cuerpo = { plantilla, internal_name: nombre.trim(), title: nombre.trim() ? { es: nombre.trim() } : undefined, slug: { es: slug }, en_menu: enMenu }
    if (p?.madre === 'servicio') cuerpo.parent_id = madre || null
    const r = await cliente.post('/paginas', cuerpo)
    alCerrar()
    navegar(rutaDe('editor', { id: r.pagina.id }))
    return r
  }, 'Creada')

  const errorDe = (c) => porCampo[c] ? <p className="op-error-campo" role="alert">{porCampo[c]}</p> : null
  return (
    <Modal titulo={plantillaFija === 'trabajo' ? 'Nuevo trabajo' : 'Nueva página'} alCerrar={alCerrar} ayuda={plantillaFija === 'trabajo' ? 'trabajos' : AYUDA_VENTANA.nueva_pagina}
      pie={(
        <>
          <button type="button" className="op-boton" onClick={alCerrar}>Cancelar</button>
          <button type="button" className="op-boton op-boton--principal" onClick={crear} disabled={accion.ocupado || !nombre.trim() || (p?.madre === 'servicio' && !madre)}>
            {accion.ocupado ? 'Creando…' : 'Crear y editar'}
          </button>
        </>
      )}>
      <div className="op-formulario">
        {!plantillaFija ? (
          <fieldset className="op-grupo">
            <legend className="op-grupo__titulo">Plantilla</legend>
            <p className="op-ayuda">La plantilla solo decide las secciones con las que nace la página; después todo se puede cambiar.</p>
            {plantillas.map((x) => (
              <label key={x.clave} className="op-opcion">
                <input type="radio" name="plantilla" value={x.clave} checked={plantilla === x.clave} onChange={() => { setPlantilla(x.clave); setMadre('') }} />
                <span><strong>{x.nombre}</strong><br /><span className="op-ayuda">{x.descripcion}</span></span>
              </label>
            ))}
            {errorDe('plantilla')}
          </fieldset>
        ) : null}
        {p?.madre === 'servicio' ? (
          <div className="op-campo">
            <label className="op-campo__etiqueta" htmlFor="np-madre">Servicio del que cuelga</label>
            <select id="np-madre" className="op-entrada" value={madre} onChange={(e) => setMadre(e.target.value)}>
              <option value="">— Elige un servicio —</option>
              {madres.map((m) => <option key={m.id} value={m.id}>{m.internal_name}</option>)}
            </select>
            {errorDe('parent_id')}
          </div>
        ) : null}
        {p?.madre === 'trabajos' ? <p className="op-ayuda">Cuelga de la página Trabajos.</p> : null}
        <div className="op-campo">
          <label className="op-campo__etiqueta" htmlFor="np-nombre">Nombre (también será el título en español)</label>
          <input id="np-nombre" className="op-entrada" type="text" maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} data-autofoco />
          {errorDe('internal_name')}
        </div>
        <div className="op-campo">
          <label className="op-campo__etiqueta" htmlFor="np-slug">Dirección <span className="op-idioma">ES</span></label>
          <input id="np-slug" className="op-entrada" type="text" maxLength={80} value={slug} spellCheck={false}
            onChange={(e) => { setDireccion(e.target.value.toLowerCase()); setDireccionTocada(true) }} />
          <p className="op-ayuda">Se propone a partir del nombre. Solo minúsculas sin tildes, números y guiones.</p>
          {errorDe('slug.es')}{errorDe('slug')}
        </div>
        {plantillaFija !== 'trabajo' ? (
          <label className="op-casilla">
            <input type="checkbox" checked={enMenu} onChange={(e) => setEnMenu(e.target.checked)} />
            <span>Añadir al menú principal</span>
          </label>
        ) : null}
        <p className="op-ayuda">La página nace oculta: no saldrá en la web hasta que la marques como visible y publiques.</p>
        <AvisoError error={accion.error?.tipo === 'validacion' && Object.keys(porCampo).length ? null : accion.error} />
      </div>
    </Modal>
  )
}

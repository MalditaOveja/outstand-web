// Dibuja un formulario a partir de los campos del catálogo o de los modelos
// (src/admin/formularios.js → describir). Cada control cambia el valor sin
// tocar el original y avisa con alCambiar(nuevoValor).
//
// - Los textos con formato («rico» y «rico_largo») se escriben con el editor de
//   texto con botones (EditorTexto.jsx); la API los sanea igual.
// - Las imágenes se cambian y se encuadran en la ventana «Cambiar imagen»
//   (CambiarImagen.jsx). Cada cambio de esa ventana llega con
//   alCambiar(valor, { etiqueta, paso: true }): es un paso de deshacer.
// - En solo lectura (turno de edición, SoloLectura.jsx) los campos se ven y se
//   recorren con Tab, pero no cambian: sin botones de listas ni de imágenes.
import { useId, useMemo, useState } from 'react'
import { usePanel } from '../contexto.js'
import {
  describir, fijar, fijarTraduccion, cambiarTipoEnlace, anadirElemento, quitarElemento, moverElemento,
  erroresDeCampo, erroresSinSitio, textoPlano, nombreEnLista, CAMPOS_ENLACE, NOMBRES_IDIOMA,
} from '../formularios.js'
import { urlMiniatura } from '../formato.js'
import CambiarImagen, { altDe } from './CambiarImagen.jsx'
import EditorTexto from './EditorTexto.jsx'
import { sanearHtml } from '../../shared/sanitize.js'
import { estiloEncuadre } from '../../shared/images.js'
import { proporcionesDe } from '../../shared/encuadre.js'
import { useSoloLectura, camposSoloLectura } from './SoloLectura.jsx'

/**
 * @param {object} p
 * @param {Record<string, object>} p.campos      campos del catálogo o del modelo
 * @param {object} p.valor                       valor actual (sin el prefijo)
 * @param {(v: object) => void} p.alCambiar
 * @param {string} [p.prefijo]                   prefijo de las rutas de error de la API ('content', 'design', 'value' o '')
 * @param {Record<string, string>} [p.porCampo]  errores de la API por campo
 * @param {string[]} [p.omitir]
 * @param {{ paginas?: object[], medios?: object[], anadirMedio?: Function, recargarMedios?: Function }} [p.referencias]  páginas y medios para los selectores
 * @param {{ tipo?: string, design?: object, donde?: string, uso?: string }} [p.contexto]  para «Cambiar imagen»: la sección (su
 *        tipo y diseño dan la proporción real del recorte) y «Stands › 2. Galería»
 */
export default function Formulario({ campos, valor, alCambiar, prefijo = '', porCampo = {}, omitir = [], referencias = {}, idioma: idiomaFijo, contexto = {}, historialPropio = false }) {
  const { idioma: idiomaPanel } = usePanel()
  const idioma = idiomaFijo ?? idiomaPanel
  const nodos = useMemo(() => describir(campos, valor, { prefijo, idioma, omitir }), [campos, valor, prefijo, idioma, omitir])
  const sinSitio = erroresSinSitio(porCampo, nodos)
  const quitarPrefijo = (partes) => (prefijo ? partes.slice(1) : partes)
  const sl = useSoloLectura()
  const ctx = {
    valor, alCambiar: sl ? () => sl.avisar() : alCambiar, sl, porCampo, idioma, quitarPrefijo, referencias, contexto, historialPropio,
    medios: new Map((referencias.medios ?? []).map((m) => [m.id, m])),
  }
  return (
    <div className="op-formulario">
      {sinSitio.length ? (
        <div className="op-aviso op-aviso--rojo" role="alert">
          <p>Hay datos que no son válidos:</p>
          <ul>{sinSitio.map((e) => <li key={e.campo}><code>{e.campo}</code>: {e.mensaje}</li>)}</ul>
        </div>
      ) : null}
      {nodos.map((n) => <Nodo key={n.ruta} nodo={n} ctx={ctx} />)}
    </div>
  )
}

function Nodo({ nodo, ctx }) {
  if (nodo.clase === 'grupo') return <Grupo nodo={nodo} ctx={ctx} />
  if (nodo.clase === 'lista') return <Lista nodo={nodo} ctx={ctx} />
  return <Campo nodo={nodo} ctx={ctx} />
}

function Grupo({ nodo, ctx }) {
  return (
    <fieldset className="op-grupo">
      <legend className="op-grupo__titulo">{nodo.etiqueta}</legend>
      {nodo.hijos.length ? nodo.hijos.map((h) => <Nodo key={h.ruta} nodo={h} ctx={ctx} />) : <p className="op-ayuda">Este tipo de página no tiene campos aquí.</p>}
    </fieldset>
  )
}

function Lista({ nodo, ctx }) {
  const partes = ctx.quitarPrefijo(nodo.partes)
  const errores = ctx.porCampo[nodo.ruta]
  return (
    <fieldset className="op-grupo op-lista">
      <legend className="op-grupo__titulo">
        {nodo.etiqueta} <span className="op-ayuda">({nodo.elementos.length} de {nodo.max}{nodo.min ? `, mínimo ${nodo.min}` : ''})</span>
      </legend>
      {errores ? <p className="op-error-campo" role="alert">{errores}</p> : null}
      {nodo.elementos.length === 0 ? <p className="op-ayuda">No hay ningún elemento.</p> : null}
      <ol className="op-lista__elementos">
        {nodo.elementos.map((el, i) => (
          <li key={el.id} className="op-lista__elemento">
            <div className="op-lista__cabecera">
              <span className="op-lista__numero">{i + 1}.</span>
              <span className="op-lista__resumen">{el.resumen || 'Sin texto'}</span>
              {ctx.sl ? null : (<span className="op-lista__acciones">
                <button type="button" className="op-boton op-boton--icono" disabled={i === 0} onClick={() => ctx.alCambiar(moverElemento(ctx.valor, partes, i, -1))} aria-label={`Subir el elemento ${i + 1}`}>↑</button>
                <button type="button" className="op-boton op-boton--icono" disabled={i === nodo.elementos.length - 1} onClick={() => ctx.alCambiar(moverElemento(ctx.valor, partes, i, 1))} aria-label={`Bajar el elemento ${i + 1}`}>↓</button>
                <button type="button" className="op-boton op-boton--icono" disabled={!nodo.puedeQuitar} onClick={() => ctx.alCambiar(quitarElemento(ctx.valor, partes, i))} aria-label={`Quitar el elemento ${i + 1}`}>✕</button>
              </span>)}
            </div>
            {el.hijos.map((h) => <Nodo key={h.ruta} nodo={h} ctx={ctx} />)}
          </li>
        ))}
      </ol>
      {ctx.sl ? null : (
        <button type="button" className="op-boton" disabled={!nodo.puedeAnadir} onClick={() => ctx.alCambiar(anadirElemento(ctx.valor, partes, nodo.campo))}>
          + Añadir {nodo.etiqueta.toLowerCase().startsWith('elementos') ? 'elemento' : 'a la lista'}
        </button>
      )}
    </fieldset>
  )
}

/** Etiqueta del campo, con el idioma si es traducible. */
function Etiqueta({ id, nodo, idioma }) {
  return (
    <label htmlFor={id} className="op-campo__etiqueta">
      {nodo.etiqueta}
      {nodo.obligatorio ? <span className="op-obligatorio" title="Obligatorio para publicar"> *</span> : null}
      {idioma ? <span className="op-idioma">{idioma.toUpperCase()}</span> : null}
    </label>
  )
}

function Errores({ lista, id }) {
  if (!lista.length) return null
  return <p className="op-error-campo" id={id} role="alert">{lista.map((e) => e.mensaje).join(' ')}</p>
}

function Campo({ nodo, ctx }) {
  const id = useId()
  const partes = ctx.quitarPrefijo(nodo.partes)
  const errores = erroresDeCampo(ctx.porCampo, nodo)
  const idError = errores.length ? `${id}-error` : undefined
  const idAyuda = nodo.ayuda ? `${id}-ayuda` : undefined
  const describe = [idAyuda, idError].filter(Boolean).join(' ') || undefined
  const comun = { id, 'aria-invalid': errores.length ? true : undefined, ...camposSoloLectura(ctx.sl, describe) }
  // select y casillas no tienen readOnly: se marcan para el lector de pantalla y no cambian.
  const comunSinNativo = { id, 'aria-invalid': errores.length ? true : undefined, ...camposSoloLectura(ctx.sl, describe, { nativo: false }) }
  const fijarValor = (v) => ctx.alCambiar(fijar(ctx.valor, partes, v))

  let control
  switch (nodo.control) {
    case 'html':
    case 'html_largo': {
      const perfil = nodo.control === 'html_largo' ? 'rico_largo' : 'rico'
      const idEtiqueta = `${id}-etq`
      control = (
        <>
          <p className="op-campo__etiqueta" id={idEtiqueta} onClick={() => document.getElementById(id)?.focus()}>
            {nodo.etiqueta}
            {nodo.obligatorio ? <span className="op-obligatorio" title="Obligatorio para publicar"> *</span> : null}
            <span className="op-idioma">{ctx.idioma.toUpperCase()}</span>
          </p>
          {/* key: al cambiar de idioma, la caja empieza de nuevo con el texto de ese idioma. */}
          <EditorTexto key={ctx.idioma} id={id} soloLectura={ctx.sl} idEtiqueta={idEtiqueta} nombre={nodo.etiqueta} valor={nodo.texto} perfil={perfil}
            marcadores={Boolean(nodo.marcadores)} historialPropio={ctx.historialPropio}
            referencias={ctx.referencias} idioma={ctx.idioma} donde={ctx.contexto.donde} describe={describe} invalido={errores.length > 0}
            marcador={nodo.referencia ? 'Escribe aquí la traducción…' : undefined}
            alCambiar={(html, o) => ctx.alCambiar(fijarTraduccion(ctx.valor, partes, ctx.idioma, html), o)} />
          {nodo.max && nodo.texto.length > nodo.max * 0.8 ? (
            <div className="op-campo__pie"><span className="op-contador">{nodo.texto.length} / {nodo.max} (con el formato)</span></div>
          ) : null}
          {nodo.referencia !== null && nodo.referencia !== undefined ? (
            <div className="op-referencia op-referencia--rica">
              <span>En español:</span>
              {nodo.referencia
                ? <div className="op-referencia__rica" dangerouslySetInnerHTML={{ __html: sanearHtml(nodo.referencia, { perfil, resolverEnlace: () => null }) }} />
                : <em>(vacío)</em>}
              {!nodo.texto ? <span> · sin traducir: se verá el español</span> : null}
            </div>
          ) : null}
        </>
      )
      break
    }
    case 'linea':
    case 'area': {
      const multilinea = nodo.control !== 'linea'
      const alEscribir = (e) => ctx.alCambiar(fijarTraduccion(ctx.valor, partes, ctx.idioma, e.target.value))
      control = (
        <>
          <Etiqueta id={id} nodo={nodo} idioma={ctx.idioma} />
          {multilinea ? (
            <textarea {...comun} className="op-entrada" rows={3}
              value={nodo.texto} onChange={alEscribir} maxLength={nodo.max} placeholder={nodo.referencia ? textoPlano(nodo.referencia) : undefined} />
          ) : (
            <input {...comun} type="text" className="op-entrada" value={nodo.texto} onChange={alEscribir} maxLength={nodo.max} placeholder={nodo.referencia ?? undefined} />
          )}
          <div className="op-campo__pie">
            {nodo.max ? <span className="op-contador">{nodo.texto.length} / {nodo.max}</span> : null}
          </div>
          {nodo.referencia !== null && nodo.referencia !== undefined ? (
            <p className="op-referencia"><span>En español:</span> {textoPlano(nodo.referencia) || <em>(vacío)</em>}{!nodo.texto ? ' · sin traducir: se verá el español' : ''}</p>
          ) : null}
        </>
      )
      break
    }
    case 'direcciones': {
      control = (
        <>
          <Etiqueta id={id} nodo={nodo} idioma={ctx.idioma} />
          <input {...comun} type="text" className="op-entrada" value={nodo.texto} spellCheck={false} autoCapitalize="off"
            onChange={(e) => ctx.alCambiar(fijarTraduccion(ctx.valor, partes, ctx.idioma, e.target.value.toLowerCase()))}
            placeholder={nodo.referencia ?? undefined} />
          <p className="op-ayuda">Solo minúsculas sin tildes, números y guiones.{ctx.idioma !== 'es' ? ' Si se deja vacía, se usa la española.' : ''}</p>
        </>
      )
      break
    }
    case 'seleccion':
      control = (
        <>
          <Etiqueta id={id} nodo={nodo} />
          <select {...comunSinNativo} className="op-entrada" value={nodo.efectivo ?? ''} onChange={(e) => fijarValor(e.target.value === '' ? undefined : e.target.value)}>
            {nodo.efectivo === undefined || !nodo.obligatorio ? <option value="">— Sin elegir —</option> : null}
            {nodo.opciones.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
          </select>
        </>
      )
      break
    case 'casilla':
      control = (
        <label className="op-casilla" htmlFor={id}>
          <input {...comunSinNativo} type="checkbox" checked={nodo.efectivo === true} onChange={(e) => fijarValor(e.target.checked)} />
          <span>{nodo.etiqueta}</span>
        </label>
      )
      break
    case 'numero':
      control = (
        <>
          <Etiqueta id={id} nodo={nodo} />
          <input {...comun} type="number" inputMode="numeric" className="op-entrada op-entrada--corta" min={nodo.min} max={nodo.max} step={1}
            value={nodo.efectivo ?? ''} onChange={(e) => fijarValor(e.target.value === '' ? undefined : Number(e.target.value))} />
        </>
      )
      break
    case 'cadena':
    case 'correo':
    case 'url':
    case 'ancla':
    case 'nif': {
      const tipo = nodo.control === 'correo' ? 'email' : nodo.control === 'url' ? 'url' : 'text'
      // Vacío: «sin valor» (las direcciones web y el NIF no admiten texto vacío).
      const vacio = nodo.control === 'url' || nodo.control === 'nif' ? undefined : ''
      control = (
        <>
          <Etiqueta id={id} nodo={nodo} />
          <input {...comun} type={tipo} className="op-entrada" value={nodo.valor ?? ''} maxLength={nodo.max} spellCheck={nodo.control === 'cadena'}
            placeholder={nodo.control === 'url' ? 'https://…' : nodo.control === 'nif' ? '12345678Z' : undefined}
            onChange={(e) => fijarValor(e.target.value === '' ? vacio : e.target.value)} />
        </>
      )
      break
    }
    case 'pagina':
      control = (
        <>
          <Etiqueta id={id} nodo={nodo} />
          <SelectorPagina {...comunSinNativo} valor={nodo.valor} paginas={ctx.referencias.paginas} alCambiar={(v) => fijarValor(v || undefined)} />
        </>
      )
      break
    case 'paginas':
      control = <SelectorPaginas nodo={nodo} ctx={ctx} alCambiar={fijarValor} idError={idError} />
      break
    case 'enlace':
      control = <Enlace nodo={nodo} ctx={ctx} partes={partes} idBase={id} />
      break
    case 'imagen':
    case 'medio':
      control = <Imagen nodo={nodo} ctx={ctx} partes={partes} idBase={id} />
      break
    default:
      control = <p className="op-error-campo">Campo sin control: {nodo.tipo}</p>
  }

  return (
    <div className={`op-campo op-campo--${nodo.control}`}>
      {control}
      {nodo.ayuda ? <p className="op-ayuda" id={idAyuda}>{nodo.ayuda}</p> : null}
      <Errores lista={errores} id={idError} />
    </div>
  )
}

const nombrePagina = (p) => `${p.internal_name}${p.path?.es ? ` (${p.path.es})` : ''}`

function SelectorPagina({ valor, paginas = [], alCambiar, ...resto }) {
  const existe = !valor || paginas.some((p) => p.id === valor)
  return (
    <select {...resto} className="op-entrada" value={valor ?? ''} onChange={(e) => alCambiar(e.target.value)}>
      <option value="">— Ninguna —</option>
      {!existe ? <option value={valor}>(página borrada: {valor})</option> : null}
      {paginas.map((p) => <option key={p.id} value={p.id}>{nombrePagina(p)}</option>)}
    </select>
  )
}

function SelectorPaginas({ nodo, ctx, alCambiar, idError }) {
  const elegidas = Array.isArray(nodo.valor) ? nodo.valor : []
  // Para la ficha de un trabajo, solo servicios y subservicios.
  const lista = (ctx.referencias.paginas ?? []).filter((p) => nodo.clave !== 'servicios' || ['servicio', 'subservicio'].includes(p.kind))
  return (
    <fieldset className="op-grupo op-grupo--compacto" aria-describedby={idError}>
      <legend className="op-campo__etiqueta">{nodo.etiqueta} <span className="op-ayuda">(hasta {nodo.max})</span></legend>
      {lista.length === 0 ? <p className="op-ayuda">No hay páginas para elegir.</p> : null}
      {lista.map((p) => {
        const marcada = elegidas.includes(p.id)
        return (
          <label key={p.id} className="op-casilla">
            <input type="checkbox" checked={marcada} disabled={!ctx.sl && !marcada && elegidas.length >= nodo.max} {...camposSoloLectura(ctx.sl, undefined, { nativo: false })}
              onChange={(e) => {
                const nuevas = e.target.checked ? [...elegidas, p.id] : elegidas.filter((x) => x !== p.id)
                alCambiar(nuevas.length ? nuevas : undefined)
              }} />
            <span>{nombrePagina(p)}</span>
          </label>
        )
      })}
    </fieldset>
  )
}

function Enlace({ nodo, ctx, partes, idBase }) {
  const enlace = nodo.valor && typeof nodo.valor === 'object' ? nodo.valor : null
  const tipo = enlace?.tipo ?? ''
  const fijarEnlace = (v) => ctx.alCambiar(fijar(ctx.valor, partes, v))
  const fijarParte = (clave, v) => fijarEnlace({ ...enlace, [clave]: v === '' ? undefined : v })
  const etiqueta = enlace?.etiqueta && typeof enlace.etiqueta === 'object' ? enlace.etiqueta : {}
  const textoEtiqueta = etiqueta[ctx.idioma] ?? ''
  const sl = camposSoloLectura(ctx.sl)
  const slSelect = camposSoloLectura(ctx.sl, undefined, { nativo: false })
  return (
    <fieldset className="op-grupo op-grupo--compacto">
      <legend className="op-campo__etiqueta">{nodo.etiqueta}{nodo.obligatorio ? <span className="op-obligatorio"> *</span> : null}</legend>
      <label className="op-campo__etiqueta" htmlFor={`${idBase}-tipo`}>Tipo de enlace</label>
      <select id={`${idBase}-tipo`} {...slSelect} className="op-entrada" value={tipo} onChange={(e) => fijarEnlace(cambiarTipoEnlace(enlace, e.target.value))}>
        <option value="">{nodo.obligatorio ? '— Elige —' : 'Sin enlace'}</option>
        {nodo.tiposEnlace.map((t) => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}
      </select>
      {tipo === 'pagina' ? (
        <>
          <label className="op-campo__etiqueta" htmlFor={`${idBase}-pag`}>Página</label>
          <SelectorPagina id={`${idBase}-pag`} {...slSelect} valor={enlace.page_id} paginas={ctx.referencias.paginas} alCambiar={(v) => fijarParte('page_id', v)} />
        </>
      ) : null}
      {['url', 'correo', 'telefono'].includes(tipo) ? (
        <>
          <label className="op-campo__etiqueta" htmlFor={`${idBase}-url`}>{tipo === 'url' ? 'Dirección (https://… o /ruta)' : tipo === 'correo' ? 'Correo' : 'Teléfono'}</label>
          <input id={`${idBase}-url`} {...sl} className="op-entrada" type={tipo === 'correo' ? 'email' : tipo === 'telefono' ? 'tel' : 'text'} value={enlace.url ?? ''} onChange={(e) => fijarParte('url', e.target.value)} />
        </>
      ) : null}
      {tipo && CAMPOS_ENLACE[tipo].includes('ancla') ? (
        <>
          <label className="op-campo__etiqueta" htmlFor={`${idBase}-ancla`}>Ancla {tipo === 'pagina' ? '(opcional)' : ''}</label>
          <input id={`${idBase}-ancla`} {...sl} className="op-entrada" type="text" value={enlace.ancla ?? ''} onChange={(e) => fijarParte('ancla', e.target.value.toLowerCase())} placeholder="precios" />
        </>
      ) : null}
      {tipo ? (
        <>
          <label className="op-campo__etiqueta" htmlFor={`${idBase}-etq`}>Texto del enlace <span className="op-idioma">{ctx.idioma.toUpperCase()}</span></label>
          <input id={`${idBase}-etq`} {...sl} className="op-entrada" type="text" maxLength={80} value={textoEtiqueta}
            placeholder={ctx.idioma !== 'es' ? etiqueta.es : tipo === 'pagina' ? 'Si se deja vacío, el título de la página' : undefined}
            onChange={(e) => {
              const nueva = { ...etiqueta }
              if (e.target.value) nueva[ctx.idioma] = e.target.value
              else delete nueva[ctx.idioma]
              fijarEnlace({ ...enlace, etiqueta: Object.keys(nueva).length ? nueva : undefined })
            }} />
        </>
      ) : null}
    </fieldset>
  )
}

/** Qué uso tiene un campo de imagen fuera de las secciones (por su ruta). */
export function usoDeImagen(partes) {
  const claves = partes.filter((p) => typeof p === 'string')
  if (claves.includes('seo')) return 'seo'
  if (claves.at(-1) === 'portada') return 'portada'
  if (claves[0] === 'meta') return 'ficha'
  return undefined
}

function Imagen({ nodo, ctx, partes, idBase }) {
  const [abierta, setAbierta] = useState(false)
  const esMedio = nodo.control === 'medio'
  const id = esMedio ? nodo.valor : nodo.valor?.media
  const medio = id ? ctx.medios.get(id) : null
  const url = urlMiniatura(medio, 480)
  const alt = altDe(medio, ctx.idioma)
  const campo = nodo.campo ?? { tipo: esMedio ? 'medio' : 'imagen' }
  const decorativa = !esMedio && (campo.decorativa === 'siempre' || nodo.valor?.decorativa === true)
  const enLista = nombreEnLista(nodo.etiqueta, ctx.valor, partes)
  const donde = [ctx.contexto.donde, enLista].filter(Boolean).join(' › ')
  const proporciones = esMedio || campo.encuadre === false
    ? { recorta: false, nota: 'Se ve entera: no tiene encuadre.' }
    : proporcionesDe({ tipo: ctx.contexto.tipo, design: ctx.contexto.design, clave: nodo.clave, uso: ctx.contexto.tipo ? undefined : ctx.contexto.uso ?? usoDeImagen(partes) })
  const cambiar = (nuevo, o) => ctx.alCambiar(fijar(ctx.valor, partes, nuevo), o)
  const conEncuadre = !esMedio && campo.encuadre !== false && proporciones.recorta !== false

  let estado = null
  if (id && !medio) estado = <p className="op-error-campo">Esta imagen ya no está en la biblioteca. Elige otra.</p>
  else if (medio && !esMedio) {
    estado = decorativa ? <p className="op-ayuda">Decorativa: en la web sale sin texto alternativo.</p>
      : campo.alt ? <p className="op-ayuda">{campo.alt}</p>
        : alt ? <p className="op-ayuda op-imagen__alt">Texto alternativo: «{alt}»</p>
          : <p className="op-imagen__aviso">Sin texto alternativo: escríbelo en Medios o márcala como decorativa.</p>
  }

  return (
    <div className="op-imagen">
      <p className="op-campo__etiqueta" id={`${idBase}-etq`}>{nodo.etiqueta}{nodo.obligatorio ? <span className="op-obligatorio"> *</span> : null}</p>
      <div className="op-imagen__fila">
        {url ? (
          <span className={`op-imagen__miniatura${esMedio || !conEncuadre ? ' op-imagen__miniatura--entera' : ''}`}>
            <img src={url} alt="" loading="lazy" style={conEncuadre ? estiloEncuadre(nodo.valor) : undefined} />
          </span>
        ) : <div className="op-imagen__miniatura op-imagen__miniatura--vacia">{id ? 'No está en la biblioteca' : 'Sin imagen'}</div>}
        <div className="op-imagen__datos">
          <p className="op-imagen__nombre">{medio ? medio.title || 'Imagen sin nombre' : id ? `Imagen ${id}` : 'Sin imagen'}</p>
          {estado}
          {conEncuadre && medio && nodo.valor ? <p className="op-ayuda">Encuadre: {Math.round(nodo.valor.x ?? 50)} % · {Math.round(nodo.valor.y ?? 50)} % · zoom {Math.round((nodo.valor.zoom ?? 1) * 100)} %</p> : null}
          {ctx.sl ? null : (<div className="op-imagen__acciones">
            <button type="button" className="op-boton" onClick={() => setAbierta(true)} aria-describedby={`${idBase}-etq`}>
              {id ? (conEncuadre ? 'Cambiar imagen y encuadre' : 'Cambiar imagen') : 'Elegir imagen'}
            </button>
            {id && !nodo.obligatorio ? (
              <button type="button" className="op-boton op-boton--peligro-suave" aria-describedby={`${idBase}-etq`}
                onClick={() => cambiar(undefined, { etiqueta: 'Quitar imagen', paso: true })}>Quitar</button>
            ) : null}
          </div>)}
        </div>
      </div>
      {abierta && !ctx.sl ? (
        <CambiarImagen campo={campo} valor={nodo.valor} alCambiar={cambiar} alCerrar={() => setAbierta(false)}
          donde={donde} proporciones={proporciones} referencias={ctx.referencias} idioma={ctx.idioma} />
      ) : null}
    </div>
  )
}

export { NOMBRES_IDIOMA }

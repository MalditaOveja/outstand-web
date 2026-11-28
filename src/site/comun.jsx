// Piezas comunes de las secciones: envoltorio con las opciones de diseño
// (§5.2), textos por idioma, imágenes, enlaces y botones.
import { Fragment } from 'react'
import { useSitio } from './contexto.js'
import { t, textoInterfaz } from '../shared/i18n.js'
import { atributosImagen, atributosMedio, atributosImagenTexto } from '../shared/images.js'
import { atributosExterno } from '../shared/links.js'
import { sanearHtml, enlacePagina } from '../shared/sanitize.js'
import { claseFondo } from '../shared/theme.js'
import { disenoPorDefecto } from '../shared/schemas/index.js'

/** Une clases y quita las vacías. */
export const cx = (...c) => c.filter(Boolean).join(' ')

/** Diseño de una sección con los valores por defecto de su tipo. */
export function diseno(tipo, design = {}) {
  return { ...disenoPorDefecto(tipo), ...design }
}

/** Texto en el idioma actual (con el español de respaldo). */
export function useT() {
  const { idioma, interfaz } = useSitio()
  const tr = (valor) => t(valor, idioma)
  tr.interfaz = (clave) => textoInterfaz(clave, idioma, interfaz)
  return tr
}

/**
 * Texto con saltos de línea (campos «parrafo»): «a\nb» → a <br>b. El espacio
 * antes del <br> no se ve, pero permite quitar el salto en el móvil con CSS
 * (en frases cortas como la de la llamada a la acción) sin pegar las palabras.
 */
export function ConSaltos({ texto }) {
  const lineas = String(texto ?? '').split(/\r?\n/)
  return lineas.map((l, i) => <Fragment key={i}>{i > 0 ? <>{' '}<br /></> : null}{l}</Fragment>)
}

/**
 * HTML de un campo «rico» o «rico_largo», saneado otra vez antes de dibujarlo.
 * Al dibujarlo, los enlaces a páginas («pagina:<id>») pasan a su dirección en
 * este idioma (si la página está borrada u oculta, queda el texto sin enlace) y
 * las imágenes de la biblioteca reciben srcset, sizes, width y height.
 */
export function Html({ html, perfil = 'rico', className, como: Como = 'div' }) {
  const { sitio, idioma, enlazar, baseMedios } = useSitio()
  const limpio = sanearHtml(html ?? '', {
    perfil,
    resolverEnlace: (href) => {
      const p = enlacePagina(href)
      if (p) return enlazar.aPagina(p.id, p.ancla)
      return href.startsWith('/') ? enlazar.aRuta(href) : href
    },
    resolverImagen: (src, alt) => atributosImagenTexto(src, alt, sitio.medios, { idioma, base: baseMedios }),
  })
  if (!limpio) return null
  return <Como className={className} dangerouslySetInnerHTML={{ __html: limpio }} />
}

/**
 * Sección con las opciones de diseño comunes (§5.2): fondo (a sangre o en
 * caja), espaciado, sin espacio arriba/abajo, alineación, anchura y
 * mayúsculas del título y ancla.
 */
export function Seccion({ id, tipo, design, children, className, etiqueta, como: Como = 'section', sinCaja = false }) {
  const d = design
  const caja = d.extension === 'caja' && !sinCaja
  const clases = cx(
    'os-sec',
    `os-sec--${tipo.replace(/_/g, '-')}`,
    caja ? 'os-sec--caja' : claseFondo(d.fondo),
    `os-esp--${d.espaciado ?? 'normal'}`,
    d.sin_espacio_arriba && 'os-sin-arriba',
    d.sin_espacio_abajo && 'os-sin-abajo',
    `os-al--${d.alineacion === 'izquierda' ? 'izquierda' : 'centrada'}`,
    d.anchura_titulo === 'ancha' && 'os-titulo-ancho',
    d.mayusculas && 'os-mayus',
    className,
  )
  return (
    <Como id={d.ancla || undefined} className={clases} data-seccion={id} aria-label={etiqueta || undefined}>
      {caja ? <div className={cx('os-caja', claseFondo(d.fondo))}>{children}</div> : children}
    </Como>
  )
}

/** Título de sección (h2) a partir de un campo «parrafo». */
export function Titulo({ valor, nivel = 2, className }) {
  const tr = useT()
  const texto = tr(valor)
  if (!texto) return null
  const H = `h${nivel}`
  return <H className={cx('os-titulo', className)}><ConSaltos texto={texto} /></H>
}

/** Párrafo de un campo «parrafo» (o nada si está vacío). */
export function Parrafo({ valor, className }) {
  const tr = useT()
  const texto = tr(valor)
  if (!texto) return null
  return <p className={className}><ConSaltos texto={texto} /></p>
}

/**
 * Imagen de un campo «imagen» con srcset, encuadre y carga diferida.
 * `sizes`: lo que ocupa en pantalla; `prioridad`: la primera imagen de la página;
 * `encuadre={false}`: se ve entera (logos), sin punto focal ni zoom;
 * `ruta`: dónde está el campo en el contenido de la sección (['imagenes', 0, 'imagen']).
 * Solo en la vista previa del panel sale como data-os-imagen, para que un clic
 * en la foto abra «Cambiar imagen»; en la web pública no sale.
 */
export function Imagen({ campo, sizes, prioridad = false, className, decorativa, alt, encuadre = true, ruta }) {
  const { sitio, idioma, baseMedios, modo } = useSitio()
  const medio = campo?.media ? sitio.medios[campo.media] : null
  const a = atributosImagen(campo, medio, { idioma, base: baseMedios, sizes, prioridad, decorativa, encuadre })
  const marca = ruta && modo !== 'publico' ? { 'data-os-imagen': JSON.stringify(ruta) } : null
  if (!a) return <span className={cx('os-img-vacia', className)} aria-hidden="true" {...marca} />
  if (alt && !a.alt) a.alt = alt
  return <img className={cx('os-img', className)} {...a} {...marca} />
}

/** Logo o favicon (id de la biblioteca, sin encuadre). */
export function ImagenMedio({ id, sizes, prioridad = false, className, alt }) {
  const { sitio, idioma, baseMedios } = useSitio()
  const a = atributosMedio(id, sitio.medios[id], { idioma, base: baseMedios, sizes, prioridad })
  if (!a) return null
  if (alt !== undefined) a.alt = alt
  return <img className={className} {...a} />
}

/** Enlace del catálogo. Si no se puede resolver (página borrada u oculta), solo el contenido. */
export function Enlace({ enlace, className, children, sinEnlace = 'span', ...resto }) {
  const { enlazar } = useSitio()
  const e = enlazar.resolver(enlace)
  if (!e) {
    if (sinEnlace === null) return null
    const Sin = sinEnlace
    return <Sin className={className}>{children}</Sin>
  }
  return <a href={e.href} className={className} {...atributosExterno(e.externo)} {...resto}>{children ?? e.etiqueta}</a>
}

/** Botón (enlace con forma de píldora): colores automáticos según el fondo (§4.2). */
export function Boton({ enlace, className }) {
  const { enlazar } = useSitio()
  const e = enlazar.resolver(enlace)
  if (!e || !e.etiqueta) return null
  return (
    <a href={e.href} className={cx('os-boton', className)} {...atributosExterno(e.externo)}>{e.etiqueta}</a>
  )
}

/** Atributos de carga de las imágenes de una sección según su posición en la página. */
export const esPrioritaria = (indice) => indice <= 1

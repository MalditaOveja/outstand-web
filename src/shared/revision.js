// Revisión antes de publicar (especificación §8.4). JavaScript puro: la usan
// la API (para enseñarla y para no publicar si hay algo rojo) y las pruebas.
//
// Impiden publicar (rojo):
//  - dos páginas, artículos o páginas legales con la misma dirección;
//  - falta un contenido obligatorio en español;
//  - un enlace interno apunta a una página borrada.
// Avisos (ámbar; se puede publicar confirmando):
//  - textos sin traducir en idiomas activos;
//  - imágenes sin texto alternativo que no están marcadas como decorativas;
//  - páginas sin título o descripción para buscadores;
//  - páginas sin título principal (h1) o con más de uno;
//  - contraste por debajo del mínimo (§4.3);
//  - enlaces a páginas ocultas (se quitarán de la web);
//  - textos de relleno («[PENDIENTE» o «lorem ipsum»);
//  - datos legales incompletos (titulares, correo).
//
// Cada aviso dice dónde está y lleva un enlace a la pantalla del panel donde se
// arregla. Solo se revisa lo que sale en la web: páginas publicadas, secciones
// visibles, los bloques que usan y los ajustes que se ven en la web.
import { esquemaDe, TIPOS_H1 } from './schemas/index.js'
import { IDIOMA_POR_DEFECTO, esRelleno, textosSinTraducir } from './i18n.js'
import { publicada, idiomasActivos, madres } from './sitio.js'
import { revisarContraste } from './theme.js'
import { RE_ENLACE_PAGINA } from './sanitize.js'

const ADMIN = '/admin'
const enlaceEditor = (id, seccion) => `${ADMIN}/paginas/${encodeURIComponent(id)}${seccion ? `?seccion=${encodeURIComponent(seccion)}` : ''}`
const enlaceAjustesPagina = (id) => `${ADMIN}/paginas/${encodeURIComponent(id)}/ajustes`
const enlaceBloque = (id) => `${ADMIN}/bloques/${encodeURIComponent(id)}`
const MAX_ELEMENTOS = 12
// Ajustes que se ven en la web (la newsletter y el banner están apagados: fases 8 y 9).
const AJUSTES_PUBLICOS = ['general', 'seo', 'formulario', 'interfaz']

const textoPlano = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim()
const vacio = (v) => v === undefined || v === null || (typeof v === 'string' && textoPlano(v) === '')

/** Recorre todos los textos de un valor: cb(texto). */
function cadaTexto(valor, cb) {
  if (typeof valor === 'string') { cb(valor); return }
  if (Array.isArray(valor)) { for (const v of valor) cadaTexto(v, cb); return }
  if (valor && typeof valor === 'object') for (const v of Object.values(valor)) cadaTexto(v, cb)
}

/**
 * Recorre un contenido con su esquema (campos del catálogo) y avisa de lo
 * que encuentra: campos obligatorios vacíos, enlaces e imágenes.
 */
function recorrerCampos(campos = {}, valor = {}, avisar, ruta = '') {
  for (const [nombre, campo] of Object.entries(campos)) {
    const v = valor?.[nombre]
    const aqui = ruta ? `${ruta}.${nombre}` : nombre
    switch (campo.tipo) {
      case 'texto': case 'parrafo': case 'rico': case 'rico_largo':
        if (campo.obligatorio && (!v || vacio(v[IDIOMA_POR_DEFECTO]))) avisar.falta(campo, aqui)
        if (v && (campo.tipo === 'rico' || campo.tipo === 'rico_largo')) {
          cadaTexto(v, (html) => {
            for (const m of html.matchAll(/href="([^"]*)"/g)) {
              const p = RE_ENLACE_PAGINA.exec(m[1])
              if (p) avisar.pagina(p[1], aqui)
            }
          })
        }
        break
      case 'imagen':
        if (campo.obligatorio && !v?.media) avisar.falta(campo, aqui)
        if (v?.media && !v.decorativa && campo.decorativa !== 'siempre' && !campo.alt) avisar.imagen(v.media, aqui)
        break
      case 'medio':
        if (campo.obligatorio && !v) avisar.falta(campo, aqui)
        break
      case 'enlace':
        if (campo.obligatorio && (!v || !v.tipo)) avisar.falta(campo, aqui)
        if (v?.tipo === 'pagina' && v.page_id) avisar.pagina(v.page_id, aqui)
        break
      case 'pagina':
        if (typeof v === 'string' && v) avisar.pagina(v, aqui)
        break
      case 'paginas':
        if (Array.isArray(v)) for (const id of v) if (typeof id === 'string') avisar.pagina(id, aqui)
        break
      case 'lista': {
        const elementos = Array.isArray(v) ? v : []
        if (elementos.length < (campo.min ?? 0)) avisar.falta(campo, aqui)
        elementos.forEach((el, i) => recorrerCampos(campo.campos, el, avisar, `${aqui}[${i}]`))
        break
      }
      case 'grupo':
        recorrerCampos(campo.campos, v ?? {}, avisar, aqui)
        break
      default:
        if (campo.obligatorio && (v === undefined || v === null || v === '')) avisar.falta(campo, aqui)
    }
  }
}

/** Una lista de avisos de un tipo, con sus elementos (cada uno con su enlace). */
class Grupo {
  constructor(clave, nivel, titulo, texto) {
    Object.assign(this, { clave, nivel, titulo, texto, elementos: [], vistos: new Set() })
  }

  add(id, texto, enlace) {
    if (this.vistos.has(id)) return
    this.vistos.add(id)
    this.elementos.push({ texto, enlace })
  }

  json() {
    return { clave: this.clave, nivel: this.nivel, titulo: this.titulo, texto: this.texto, total: this.elementos.length, elementos: this.elementos.slice(0, MAX_ELEMENTOS) }
  }
}

/**
 * Revisa el borrador.
 * @param {object} sitio  construirSitio(filas del borrador): con las páginas ocultas, sin secciones ocultas
 * @returns {{ rojos: object[], ambar: object[], ok: boolean }}
 */
export function revisar(sitio) {
  const activos = idiomasActivos(sitio)
  const otros = activos.filter((i) => i !== IDIOMA_POR_DEFECTO)
  const nombre = (p) => p.internal_name || p.title?.[IDIOMA_POR_DEFECTO] || p.id
  const nombreSeccion = (pagina, s, i) => `${nombre(pagina)} › ${i + 1}. ${esquemaDe(s.type)?.nombre ?? s.type}`

  const G = {
    duplicadas: new Grupo('direcciones', 'rojo', 'Dos páginas con la misma dirección', 'Cada página necesita su propia dirección.'),
    faltan: new Grupo('obligatorios', 'rojo', 'Falta un contenido obligatorio', 'Un campo obligatorio está vacío en español.'),
    borradas: new Grupo('enlaces_borrados', 'rojo', 'Enlaces a páginas que ya no existen', 'Cambia el enlace o quítalo.'),
    traducir: new Grupo('sin_traducir', 'ambar', 'Textos sin traducir', 'En la web se verán en español.'),
    alt: new Grupo('sin_alt', 'ambar', 'Fotos sin descripción', 'Quien no ve la pantalla no sabrá qué muestran. Escribe su texto alternativo en Medios o márcalas como decorativas.'),
    seo: new Grupo('seo', 'ambar', 'Páginas sin título o descripción para buscadores', 'Google enseñará lo que encuentre.'),
    h1: new Grupo('h1', 'ambar', 'Páginas sin título principal o con más de uno', 'Cada página debería tener una sola sección de cabecera (Portada con logo o Título de página).'),
    contraste: new Grupo('contraste', 'ambar', 'Colores con poco contraste', 'Algún texto se leerá mal.'),
    ocultas: new Grupo('enlaces_ocultos', 'ambar', 'Enlaces a páginas ocultas', 'Esos enlaces no saldrán en la web.'),
    relleno: new Grupo('relleno', 'ambar', 'Textos de relleno', 'Quedan «lorem ipsum» o «[PENDIENTE…]» en textos que se verán en la web.'),
    legal: new Grupo('legal', 'ambar', 'Datos legales incompletos', 'Las páginas legales y el formulario los necesitan.'),
  }

  const paginasWeb = Object.values(sitio.paginas ?? {}).filter((p) => publicada(sitio, p.id))
    .sort((a, b) => (madres(sitio, a.id).length - madres(sitio, b.id).length) || (a.sort_order ?? 0) - (b.sort_order ?? 0))
  const bloquesUsados = new Map()

  /** Revisa un contenido con su esquema y su ubicación. */
  const revisarContenido = (tipo, content, donde, enlace, clave) => {
    const esquema = esquemaDe(tipo)
    if (!esquema) return
    recorrerCampos(esquema.contenido, content, {
      falta: (campo) => G.faltan.add(`${clave}:${campo.etiqueta}`, `${donde} · ${campo.etiqueta ?? 'campo'}`, enlace),
      pagina: (id) => {
        const destino = sitio.paginas?.[id]
        if (!destino) G.borradas.add(`${clave}:${id}`, donde, enlace)
        else if (!publicada(sitio, id)) G.ocultas.add(`${clave}:${id}`, `${donde} → ${nombre(destino)}`, enlace)
      },
      imagen: (media) => {
        const m = sitio.medios?.[media]
        if (!m) return
        if (vacio(m.alt?.[IDIOMA_POR_DEFECTO])) {
          G.alt.add(media, m.title || donde, `${ADMIN}/medios?imagen=${encodeURIComponent(media)}`)
        }
      },
    })
    cadaTexto(content, (t) => { if (esRelleno(t)) G.relleno.add(clave, `${donde} · «${resumen(t)}»`, enlace) })
    for (const l of otros) {
      if (textosSinTraducir(content, l).length) G.traducir.add(`${clave}:${l}`, `${donde} · ${l.toUpperCase()}`, enlace)
    }
  }

  // ── Páginas ─────────────────────────────────────────────────────────
  for (const p of paginasWeb) {
    const editor = enlaceEditor(p.id)
    if (vacio(p.title?.[IDIOMA_POR_DEFECTO])) G.faltan.add(`pag:${p.id}:titulo`, `${nombre(p)} · Título de la página`, enlaceAjustesPagina(p.id))
    for (const l of activos) {
      const seo = p.seo?.[l] ?? {}
      if (vacio(seo.title) || vacio(seo.description)) G.seo.add(`${p.id}`, nombre(p), enlaceAjustesPagina(p.id))
    }
    cadaTexto([p.title, p.seo], (t) => { if (esRelleno(t)) G.relleno.add(`pag:${p.id}`, `${nombre(p)} · Ajustes de la página`, enlaceAjustesPagina(p.id)) })
    for (const l of otros) if (textosSinTraducir({ title: p.title, seo: p.seo }, l).length) G.traducir.add(`pag:${p.id}:${l}`, `${nombre(p)} · Ajustes de la página · ${l.toUpperCase()}`, enlaceAjustesPagina(p.id))

    let titulos = 0
    p.secciones.forEach((s, i) => {
      const donde = nombreSeccion(p, s, i)
      const enlace = enlaceEditor(p.id, s.id)
      if (s.type === 'bloque_global') {
        const b = sitio.bloques?.[s.global_block_id]
        if (b) {
          bloquesUsados.set(b.id, b)
          if (TIPOS_H1.includes(b.type)) titulos++
        }
        return
      }
      if (TIPOS_H1.includes(s.type)) titulos++
      revisarContenido(s.type, s.content, donde, enlace, `sec:${s.id}`)
    })
    if (titulos !== 1) G.h1.add(p.id, `${nombre(p)} · ${titulos === 0 ? 'sin título principal' : `${titulos} títulos principales`}`, editor)
  }

  // ── Bloques globales que se usan (y el menú y el pie, siempre) ─────
  for (const b of Object.values(sitio.bloques ?? {})) if (b.system) bloquesUsados.set(b.id, b)
  for (const b of bloquesUsados.values()) {
    revisarContenido(b.type, b.content, `Bloque «${b.name || b.key}»`, enlaceBloque(b.id), `blq:${b.id}`)
  }

  // ── Direcciones repetidas ──────────────────────────────────────────
  const porRuta = new Map()
  const anotar = (ruta, que, enlace) => {
    if (!ruta) return
    if (!porRuta.has(ruta)) porRuta.set(ruta, [])
    porRuta.get(ruta).push({ que, enlace })
  }
  for (const p of paginasWeb) for (const l of activos) anotar(p.path?.[l], `«${nombre(p)}»`, enlaceAjustesPagina(p.id))
  for (const a of sitio.articulos ?? []) for (const l of a.locales ?? []) if (activos.includes(l)) anotar(a.path?.[l], `el artículo «${a.title?.[IDIOMA_POR_DEFECTO] ?? a.id}»`, `${ADMIN}/blog`)
  for (const lg of Object.values(sitio.legal ?? {})) for (const l of activos) anotar(lg.path?.[l], `«${lg.title?.[IDIOMA_POR_DEFECTO] ?? lg.key}»`, `${ADMIN}/legal`)
  for (const [ruta, quienes] of porRuta) {
    if (quienes.length > 1) G.duplicadas.add(ruta, `${quienes.map((q) => q.que).join(' y ')} quieren ser ${ruta}`, quienes[quienes.length - 1].enlace)
  }

  // ── Legal ──────────────────────────────────────────────────────────
  for (const lg of Object.values(sitio.legal ?? {})) {
    cadaTexto(lg.body_html, (t) => { if (esRelleno(t)) G.relleno.add(`legal:${lg.key}`, `${lg.title?.[IDIOMA_POR_DEFECTO] ?? lg.key}`, `${ADMIN}/legal`) })
  }
  if (!(sitio.titulares ?? []).length) G.legal.add('titulares', 'Faltan los titulares (nombre, NIF y domicilio).', `${ADMIN}/legal`)
  if (!sitio.ajustes?.legal?.correo_privacidad) G.legal.add('correo_privacidad', 'Falta el correo de privacidad.', `${ADMIN}/legal`)
  if (!sitio.ajustes?.contacto?.correo) G.legal.add('correo', 'Falta el correo de contacto.', `${ADMIN}/ajustes`)

  // ── Ajustes que se ven en la web ───────────────────────────────────
  for (const clave of AJUSTES_PUBLICOS) {
    cadaTexto(sitio.ajustes?.[clave], (t) => { if (esRelleno(t)) G.relleno.add(`aj:${clave}`, `Ajustes › ${clave}`, `${ADMIN}/ajustes`) })
  }

  // ── Contraste ──────────────────────────────────────────────────────
  for (const c of revisarContraste(sitio.tokens)) G.contraste.add(`${c.fondo}:${c.elemento}`, c.mensaje, `${ADMIN}/marca`)

  const lista = (nivel) => Object.values(G).filter((g) => g.nivel === nivel && g.elementos.length).map((g) => g.json())
  const rojos = lista('rojo')
  const ambar = lista('ambar')
  return { ok: rojos.length === 0, rojos, ambar }
}

function resumen(t) {
  const plano = textoPlano(t).replace(/\s+/g, ' ')
  return plano.length > 40 ? `${plano.slice(0, 39)}…` : plano
}

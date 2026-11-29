// Apartados de «Referencia» del manual. «Tipos de sección» sale de los propios
// esquemas (src/shared/schemas), para que no se desfase al cambiar un tipo, y
// «Atajos de teclado», de los atajos de cada apartado.
import { TIPOS_CATALOGO, GRUPOS_BIBLIOTECA } from '../../shared/schemas/index.js'
import { disenoComun } from '../../shared/schemas/campos.js'
import { idDe } from './texto.js'
import { APARTADOS_ESCRITOS, GLOSARIO } from './apartados.js'

const COMUNES = Object.keys(disenoComun())

/** Quita lo técnico de las descripciones de los esquemas («(h1)»). */
const limpiar = (s) => String(s ?? '').replace(/\s*\(h1\)/gi, '').trim()

const etiquetas = (campos = {}, omitir = []) => Object.entries(campos)
  .filter(([clave, c]) => !omitir.includes(clave) && c?.etiqueta)
  .map(([, c]) => c.etiqueta.replace(/\s*\(.*\)$/, ''))

const minus = (s) => s.charAt(0).toLowerCase() + s.slice(1)
/** «a, b y c», con todo en minúscula inicial. */
const juntar = (l) => { const m = l.map(minus); return m.length <= 1 ? m.join('') : `${m.slice(0, -1).join(', ')} y ${m.at(-1)}` }

function fichaTipo(e) {
  const contenido = etiquetas(e.contenido)
  const propio = etiquetas(e.diseno, COMUNES)
  const partes = [limpiar(e.descripcion)]
  if (contenido.length) partes.push(`**Contenido:** ${juntar(contenido)}.`)
  if (propio.length) partes.push(`**Diseño propio:** ${juntar(propio)}.`)
  if (e.modulo === 'newsletter') partes.push('Solo sale en la biblioteca con el módulo Newsletter activado.')
  if (!e.biblioteca) partes.push('No está en la biblioteca: la pone la plantilla de cada trabajo.')
  return [e.nombre, partes.join(' ')]
}

const tiposDeSeccion = {
  clave: 'tipos-de-seccion', titulo: 'Tipos de sección', grupo: 'Referencia',
  palabras: 'catalogo biblioteca portada titulo galeria cifras columnas tarjetas pildoras lista enlaces logos formulario',
  para: `Los ${TIPOS_CATALOGO.length} tipos de sección con los que se montan las páginas, agrupados como en la [[biblioteca-de-secciones]]. De cada uno: para qué sirve, qué se rellena en Contenido y qué opciones propias tiene en Diseño.`,
  partes: [
    ...GRUPOS_BIBLIOTECA.filter((g) => g !== 'Bloques globales').map((g) => ({
      id: idDe(g), titulo: g,
      opciones: [{ items: TIPOS_CATALOGO.filter((e) => e.grupo === g).map(fichaTipo) }],
    })).filter((p) => p.opciones[0].items.length),
    {
      id: 'diseno-comun', titulo: 'Opciones de diseño de todas las secciones',
      para: `Además de las suyas, casi todas las secciones tienen en Diseño: ${juntar(etiquetas(disenoComun()))}.`,
      opciones: [{ items: [
        ['Fondo', 'Uno de los colores de [[marca]]. El color del texto, de los enlaces y de los botones se pone solo, para que se lea bien.'],
        ['Extensión del fondo', 'A sangre (todo el ancho) o en caja (con margen a los lados).'],
        ['Espaciado', 'Compacto, normal o amplio: el aire de la sección. Para afinarlo al píxel, [[ajustes-finos]].'],
        ['Ancla', 'Un nombre corto para enlazar a esta sección desde un botón o el menú.'],
      ] }],
    },
  ],
}

const atajos = {
  clave: 'atajos-de-teclado', titulo: 'Atajos de teclado', grupo: 'Referencia',
  palabras: 'teclado teclas atajos ctrl mayus flechas esc',
  para: 'Todo el panel se puede usar con el teclado: {Tab} pasa de un botón al siguiente e {Intro} lo pulsa. Aquí están los atajos de cada pantalla; en un Mac, {⌘} en lugar de {Ctrl}.',
  partes: APARTADOS_ESCRITOS.filter((a) => a.atajos?.length).map((a) => ({
    id: a.clave, titulo: a.titulo, atajos: a.atajos, ver: a.clave,
  })),
}

const glosario = {
  clave: 'glosario', titulo: 'Glosario', grupo: 'Referencia',
  palabras: 'palabras significado que es definicion',
  para: 'Las palabras del panel que pueden no estar claras. Cada una, en una frase.',
  opciones: [{ items: GLOSARIO }],
}

export const REFERENCIA = [tiposDeSeccion, atajos, glosario]

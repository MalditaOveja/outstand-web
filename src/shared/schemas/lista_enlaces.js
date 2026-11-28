// 10 · Lista de enlaces (§5.3). Servicios de Inicio, tipos de stand, servicios
// retail, lista oscura sobre el pie. Con origen automático, un subservicio
// nuevo aparece solo al publicarlo. El color de los enlaces es automático (§4.2).
import { disenoComun, parrafo, pagina, lista, seleccion, interruptor, ops, elementoEnlace } from './campos.js'

export default {
  tipo: 'lista_enlaces',
  nombre: 'Lista de enlaces',
  grupo: 'Listas',
  descripcion: 'Enlaces grandes: escritos a mano o, automáticamente, las subpáginas o las páginas hermanas.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { titulo: 'texto', introduccion: 'texto', enlaces: 'aire' },
  diseno: {
    ...disenoComun(),
    tamano: seleccion(ops('grande', 'medio'), 'grande', { etiqueta: 'Tamaño' }),
    flecha: interruptor(true, { etiqueta: 'Flecha ↗' }),
    separadoras: interruptor(true, { etiqueta: 'Líneas separadoras' }),
  },
  contenido: {
    titulo: parrafo({ etiqueta: 'Título', max: 300 }),
    introduccion: parrafo({ etiqueta: 'Introducción', max: 1000 }),
    origen: seleccion([['manual', 'Manual'], ['subpaginas', 'Subpáginas de una página'], ['hermanas', 'Páginas hermanas']], 'subpaginas', { etiqueta: 'Origen' }),
    pagina: pagina({ etiqueta: 'Página madre (por defecto, esta)' }),
    enlaces: lista(elementoEnlace(), { etiqueta: 'Enlaces (origen manual)', min: 0, max: 30 }),
  },
}

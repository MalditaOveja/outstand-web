// 3 · Texto (§5.3). Introducción de Inicio, «Transformando ideas…».
import { disenoComun, parrafo, rico, enlace, seleccion, ops } from './campos.js'

export default {
  tipo: 'texto',
  nombre: 'Texto',
  grupo: 'Texto',
  descripcion: 'Un título opcional, párrafos y un botón opcional.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { titulo: 'texto', texto: 'texto', boton: 'boton' },
  diseno: {
    ...disenoComun(),
    tamano_texto: seleccion(ops('normal', 'grande'), 'normal', { etiqueta: 'Tamaño del texto' }),
    ancho_lectura: seleccion(ops('estrecho', 'medio'), 'medio', { etiqueta: 'Ancho de lectura' }),
  },
  contenido: {
    titulo: parrafo({ etiqueta: 'Título', max: 300 }),
    texto: rico({ etiqueta: 'Párrafos', obligatorio: true, max: 8000 }),
    boton: enlace({ etiqueta: 'Botón' }),
  },
}

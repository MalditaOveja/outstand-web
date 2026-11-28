// 8 · Tarjetas (§5.3). «¡Elige cómo quieres tu stand!».
import { disenoComun, parrafo, enlace, lista, seleccion, FONDOS } from './campos.js'

export default {
  tipo: 'tarjetas',
  nombre: 'Tarjetas',
  grupo: 'Llamadas a la acción',
  descripcion: 'De 1 a 6 tarjetas con título, texto y enlace, y un botón opcional.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { titulo: 'texto', introduccion: 'texto', tarjetas: 'aire', 'tarjetas.*.titulo': 'aire', 'tarjetas.*.texto': 'aire', boton: 'boton' },
  diseno: {
    ...disenoComun({ fondo: 'lima', extension: 'caja', anchura_titulo: 'ancha' }),
    fondo_tarjetas: seleccion(FONDOS, 'blanco', { etiqueta: 'Fondo de las tarjetas' }),
    altura_minima: seleccion([['automatica', 'Automática'], ['alta', 'Alta']], 'automatica', { etiqueta: 'Altura mínima' }),
  },
  contenido: {
    titulo: parrafo({ etiqueta: 'Título', max: 300 }),
    introduccion: parrafo({ etiqueta: 'Introducción', max: 1000 }),
    tarjetas: lista({
      titulo: parrafo({ etiqueta: 'Título', obligatorio: true, max: 200 }),
      texto: parrafo({ etiqueta: 'Texto', max: 1000 }),
      enlace: enlace({ etiqueta: 'Enlace' }),
    }, { etiqueta: 'Tarjetas', min: 1, max: 6 }),
    boton: enlace({ etiqueta: 'Botón' }),
  },
}

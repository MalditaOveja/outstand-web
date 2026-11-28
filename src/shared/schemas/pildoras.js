// 9 · Píldoras con imagen (§5.3). «¿Por qué invertir en el diseño de espacios retail?».
// El oscurecimiento de la foto es automático (§4.2): no es una opción.
import { disenoComun, parrafo, texto, imagen, enlace, lista, seleccion } from './campos.js'

export default {
  tipo: 'pildoras',
  nombre: 'Píldoras con imagen',
  grupo: 'Listas',
  descripcion: 'De 2 a 12 frases cortas sobre una foto.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { titulo: 'texto', introduccion: 'texto', pildoras: 'grupo_alto' },
  diseno: {
    ...disenoComun(),
    forma: seleccion([['pildora', 'Píldora'], ['rectangulo', 'Rectángulo']], 'pildora', { etiqueta: 'Forma' }),
  },
  contenido: {
    titulo: parrafo({ etiqueta: 'Título', max: 300 }),
    introduccion: parrafo({ etiqueta: 'Introducción', max: 1000 }),
    pildoras: lista({
      imagen: imagen({ etiqueta: 'Imagen (decorativa)', decorativa: 'siempre' }),
      texto: texto({ etiqueta: 'Texto', obligatorio: true, max: 200 }),
      enlace: enlace({ etiqueta: 'Enlace' }),
    }, { etiqueta: 'Píldoras', min: 2, max: 12 }),
  },
}

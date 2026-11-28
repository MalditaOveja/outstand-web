// 5 · Galería (§5.3). Las 3 fotos de Stands y Retail.
import { disenoComun, imagen, texto, enlace, lista, seleccion, ops } from './campos.js'

export default {
  tipo: 'galeria',
  nombre: 'Galería',
  grupo: 'Imagen',
  descripcion: 'De 1 a 12 fotos en columnas. En el móvil, una columna.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { imagenes: 'grupo', 'imagenes.*.pie': 'aire' },
  diseno: {
    ...disenoComun(),
    columnas: seleccion(ops(2, 3, 4), 3, { etiqueta: 'Columnas' }),
    proporcion: seleccion([['libre', 'Libre'], ['4:3', '4:3'], ['1:1', '1:1'], ['3:4', '3:4']], 'libre', { etiqueta: 'Proporción' }),
    separacion: seleccion(ops('ninguna', 'estrecha'), 'estrecha', { etiqueta: 'Separación' }),
  },
  contenido: {
    imagenes: lista({
      imagen: imagen({ etiqueta: 'Imagen', obligatorio: true }),
      pie: texto({ etiqueta: 'Pie de foto', max: 300 }),
      enlace: enlace({ etiqueta: 'Enlace' }),
    }, { etiqueta: 'Imágenes', min: 1, max: 12 }),
  },
}

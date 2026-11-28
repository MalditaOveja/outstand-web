// 4 · Imagen a todo el ancho (§5.3). Bandas de foto de Inicio.
import { disenoComun, imagen, texto, enlace, seleccion } from './campos.js'

export default {
  tipo: 'imagen_ancha',
  nombre: 'Imagen a todo el ancho',
  grupo: 'Imagen',
  descripcion: 'Una foto grande, con pie y enlace opcionales.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { imagen: 'imagen', pie: 'texto' },
  diseno: {
    ...disenoComun(),
    altura: seleccion([['baja', 'Baja'], ['media', 'Media'], ['alta', 'Alta'], ['foto', 'La de la foto']], 'media', { etiqueta: 'Altura' }),
  },
  contenido: {
    imagen: imagen({ etiqueta: 'Imagen', obligatorio: true }),
    pie: texto({ etiqueta: 'Pie de foto', max: 300 }),
    enlace: enlace({ etiqueta: 'Enlace' }),
  },
}

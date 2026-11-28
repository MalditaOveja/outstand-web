// 11 · Texto e imagen (§5.3). «Solicita un presupuesto».
import { disenoComun, imagen, parrafo, rico, texto, enlace, seleccion, ops } from './campos.js'

export default {
  tipo: 'texto_imagen',
  nombre: 'Texto e imagen',
  grupo: 'Texto',
  descripcion: 'Una foto al lado de un texto con frase destacada y botón. En el móvil, la foto arriba.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { imagen: 'imagen', titulo: 'texto', texto: 'texto', destacado: 'texto', boton: 'boton' },
  diseno: {
    ...disenoComun(),
    posicion_imagen: seleccion(ops('izquierda', 'derecha'), 'izquierda', { etiqueta: 'Posición de la imagen' }),
    proporcion: seleccion([['17:10', '17:10'], ['4:3', '4:3'], ['1:1', '1:1'], ['3:4', '3:4']], '17:10', { etiqueta: 'Proporción' }),
    alineacion_boton: seleccion(ops('centrada', 'izquierda'), 'centrada', { etiqueta: 'Alineación del botón' }),
  },
  contenido: {
    imagen: imagen({ etiqueta: 'Imagen', obligatorio: true }),
    titulo: parrafo({ etiqueta: 'Título', max: 300 }),
    texto: rico({ etiqueta: 'Párrafos', obligatorio: true, max: 8000 }),
    destacado: texto({ etiqueta: 'Frase destacada (en negrita)', max: 300 }),
    boton: enlace({ etiqueta: 'Botón' }),
  },
}

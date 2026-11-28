// 13 · Logos de clientes (§5.3). «Clientes brillantes».
import { disenoComun, parrafo, texto, imagen, enlace, lista, seleccion, interruptor } from './campos.js'

export default {
  tipo: 'logos',
  nombre: 'Logos de clientes',
  grupo: 'Imagen',
  descripcion: 'Logos sueltos (cada uno con su nombre) o una sola imagen con todos.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { titulo: 'texto', logos: 'aire' },
  diseno: {
    ...disenoComun(),
    tamano: seleccion([['pequeno', 'Pequeño'], ['mediano', 'Mediano'], ['grande', 'Grande']], 'mediano', { etiqueta: 'Tamaño' }),
    grises: interruptor(false, { etiqueta: 'En escala de grises' }),
    movil: seleccion([['rejilla', 'Rejilla'], ['desplazamiento', 'Desplazamiento horizontal']], 'rejilla', { etiqueta: 'En el móvil' }),
  },
  contenido: {
    titulo: parrafo({ etiqueta: 'Título', max: 300 }),
    modo: seleccion([['logos', 'Logos sueltos'], ['imagen_unica', 'Imagen única']], 'logos', { etiqueta: 'Modo' }),
    imagen: imagen({ etiqueta: 'Composición (modo «imagen única»)', encuadre: false }),
    logos: lista({
      imagen: imagen({ etiqueta: 'Logo', obligatorio: true, encuadre: false, alt: 'El nombre de la marca (el campo de al lado) es el texto alternativo del logo.' }),
      nombre: texto({ etiqueta: 'Nombre de la marca (texto alternativo)', max: 120 }),
      enlace: enlace({ etiqueta: 'Enlace' }),
    }, { etiqueta: 'Logos (modo «logos sueltos»)', min: 0, max: 40 }),
  },
}

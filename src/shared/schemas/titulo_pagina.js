// 2 · Título de página (§5.3). «STANDS», «DISEÑO DE ESPACIOS RETAIL». Es el h1.
import { disenoComun, parrafo, seleccion, ops } from './campos.js'

export default {
  tipo: 'titulo_pagina',
  nombre: 'Título de página',
  grupo: 'Cabeceras',
  descripcion: 'Título grande de la página y un subtítulo. Es el título principal (h1).',
  biblioteca: true,
  h1: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { titulo: 'texto', subtitulo: 'texto' },
  diseno: {
    ...disenoComun({ mayusculas: true }),
    tamano: seleccion(ops('enorme', 'grande', 'medio'), 'grande', { etiqueta: 'Tamaño' }),
  },
  contenido: {
    titulo: parrafo({ etiqueta: 'Título', obligatorio: true, max: 200, ayuda: 'Admite salto de línea.' }),
    subtitulo: parrafo({ etiqueta: 'Subtítulo', max: 400 }),
  },
}

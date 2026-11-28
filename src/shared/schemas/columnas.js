// 7 · Columnas (§5.3). «Concepto primero…», «01. Entendemos tu marca…» y los
// bloques apilados de Retail.
import { disenoComun, parrafo, lista, seleccion, ops } from './campos.js'

export default {
  tipo: 'columnas',
  nombre: 'Columnas',
  grupo: 'Listas',
  descripcion: 'De 2 a 8 elementos con título y texto, en columnas o apilados, con o sin numeración.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { titulo: 'texto', introduccion: 'texto', elementos: 'aire', 'elementos.*.titulo': 'aire', 'elementos.*.texto': 'aire' },
  diseno: {
    ...disenoComun(),
    disposicion: seleccion(ops('columnas', 'apilada'), 'columnas', { etiqueta: 'Disposición' }),
    numeracion: seleccion([['ninguna', 'Ninguna'], ['numeros', '«01.»']], 'ninguna', { etiqueta: 'Numeración' }),
    tamano_titulo: seleccion(ops('normal', 'grande'), 'normal', { etiqueta: 'Tamaño del título de los elementos' }),
  },
  contenido: {
    titulo: parrafo({ etiqueta: 'Título', max: 300 }),
    introduccion: parrafo({ etiqueta: 'Introducción', max: 1000 }),
    elementos: lista({
      titulo: parrafo({ etiqueta: 'Título', max: 200 }),
      texto: parrafo({ etiqueta: 'Texto', obligatorio: true, max: 2000 }),
    }, { etiqueta: 'Elementos', min: 2, max: 8 }),
  },
}

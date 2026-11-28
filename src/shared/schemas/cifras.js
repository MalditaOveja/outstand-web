// 6 · Cifras (§5.3). «+100 Proyectos ejecutados…».
import { disenoComun, texto, parrafo, lista, seleccion } from './campos.js'

export default {
  tipo: 'cifras',
  nombre: 'Cifras',
  grupo: 'Listas',
  descripcion: 'De 2 a 6 cifras destacadas con su descripción.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { cifras: 'aire', 'cifras.*.valor': 'aire', 'cifras.*.descripcion': 'aire' },
  diseno: {
    ...disenoComun(),
    columnas: seleccion([['auto', 'Automático'], [2, '2'], [3, '3'], [4, '4']], 'auto', { etiqueta: 'Columnas' }),
  },
  contenido: {
    cifras: lista({
      valor: texto({ etiqueta: 'Cifra', obligatorio: true, max: 20, ayuda: 'Por ejemplo, «+100».' }),
      descripcion: parrafo({ etiqueta: 'Descripción', max: 200 }),
    }, { etiqueta: 'Cifras', min: 2, max: 6 }),
  },
}

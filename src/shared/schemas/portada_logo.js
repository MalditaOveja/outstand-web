// 1 · Portada con logo (§5.3). Cabecera de Inicio: el logo y la frase forman el h1.
import { disenoComun, imagen, texto, seleccion } from './campos.js'

export default {
  tipo: 'portada_logo',
  nombre: 'Portada con logo',
  grupo: 'Cabeceras',
  descripcion: 'Logo grande y una frase. Es el título principal (h1) de la página.',
  biblioteca: true,
  h1: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { logo: 'aire', frase: 'texto' },
  diseno: {
    ...disenoComun({ fondo: 'oscuro' }),
    tamano_logo: seleccion([['ancho', 'Todo el ancho'], ['grande', 'Grande'], ['mediano', 'Mediano']], 'ancho', { etiqueta: 'Tamaño del logo' }),
  },
  contenido: {
    logo: imagen({ etiqueta: 'Logo', obligatorio: true, encuadre: false, ayuda: 'Por defecto, el logo claro de Marca.' }),
    frase: texto({ etiqueta: 'Frase', obligatorio: true, max: 200 }),
  },
}

// 16 · Formulario de contacto (§5.3). Las etiquetas vacías usan los textos de
// Ajustes; la primera capa informativa y la casilla vienen de Legal.
import { disenoComun, parrafo, texto, interruptor, seleccion } from './campos.js'

export default {
  tipo: 'formulario_contacto',
  nombre: 'Formulario de contacto',
  grupo: 'Formularios',
  descripcion: 'Formulario de contacto con la información de privacidad de Legal.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { titulo: 'texto', introduccion: 'texto' },
  diseno: {
    ...disenoComun(),
    disposicion: seleccion([['solo', 'Solo el formulario'], ['texto_lado', 'Texto a un lado']], 'solo', { etiqueta: 'Disposición' }),
  },
  contenido: {
    titulo: parrafo({ etiqueta: 'Título', max: 300 }),
    introduccion: parrafo({ etiqueta: 'Introducción', max: 2000 }),
    etiqueta_nombre: texto({ etiqueta: 'Etiqueta «Nombre»', max: 80 }),
    etiqueta_correo: texto({ etiqueta: 'Etiqueta «Correo»', max: 80 }),
    etiqueta_telefono: texto({ etiqueta: 'Etiqueta «Teléfono»', max: 80 }),
    etiqueta_servicio: texto({ etiqueta: 'Etiqueta «¿Qué necesitas?»', max: 80 }),
    etiqueta_mensaje: texto({ etiqueta: 'Etiqueta «Mensaje»', max: 80 }),
    texto_boton: texto({ etiqueta: 'Texto del botón', max: 60 }),
    exito: parrafo({ etiqueta: 'Mensaje de éxito', max: 500 }),
    mostrar_telefono: interruptor(true, { etiqueta: 'Mostrar el teléfono' }),
    mostrar_servicio: interruptor(true, { etiqueta: 'Mostrar «¿Qué necesitas?» con los servicios publicados' }),
  },
}

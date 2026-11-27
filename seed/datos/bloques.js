// Bloques globales iniciales (§6.3): Menú y Pie (del sistema), CTA de contacto,
// Cifras, Logos de clientes y Presupuesto. Textos del modelo visual aprobado.
import { es, p, items, img, aPagina } from './ayuda.js'
import { PAG, BLQ } from './ids.js'

// Menú y Pie ya los crea la migración (vacíos); aquí se rellena su contenido.
export const BLOQUES_SISTEMA = {
  menu: {
    content: {
      elementos: items('mn', [
        { enlace: aPagina(PAG.stands, 'STANDS') },
        { enlace: aPagina(PAG.retail, 'RETAIL') },
        { enlace: aPagina(PAG.escenografia, 'ESCENOGRAFÍA') },
        { enlace: aPagina(PAG.trabajos, 'TRABAJOS') },
        { enlace: aPagina(PAG.nosotros, 'NOSOTROS') },
        { enlace: aPagina(PAG.contacto, 'CONTACTO') },
      ]),
    },
  },
  pie: {
    design: { fondo: 'oscuro' },
    content: {
      logo: img('logo-gris'),
      frase: es('Hagamos que tu marca destaque.\nDiseñamos stands, espacios retail y experiencias de marca para empresas que quieren dejar huella.'),
      correo: 'hola@outstandesign.com',
      redes: [],
      // Los enlaces legales y «Configurar cookies» se añaden solos (§3.7).
      enlaces: items('pi', [
        { enlace: aPagina(PAG.stands, 'STANDS') },
        { enlace: aPagina(PAG.retail, 'RETAIL') },
        { enlace: aPagina(PAG.escenografia, 'ESCENOGRAFÍA') },
        { enlace: aPagina(PAG.blog, 'BLOG') },
        { enlace: aPagina(PAG.nosotros, 'NOSOTROS') },
        { enlace: aPagina(PAG.contacto, 'CONTACTO') },
      ]),
    },
  },
}

export const BLOQUES = [
  {
    id: BLQ.cta,
    key: 'cta_contacto',
    name: 'CTA de contacto',
    type: 'cta',
    design: { fondo: 'lima', extension: 'caja' },
    content: {
      texto: es('Creamos experiencias de marca únicas.'),
      boton: aPagina(PAG.contacto, 'Contacto'),
    },
  },
  {
    id: BLQ.cifras,
    key: 'cifras',
    name: 'Cifras',
    type: 'cifras',
    design: { espaciado: 'compacto', alineacion: 'izquierda' },
    content: {
      cifras: items('cf', [
        { valor: es('+100'), descripcion: es('Proyectos ejecutados\ncon éxito') },
        { valor: es('+15'), descripcion: es('Años de experiencia en el\nsector de la creatividad') },
        // La maqueta repetía «+100 proyectos»: dato pendiente de Outstand.
        { valor: es('[CIFRA]'), descripcion: es('Lorem ipsum dolor sit amet') },
        { valor: es('MÉTODO'), descripcion: es('Método propio con\ngarantías de éxito') },
      ]),
    },
  },
  {
    id: BLQ.logos,
    key: 'logos_clientes',
    name: 'Logos de clientes',
    type: 'logos',
    design: {},
    content: {
      titulo: es('Clientes brillantes'),
      modo: 'imagen_unica',
      imagen: img('logos-clientes'),
      logos: [],
    },
  },
  {
    id: BLQ.presupuesto,
    key: 'presupuesto',
    name: 'Presupuesto',
    type: 'texto_imagen',
    design: { fondo: 'lima', extension: 'caja', posicion_imagen: 'izquierda', proporcion: '17:10' },
    content: {
      imagen: img('bici-necesito-suiza'),
      titulo: es('Solicita un presupuesto'),
      texto: p('Trabajamos el espacio como un medio de comunicación: definimos el mensaje, construimos el relato y lo llevamos a una experiencia tangible.'),
      destacado: es('Porque destacar no es cuestión de tamaño, es cuestión de enfoque.'),
      boton: aPagina(PAG.contacto, 'Solicitar presupuesto'),
    },
  },
]

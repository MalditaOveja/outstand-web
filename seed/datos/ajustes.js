// Ajustes iniciales (tabla site_settings, §7.2). Nada de esto es secreto:
// todo puede acabar en la web publicada.
import { es, lorem, img, idMedio } from './ayuda.js'

export const AJUSTES = {
  general: {
    nombre: 'Outstand',
    dominio: 'outstandesign.com',
    telefono: '',
    redes: [],
  },
  contacto: {
    correo: 'hola@outstandesign.com',
  },
  marca: {
    logo_claro: idMedio('logo-lima'), // para fondos oscuros (portada)
    logo_oscuro: idMedio('logo-naranja'), // para fondos claros (cabecera clara)
    logo_pie: idMedio('logo-gris'),
    favicon: null,
  },
  seo: {
    plantilla_titulo: '%s · Outstand',
    imagen: img('stand-oasis-climatico'),
  },
  modulos: { blog: true, trabajos: true, newsletter: false },
  formulario: {
    // Los textos legales los revisa Outstand o su asesor (requisitos, «Parte legal»).
    primera_capa: es(`Lorem ipsum: responsables {{titulares}}. ${lorem(3)}`),
    casilla: es('He leído y acepto la política de privacidad.'),
    exito: es('Gracias. Hemos recibido tu mensaje y te responderemos lo antes posible.'),
    mostrar_telefono: true,
    mostrar_servicio: true,
  },
  consentimiento: {
    meses_validez: 12,
    banner: es(lorem(2)),
    configuracion: es(lorem(2)),
  },
  newsletter: {
    texto: es(lorem(1)),
    casilla: es('Quiero recibir la newsletter de Outstand.'),
    correo_confirmacion: es(lorem(2)),
  },
  legal: {
    correo_privacidad: 'hola@outstandesign.com',
    // Pendiente de Outstand: cuánto tiempo conservar los mensajes del formulario.
    conservacion_meses: 12,
  },
  interfaz: {
    enviar: es('Enviar'),
    enviando: es('Enviando…'),
    leer_mas: es('Leer más'),
    ver_todos: es('Ver todos'),
    menu: es('Menú'),
    cerrar: es('Cerrar'),
    error_formulario: es('No se pudo enviar el mensaje. Inténtalo de nuevo más tarde.'),
    campo_obligatorio: es('Este campo es obligatorio.'),
    no_encontrada_titulo: es('Página no encontrada'),
    no_encontrada_texto: es('La página que buscas no existe o ha cambiado de dirección.'),
    volver_inicio: es('Volver al inicio'),
    configurar_cookies: es('Configurar cookies'),
    aceptar_todo: es('Aceptar todo'),
    rechazar_todo: es('Rechazar todo'),
    configurar: es('Configurar'),
  },
}

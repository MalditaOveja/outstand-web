// Componentes de los 19 tipos de sección del catálogo (§5.3). Cada tipo tiene
// su esquema en src/shared/schemas/<tipo>.js y su componente aquí.
import portada_logo from './portada_logo.jsx'
import titulo_pagina from './titulo_pagina.jsx'
import texto from './texto.jsx'
import imagen_ancha from './imagen_ancha.jsx'
import galeria from './galeria.jsx'
import cifras from './cifras.jsx'
import columnas from './columnas.jsx'
import tarjetas from './tarjetas.jsx'
import pildoras from './pildoras.jsx'
import lista_enlaces from './lista_enlaces.jsx'
import texto_imagen from './texto_imagen.jsx'
import cta from './cta.jsx'
import logos from './logos.jsx'
import trabajos from './trabajos.jsx'
import blog_lista from './blog_lista.jsx'
import formulario_contacto from './formulario_contacto.jsx'
import texto_largo from './texto_largo.jsx'
import newsletter from './newsletter.jsx'
import ficha_trabajo from './ficha_trabajo.jsx'

export const COMPONENTES = Object.freeze({
  portada_logo, titulo_pagina, texto, imagen_ancha, galeria, cifras, columnas, tarjetas, pildoras,
  lista_enlaces, texto_imagen, cta, logos, trabajos, blog_lista, formulario_contacto, texto_largo,
  newsletter, ficha_trabajo,
})

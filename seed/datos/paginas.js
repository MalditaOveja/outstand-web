// Páginas iniciales. Inicio, Stands y Retail llevan los textos del modelo visual
// aprobado (https://claude.ai/artifact/1ihoK19yRwpns3EDiFV5kX). Lo que el modelo
// no tiene va en «lorem ipsum» (decisión 8), y el panel avisará antes de publicar.
//
// Cada página: { id, kind, system_key, parent_id, internal_name, title, slug,
// header_style, visible, show_in_lists, sort_order, seo, meta, sections }.
// Cada sección: { type, design, content } o { bloque: <id de bloque global> }.
import { es, p, lorem, items, img, aPagina } from './ayuda.js'
import { PAG, BLQ } from './ids.js'

const seo = (title, description) => ({ es: { title, description } })

// ── Plantilla de subservicio (como el modelo de Retail, §6.1) con textos de relleno ──
function subservicio({ id, madre, titulo, slug, orden, fotos }) {
  return {
    id, kind: 'subservicio', parent_id: madre, internal_name: titulo, title: es(titulo), slug: es(slug),
    sort_order: orden, seo: seo(titulo, lorem(2)),
    meta: { resumen: es(lorem(1)), imagen: img(fotos[0]) },
    sections: [
      { type: 'titulo_pagina', design: { tamano: 'grande' }, content: { titulo: es(titulo), subtitulo: es(lorem(1)) } },
      { type: 'galeria', design: { columnas: 3, proporcion: 'libre' },
        content: { imagenes: items('ga', fotos.map((f) => ({ imagen: img(f) }))) } },
      { type: 'texto', content: { titulo: es(lorem(1)), texto: p(lorem(3), lorem(2)) } },
      { bloque: BLQ.cta },
      { type: 'pildoras', content: {
        titulo: es('Lorem ipsum dolor sit amet?'), introduccion: es(lorem(1)),
        pildoras: items('pl', ['retail-datafono', 'retail-tienda-ropa', 'retail-tienda-ocre'].map((f) => ({ imagen: img(f), texto: es('Lorem ipsum dolor sit amet.') }))),
      } },
      { type: 'columnas', design: { disposicion: 'apilada', tamano_titulo: 'grande' }, content: {
        elementos: items('co', [1, 2, 3].map(() => ({ titulo: es('LOREM IPSUM\nDOLOR SIT'), texto: es(lorem(2)) }))),
      } },
      { bloque: BLQ.presupuesto },
      { type: 'lista_enlaces', design: { tamano: 'grande', flecha: true }, content: { origen: 'hermanas' } },
    ],
  }
}

// ── Plantilla de trabajo (§6.1) con textos de relleno ──
function trabajo({ id, titulo, slug, orden, portada, fotos }) {
  return {
    id, kind: 'trabajo', parent_id: PAG.trabajos, internal_name: titulo, title: es(titulo), slug: es(slug),
    sort_order: orden, seo: seo(titulo, lorem(2)),
    meta: { cliente: 'Lorem ipsum', anio: null, servicios: [PAG.stands], resumen: es(lorem(1)), portada: img(portada), destacado: true },
    sections: [
      { type: 'ficha_trabajo', design: { portada: 'ancha' }, content: {} },
      { type: 'galeria', design: { columnas: 2 }, content: { imagenes: items('ga', fotos.map((f) => ({ imagen: img(f) }))) } },
      { type: 'texto_largo', content: { cuerpo: { es: `<h2>Lorem ipsum</h2><p>${lorem(4)}</p><p>${lorem(3)}</p>` } } },
      { type: 'trabajos', content: { titulo: es('Trabajos relacionados'), origen: 'servicio', servicio: PAG.stands, maximo: 3 } },
    ],
  }
}

export const PAGINAS = [
  // ═══ Inicio (modelo: Home) ═══
  {
    id: PAG.inicio, kind: 'inicio', system_key: 'inicio', internal_name: 'Inicio', title: es('Inicio'), slug: {},
    header_style: 'oscura', sort_order: 0,
    seo: seo('Outstand · Somos la empresa de espacios de marca',
      'Diseñamos espacios de marca que generan impacto: stands, exposiciones, pop-ups y experiencias efímeras con una idea clara detrás.'),
    sections: [
      { type: 'portada_logo', design: { fondo: 'oscuro', tamano_logo: 'ancho' },
        content: { logo: img('logo-lima'), frase: es('Somos la empresa de espacios de marca.') } },
      { type: 'imagen_ancha', design: { altura: 'alta', sin_espacio_arriba: true, sin_espacio_abajo: true },
        content: { imagen: img('stand-oasis-climatico') } },
      { type: 'texto', design: { tamano_texto: 'grande', ancho_lectura: 'medio' }, content: {
        texto: p('Diseñamos espacios de marca que generan impacto: stands, exposiciones, pop-ups y experiencias efímeras con una idea clara detrás.',
          'Somos estrategas del espacio como medio de comunicación para que las marcas no solo estén presentes, sino que destaquen.'),
      } },
      { bloque: BLQ.cifras },
      { bloque: BLQ.cta },
      // Como el modelo aprobado: centrada y el título en mayúsculas (fase 2).
      { type: 'lista_enlaces', design: { tamano: 'grande', flecha: true, mayusculas: true }, content: {
        titulo: es('Marcas que permanecen en la memoria.'),
        introduccion: es('Concepto, diseño y producción para que las marcas no solo estén presentes, sino que destaquen.'),
        origen: 'manual',
        enlaces: items('sv', [
          { enlace: aPagina(PAG.stands, 'Diseño de stands') },
          { enlace: aPagina(PAG.retail, 'Diseño para retail y escaparatismo') },
          { enlace: aPagina(PAG.escenografia, 'Escenografías para eventos') },
        ]),
      } },
      { type: 'imagen_ancha', design: { altura: 'alta', sin_espacio_arriba: true, sin_espacio_abajo: true },
        content: { imagen: img('instalacion-luz', { y: 55 }) } },
      { bloque: BLQ.logos },
      { bloque: BLQ.presupuesto },
    ],
  },

  // ═══ Stands (modelo: Servicio · Stands) ═══
  {
    id: PAG.stands, kind: 'servicio', internal_name: 'Stands', title: es('Stands'), slug: es('stands'), sort_order: 1,
    seo: seo('Diseño de stands con concepto creativo',
      'Diseñamos stands para ferias, exposiciones y espacios comerciales con un objetivo: hacer que tu marca destaque y se recuerde.'),
    meta: { resumen: es('Diseño de stands con concepto creativo.'), imagen: img('stand-natura-sens') },
    sections: [
      { type: 'titulo_pagina', design: { tamano: 'enorme' },
        content: { titulo: es('Stands'), subtitulo: es('Diseño de stands con concepto creativo') } },
      { type: 'galeria', design: { columnas: 3, proporcion: 'libre' }, content: { imagenes: items('ga', [
        { imagen: img('stand-natura-sens') }, { imagen: img('stand-oasis-climatico') }, { imagen: img('stand-lumina') },
      ]) } },
      { type: 'texto', content: {
        titulo: es('Transformando ideas\nen espacios efectivos.'),
        texto: p('Diseñamos stands para ferias, exposiciones y espacios comerciales con un objetivo: hacer que tu marca destaque y se recuerde.'),
      } },
      { type: 'columnas', design: { espaciado: 'compacto' }, content: { elementos: items('co', [
        { titulo: es('Concepto\nprimero'), texto: es('Antes de diseñar, definimos la idea. Qué quieres contar y cómo hacerlo posible.') },
        { titulo: es('Diseño con\nintención'), texto: es('Cada elemento tiene un porqué: recorrido, materiales, iluminación e interacción.') },
        { titulo: es('Experiencia\nde marca'), texto: es('No se trata solo de mostrar, sino de hacer que tus usuarios lo experimenten.') },
        { titulo: es('Producción\ncuidada'), texto: es('Del concepto a la ejecución, todo está pensado para que funcione en la realidad.') },
      ]) } },
      { type: 'lista_enlaces', design: { tamano: 'grande', flecha: false }, content: { origen: 'subpaginas' } },
      { type: 'tarjetas', design: { fondo: 'lima', extension: 'caja', fondo_tarjetas: 'blanco', altura_minima: 'alta', anchura_titulo: 'ancha' }, content: {
        titulo: es('¡Elige cómo quieres tu stand!'),
        introduccion: es('En OUTSTAND te ofrecemos 3 modalidades para adaptarnos a tu negocio:'),
        tarjetas: items('ta', [
          { titulo: es('Dirección\ncreativa'), texto: es('Nos encargamos de encontrar el mejor concepto creativo y visual para destacar en cualquier evento, siempre alineado con los valores de tu marca.') },
          { titulo: es('Creatividad\n+ diseño'), texto: es('Diseñamos tu stand de forma integral. Incluye planimetría y dossier para producción.') },
          { titulo: es('Creatividad\n+ diseño\n+ producción'), texto: es('Además del concepto y el diseño, nos encargamos de coordinar la fabricación e instalación del stand con los mejores profesionales.') },
        ]),
        boton: aPagina(PAG.contacto, 'Reserva'),
      } },
      { type: 'texto', design: { anchura_titulo: 'ancha' }, content: {
        titulo: es('Diseñamos espacios que ocupan la atención.'),
        texto: p('Cada proyecto parte de una pregunta:<br>¿qué tiene que recordar alguien después de pasar por aquí?',
          'A partir de ahí, desarrollamos concepto, narrativa y diseño para transformar un stand en una experiencia de marca.'),
      } },
      { type: 'columnas', design: { numeracion: 'numeros', anchura_titulo: 'ancha' }, content: { elementos: items('pr', [
        { texto: es('Entendemos tu marca. Objetivos, contexto y qué quieres conseguir con el stand.') },
        { texto: es('Definimos el concepto y la creatividad. Una idea clara que guiará todo el proyecto.') },
        { texto: es('Diseñamos la experiencia. Espacio, recorrido, interacción y lenguaje visual.') },
        { texto: es('Desarrollamos y producimos. Dirigimos cada paso para que el diseño funcione en la realidad.') },
      ]) } },
      { bloque: BLQ.presupuesto },
      { type: 'lista_enlaces', design: { fondo: 'oscuro', tamano: 'medio', flecha: false, sin_espacio_abajo: true },
        content: { origen: 'subpaginas' } },
    ],
  },
  subservicio({ id: 'pag_stands_ferias', madre: PAG.stands, titulo: 'Diseño de stands para ferias', slug: 'stands-para-ferias', orden: 1, fotos: ['stand-natura-sens', 'stand-lumina', 'stand-oasis-climatico'] }),
  subservicio({ id: 'pag_stands_ccomerciales', madre: PAG.stands, titulo: 'Diseño de stands para centros comerciales', slug: 'stands-para-centros-comerciales', orden: 2, fotos: ['stand-lumina', 'stand-natura-sens', 'stand-oasis-climatico'] }),
  subservicio({ id: 'pag_stands_exposiciones', madre: PAG.stands, titulo: 'Diseño de stands para exposiciones', slug: 'stands-para-exposiciones', orden: 3, fotos: ['stand-oasis-climatico', 'stand-lumina', 'stand-natura-sens'] }),
  subservicio({ id: 'pag_stands_corporativos', madre: PAG.stands, titulo: 'Stands corporativos', slug: 'stands-corporativos', orden: 4, fotos: ['stand-lumina', 'stand-oasis-climatico', 'stand-natura-sens'] }),
  subservicio({ id: 'pag_stands_experienciales', madre: PAG.stands, titulo: 'Stands experienciales', slug: 'stands-experienciales', orden: 5, fotos: ['stand-natura-sens', 'stand-oasis-climatico', 'stand-lumina'] }),
  subservicio({ id: 'pag_stands_efimera', madre: PAG.stands, titulo: 'Arquitectura efímera', slug: 'arquitectura-efimera', orden: 6, fotos: ['stand-oasis-climatico', 'stand-natura-sens', 'stand-lumina'] }),

  // ═══ Retail (modelo: Subservicio · Retail). Pendiente de Outstand si es servicio
  // del menú (así está en el menú del modelo) o subservicio; aquí, servicio con la
  // composición de la maqueta de subservicio y sus 7 subpáginas. ═══
  {
    id: PAG.retail, kind: 'servicio', internal_name: 'Retail', title: es('Diseño de espacios retail'), slug: es('retail'), sort_order: 2,
    seo: seo('Diseño de espacios retail',
      'Diseñamos espacios retail que convierten la experiencia de compra en una experiencia de marca: tiendas, concept stores, showrooms y espacios comerciales.'),
    meta: { resumen: es('Diseñamos espacios retail que convierten la experiencia de compra en una experiencia de marca.'), imagen: img('retail-tienda-ropa') },
    sections: [
      { type: 'titulo_pagina', design: { tamano: 'grande' }, content: {
        titulo: es('Diseño de\nespacios retail'),
        subtitulo: es('Diseñamos espacios retail que convierten la experiencia de compra en una experiencia de marca.'),
      } },
      { type: 'galeria', design: { columnas: 3, proporcion: 'libre' }, content: { imagenes: items('ga', [
        { imagen: img('stand-natura-sens') }, { imagen: img('stand-oasis-climatico') }, { imagen: img('stand-lumina') },
      ]) } },
      { type: 'texto', design: { ancho_lectura: 'medio' }, content: {
        titulo: es('El diseño de un espacio retail no solo muestra productos, expresa quién es la marca.'),
        texto: p('Hoy las personas pueden comprar casi cualquier producto desde cualquier lugar. Por eso, las tiendas físicas ya no compiten únicamente por vender: compiten por ofrecer una experiencia que sea transformadora para el público.',
          'En OUTSTAND estamos especializados en el diseño de espacios retail, desarrollando entornos comerciales donde identidad de marca, estrategia y experiencia de usuario trabajan juntas para crear espacios memorables.',
          'Diseñamos tiendas, concept stores, showrooms y espacios comerciales que ayudan a atraer clientes, reforzar el posicionamiento de la marca y generar relaciones duraderas.'),
      } },
      // En la maqueta la CTA de Retail tiene su propio texto: sección propia (no el bloque global).
      { type: 'cta', design: { fondo: 'lima', extension: 'caja' }, content: {
        texto: es('Transformamos espacios de manera fácil\npara generar un nuevo impacto.'),
        boton: aPagina(PAG.contacto, 'Contacto'),
      } },
      { type: 'pildoras', content: {
        titulo: es('¿Por qué invertir en el diseño de espacios retail?'),
        introduccion: es('El espacio físico sigue siendo uno de los principales puntos de contacto entre una marca y sus clientes.'),
        pildoras: items('pl', [
          { imagen: img('retail-datafono'), texto: es('Mejorar la experiencia de compra.') },
          { imagen: img('retail-tienda-ropa'), texto: es('Reforzar la identidad de marca.') },
          { imagen: img('retail-tienda-ocre'), texto: es('Diferenciarse frente a la competencia.') },
          { imagen: img('retail-supermercado'), texto: es('Incrementar el tiempo de permanencia en tienda.') },
          { imagen: img('retail-arco-rojo'), texto: es('Favorecer el descubrimiento de productos.') },
          { imagen: img('retail-popup-terraza'), texto: es('Generar una percepción de mayor calidad y valor.') },
        ]),
      } },
      { type: 'columnas', design: { disposicion: 'apilada', tamano_titulo: 'grande' }, content: { elementos: items('co', [
        { titulo: es('Estrategia y concepto\ndel espacio'), texto: es('Diseñamos espacios retail alineados con el posicionamiento de tu marca y tus objetivos comerciales. Cada decisión responde a una estrategia: atraer más, vender mejor y diferenciarte de la competencia.') },
        { titulo: es('Diseño de la experiencia\nde compra'), texto: es('Creamos recorridos intuitivos que facilitan la compra y hacen que cada visita resulte más cómoda, atractiva y memorable para el cliente.') },
        { titulo: es('Identidad de marca\naplicada al espacio'), texto: es('Materiales, iluminación, mobiliario, gráfica y acabados trabajan juntos para construir un espacio coherente con la personalidad de tu marca y reforzar su reconocimiento.') },
        { titulo: es('Producción e\nimplementación'), texto: es('Coordinamos la fabricación, la ejecución y el montaje de cada proyecto para garantizar un resultado fiel al diseño y una puesta en marcha sin imprevistos.') },
        { titulo: es('Espacios preparados\npara evolucionar'), texto: es('Diseñamos espacios flexibles que se adaptan a nuevas colecciones, campañas y necesidades del negocio, facilitando su evolución sin perder coherencia ni identidad.') },
      ]) } },
      { bloque: BLQ.presupuesto },
      { type: 'lista_enlaces', design: { tamano: 'grande', flecha: true }, content: { origen: 'subpaginas' } },
    ],
  },
  subservicio({ id: 'pag_retail_tiendas', madre: PAG.retail, titulo: 'Diseño de tiendas', slug: 'diseno-de-tiendas', orden: 1, fotos: ['retail-tienda-ropa', 'retail-tienda-ocre', 'retail-popup-terraza'] }),
  subservicio({ id: 'pag_retail_rediseno', madre: PAG.retail, titulo: 'Rediseño de espacios retail', slug: 'rediseno-de-espacios-retail', orden: 2, fotos: ['retail-tienda-ocre', 'retail-tienda-ropa', 'retail-supermercado'] }),
  subservicio({ id: 'pag_retail_popup', madre: PAG.retail, titulo: 'Pop-up stores', slug: 'pop-up-stores', orden: 3, fotos: ['retail-popup-terraza', 'retail-supermercado', 'retail-arco-rojo'] }),
  subservicio({ id: 'pag_retail_escaparates', madre: PAG.retail, titulo: 'Escaparates', slug: 'escaparates', orden: 4, fotos: ['retail-arco-rojo', 'retail-tienda-ocre', 'retail-tienda-ropa'] }),
  subservicio({ id: 'pag_retail_shopinshop', madre: PAG.retail, titulo: 'Shop in shop', slug: 'shop-in-shop', orden: 5, fotos: ['retail-supermercado', 'retail-tienda-ropa', 'retail-popup-terraza'] }),
  subservicio({ id: 'pag_retail_showrooms', madre: PAG.retail, titulo: 'Showrooms', slug: 'showrooms', orden: 6, fotos: ['retail-tienda-ropa', 'retail-arco-rojo', 'retail-tienda-ocre'] }),
  subservicio({ id: 'pag_retail_pdv', madre: PAG.retail, titulo: 'Experiencias en punto de venta', slug: 'experiencias-en-punto-de-venta', orden: 7, fotos: ['retail-datafono', 'retail-supermercado', 'retail-popup-terraza'] }),

  // ═══ Escenografía: está en el menú, sin maqueta ni textos → relleno ═══
  {
    id: PAG.escenografia, kind: 'servicio', internal_name: 'Escenografía', title: es('Escenografía'), slug: es('escenografia'), sort_order: 3,
    seo: seo('Escenografías para eventos', lorem(2)),
    meta: { resumen: es('Escenografías para eventos.'), imagen: img('instalacion-luz') },
    sections: [
      { type: 'titulo_pagina', design: { tamano: 'enorme' }, content: { titulo: es('Escenografía'), subtitulo: es('Lorem ipsum dolor sit amet') } },
      { type: 'galeria', design: { columnas: 3 }, content: { imagenes: items('ga', [
        { imagen: img('instalacion-luz') }, { imagen: img('retail-arco-rojo') }, { imagen: img('retail-supermercado') },
      ]) } },
      { type: 'texto', content: { titulo: es('Lorem ipsum dolor sit amet.'), texto: p(lorem(3)) } },
      { bloque: BLQ.cta },
      { bloque: BLQ.presupuesto },
    ],
  },

  // ═══ Trabajos (índice) y tres trabajos de ejemplo ═══
  {
    id: PAG.trabajos, kind: 'pagina', system_key: 'trabajos', internal_name: 'Trabajos', title: es('Trabajos'), slug: es('trabajos'), sort_order: 4,
    seo: seo('Trabajos', lorem(2)),
    sections: [
      { type: 'titulo_pagina', design: { tamano: 'enorme' }, content: { titulo: es('Trabajos'), subtitulo: es(lorem(1)) } },
      { type: 'trabajos', design: { columnas: 3, filtro: true }, content: { origen: 'todos' } },
    ],
  },
  trabajo({ id: 'pag_trabajo_lumina', titulo: 'Lumina', slug: 'lumina', orden: 1, portada: 'stand-lumina', fotos: ['stand-lumina', 'stand-natura-sens'] }),
  trabajo({ id: 'pag_trabajo_natura', titulo: 'Natura Sens', slug: 'natura-sens', orden: 2, portada: 'stand-natura-sens', fotos: ['stand-natura-sens', 'stand-lumina'] }),
  trabajo({ id: 'pag_trabajo_oasis', titulo: 'Oasis climático', slug: 'oasis-climatico', orden: 3, portada: 'stand-oasis-climatico', fotos: ['stand-oasis-climatico', 'instalacion-luz'] }),

  // ═══ Nosotros, Contacto y Blog: sin maqueta → relleno ═══
  {
    id: PAG.nosotros, kind: 'pagina', internal_name: 'Nosotros', title: es('Nosotros'), slug: es('nosotros'), sort_order: 5,
    seo: seo('Nosotros', lorem(2)),
    sections: [
      { type: 'titulo_pagina', design: { tamano: 'enorme' }, content: { titulo: es('Nosotros'), subtitulo: es(lorem(1)) } },
      { type: 'texto_largo', content: { cuerpo: { es: `<p>${lorem(4)}</p><h2>Lorem ipsum</h2><p>${lorem(3)}</p>` } } },
      { bloque: BLQ.cifras },
      { bloque: BLQ.logos },
    ],
  },
  {
    id: PAG.contacto, kind: 'pagina', system_key: 'contacto', internal_name: 'Contacto', title: es('Contacto'), slug: es('contacto'), sort_order: 6,
    seo: seo('Contacto', 'Cuéntanos tu proyecto: stands, espacios retail y escenografías para eventos. Escríbenos a hola@outstandesign.com.'),
    sections: [
      { type: 'titulo_pagina', design: { tamano: 'enorme' }, content: { titulo: es('Contacto'), subtitulo: es('Hagamos que tu marca destaque.') } },
      { type: 'formulario_contacto', design: { disposicion: 'texto_lado' }, content: {
        titulo: es('Cuéntanos tu proyecto'), introduccion: es(lorem(2)), mostrar_telefono: true, mostrar_servicio: true,
      } },
    ],
  },
  {
    id: PAG.blog, kind: 'pagina', system_key: 'blog', internal_name: 'Blog', title: es('Blog'), slug: es('blog'), sort_order: 7,
    show_in_lists: 0,
    seo: seo('Blog', lorem(2)),
    sections: [
      { type: 'titulo_pagina', design: { tamano: 'enorme' }, content: { titulo: es('Blog'), subtitulo: es(lorem(1)) } },
      { type: 'blog_lista', design: { columnas: 3 }, content: { numero: 0 } },
    ],
  },
]

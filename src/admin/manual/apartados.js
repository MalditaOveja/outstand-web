// Manual del panel (decisión 23; fase 3, parte 6): un apartado por pantalla.
// Datos puros, sin React. Marcas de los textos: ver texto.js
// (**negrita**, [[apartado]], [[apartado#parte|texto]], {Ctrl+Z}).
//
// Cada apartado de pantalla lleva:
//   para      para qué sirve, en dos frases
//   pasos     cómo se usa, en pasos cortos
//   opciones  qué hace cada opción ([nombre, explicación])
//   atajos    sus atajos de teclado ([teclas, qué hacen])
//   publicar  qué llega a la web al publicar y qué no
// y, si hace falta: partes (con su propio enlace, #parte), notas,
// noDisponible («Todavía no está disponible», sin hablar de fases) y relacionado.
//
// Al cambiar una pantalla, se cambia aquí su apartado. Las pruebas
// (tests/web/manual.test.jsx) fallan si una pantalla se queda sin apartado,
// si un enlace no lleva a su sitio o si se cuela un tecnicismo.

// ── Primeros pasos ──────────────────────────────────────────────────
const PRIMEROS_PASOS = [
  {
    clave: 'el-panel', titulo: 'El panel de un vistazo', grupo: 'Primeros pasos',
    palabras: 'barra menu lateral ayuda interrogacion empezar inicio',
    para: 'El panel es donde se cambia todo lo que se ve en la web: textos, fotos, páginas, menú, colores y textos legales. Arriba está la barra con el estado y el idioma en que escribes, a la izquierda el menú con todas las pantallas, y en cada pantalla, el botón «?» que abre su apartado de este manual.',
    pasos: [
      'Elige una pantalla en el menú de la izquierda. Están agrupadas: Contenido, Diseño, Legal e idiomas, Gestión y Ayuda.',
      'Haz los cambios. En el editor de página, en Bloques globales y en Menú y pie se guardan solos; en las demás pantallas, con el botón **Guardar**.',
      'Si tienes una duda, pulsa **?** arriba a la derecha de la pantalla: su apartado se abre a un lado, sin perder lo que estabas haciendo.',
    ],
    opciones: [
      { titulo: 'Barra superior', items: [
        ['Outstand panel', 'Vuelve a Inicio.'],
        ['Cambios sin publicar · Todo publicado', 'Dice si el borrador tiene cambios que todavía no están en la web. Si se ha vuelto a una versión anterior, dice «Lo publicado no coincide con el borrador». Ver [[borrador-y-publicar]].'],
        ['Publicar', 'Al lado del estado. Abre la revisión y pasa el borrador a la web. En lima si hay cambios. Ver [[borrador-y-publicar#publicar|Publicar]].'],
        ['Editando en ES · EN · CA', 'El idioma en el que escribes los textos. Ver [[idiomas-al-escribir]].'],
        ['Tu nombre', 'Con quién has entrado. En la web real, al lado sale **Salir**.'],
      ] },
      { titulo: 'Menú lateral', items: [
        ['Pantallas', 'La que estás viendo va en negro con letras lima.'],
        ['Plegar el menú', 'En el editor, el menú se queda en iconos para dejar sitio a la vista previa. Al pasar el ratón por un icono sale su nombre; el botón de abajo enseña los nombres.'],
        ['Manual', 'Este manual entero, con su índice y su buscador.'],
      ] },
      { titulo: 'Botón ?', items: [
        ['En las pantallas', 'Abre su apartado en un panel a la derecha. Se cierra con ✕ o con {Esc}, y vuelves a donde estabas.'],
        ['En las ventanas grandes', 'En Cambiar imagen, Poner un enlace, Añadir sección y Nueva página, el «?» lleva una flecha ↗: abre el apartado en otra pestaña, y la ventana sigue abierta.'],
      ] },
    ],
    atajos: [['{Tab}', 'Pasa de un botón al siguiente; {Mayús+Tab}, al anterior.'], ['{Esc}', 'Cierra la ventana o el panel de ayuda que esté abierto.']],
    publicar: { llega: ['Lo que se cambia en el panel, cuando se publica.'], noLlega: ['El propio panel: solo lo veis vosotras.'] },
    relacionado: ['borrador-y-publicar', 'guardado-y-deshacer', 'el-panel-en-el-movil', 'atajos-de-teclado'],
  },
  {
    clave: 'borrador-y-publicar', titulo: 'Borrador y publicar', grupo: 'Primeros pasos',
    palabras: 'publicacion publicar web publica en linea version revision avisos nota publicando publicado',
    para: 'Todo lo que cambias en el panel va primero a un borrador que solo veis vosotras. La web pública no cambia hasta que pulsas **Publicar**, y entonces cambia entera de una vez.',
    pasos: [
      'Cambia lo que quieras en el panel: se queda en el borrador.',
      'Mira cómo queda con la vista previa del editor o con **Vista previa ↗** (la página entera, en otra pestaña).',
      'Pulsa **Publicar** en la barra de arriba. Se abre la revisión: lo que impide publicar, en rojo, y lo que conviene mirar, en ámbar.',
      'Arregla lo rojo (cada aviso lleva **Arreglar**, que te lleva a su sitio) y mira lo ámbar. Si quieres publicar con avisos, marca **He visto los avisos y quiero publicar igualmente**.',
      'Escribe una nota si quieres («Nuevo subservicio Pop-up») y pulsa **Publicar**. En la barra sale «Publicando…» y, cuando la web ya enseña lo nuevo, «Publicado ✓».',
    ],
    opciones: [
      { titulo: 'En la barra superior', items: [
        ['Cambios sin publicar', 'En ámbar: el borrador tiene algo que la web todavía no tiene. En Inicio sale la lista.'],
        ['Todo publicado', 'En verde: la web y el borrador son iguales.'],
        ['Lo publicado no coincide con el borrador', 'En ámbar, después de **Volver a esta versión**: la web enseña una versión anterior y el borrador sigue como estaba. Se quita al publicar. Ver [[borrador-y-publicar#historial|Historial]].'],
        ['Publicar', 'En lima si hay cambios; sin destacar si está todo publicado (se puede publicar igualmente).'],
        ['Publicar en 1:23', 'Se puede publicar una vez cada 2 minutos: el botón dice cuánto falta.'],
        ['Publicando…', 'La web se está actualizando. Tarda de 1 a 3 minutos; puedes seguir trabajando. Al volver a una versión dice «Publicando la versión 12…».'],
        ['Publicado ✓', 'La web ya enseña la versión nueva. Al lado, **Ver la web ↗** la abre en otra pestaña.'],
      ] },
      { titulo: 'En la ventana Publicar', items: [
        ['Hay que arreglar', 'En rojo. Mientras esté, no se puede publicar: dos páginas con la misma dirección, un campo obligatorio vacío en español o un enlace a una página que ya no existe.'],
        ['Conviene revisar', 'En ámbar. Se puede publicar igualmente. Ver [[borrador-y-publicar#revision|qué se revisa]].'],
        ['Arreglar', 'Te lleva a la sección, a los Ajustes de la página, a Medios o a Legal, según el aviso. La ventana se cierra; vuelve a pulsar Publicar cuando acabes.'],
        ['Nota', 'Opcional, hasta 200 letras. Sirve para saber después qué se cambió.'],
        ['He visto los avisos…', 'Solo sale si hay avisos ámbar. Sin marcarla, Publicar no se puede pulsar.'],
      ] },
      { titulo: 'En páginas y secciones', items: [
        ['Visible · Oculta', 'Una página o sección oculta sigue en el borrador, pero no sale en la web al publicar.'],
        ['Descartar cambios', 'En el editor de una página que ya está en la web: la deja como en la web y quita sus cambios del borrador. Ver [[editor-de-pagina#descartar|Descartar cambios]].'],
      ] },
    ],
    partes: [
      {
        id: 'publicar', titulo: 'Publicar',
        para: 'Publicar pasa a la web todo el borrador de una vez: no se puede publicar solo una página. Si dos personas trabajan a la vez, se publica lo que hayan guardado las dos.',
      },
      {
        id: 'revision', titulo: 'Revisión antes de publicar',
        para: 'Antes de publicar, el panel mira toda la web. **Impide publicar** (rojo): dos páginas con la misma dirección; un contenido obligatorio vacío en español; un enlace a una página borrada. **Avisa** (ámbar): textos sin traducir en un idioma encendido; fotos sin descripción que no están marcadas como decorativas; páginas sin título o descripción para buscadores; páginas sin título principal o con más de uno; colores con poco contraste; enlaces a páginas ocultas (no saldrán); textos de relleno («lorem ipsum» o «[PENDIENTE…]»); y datos legales incompletos. La misma lista sale en [[inicio]].',
      },
      {
        id: 'si-no-se-actualiza', titulo: 'Si la web no se actualiza',
        para: 'Si a los 6 minutos la web sigue sin cambiar, debajo de la barra sale «La web aún no se ha actualizado. Sigue en línea la versión anterior; avisa a Adrián.». La web no se rompe: sigue la de antes. **Comprobar otra vez** vuelve a mirar. Si sale «Está publicado, pero no se ha podido avisar para generar la web», lo publicado está guardado, pero la web no va a cambiar sola: avisa a Adrián.',
      },
      {
        id: 'historial', titulo: 'Historial y volver a una versión',
        para: 'Cada publicación queda guardada como una versión, con su fecha, quién la hizo y su nota; se guardan las 30 últimas. En [[ajustes#historial|Ajustes › Historial de publicaciones]], **Ver** enseña cómo era la web en esa versión, y **Volver a esta versión** la pone otra vez en la web. Volver no borra nada: se guarda como una versión nueva, así que siempre puedes volver a la de antes. **El borrador no cambia**: lo que estés preparando sigue ahí, y la barra dice «Lo publicado no coincide con el borrador» hasta que vuelvas a publicar.',
      },
    ],
    publicar: { llega: ['Todo el borrador: páginas, secciones, menú, pie, colores, textos legales y ajustes.', 'Las direcciones nuevas: si cambias o borras la dirección de una página publicada, la antigua lleva sola a la nueva (o a su página madre), y los enlaces de Google no se rompen.'], noLlega: ['Lo oculto (páginas y secciones).', 'Los idiomas que estén en preparación.'] },
    relacionado: ['inicio', 'vista-previa', 'guardado-y-deshacer', 'ajustes'],
  },
  {
    clave: 'guardado-y-deshacer', titulo: 'Guardado y deshacer', grupo: 'Primeros pasos',
    palabras: 'guardar guardando deshacer rehacer automatico',
    para: 'En el editor de página, en Bloques globales y en Menú y pie los cambios se guardan solos en el borrador, un momento después de dejar de escribir. Lo que hagas ahí se puede deshacer paso a paso mientras no recargues la página.',
    pasos: [
      'Escribe o cambia algo. Arriba sale «Guardando…» y, enseguida, «Guardado».',
      'Si te equivocas, pulsa ↶ (o {Ctrl+Z}). Al pasar el ratón por el botón, dice qué va a deshacer.',
      'Para volver a hacerlo, pulsa ↷ (o {Ctrl+Mayús+Z}).',
      'En las demás pantallas (Medios, Marca, Legal, Ajustes…) los cambios se guardan con el botón **Guardar** de cada parte.',
    ],
    opciones: [{ items: [
      ['Guardando…', 'Se está guardando lo último que has cambiado.'],
      ['Guardado', 'Todo está en el borrador.'],
      ['Aviso en rojo o ámbar', 'Algo no se ha podido guardar: el aviso dice qué y, si se puede, ofrece **Reintentar**. Un dato que no vale sale en rojo junto a su campo.'],
      ['↶ Deshacer · ↷ Rehacer', 'Recorren los pasos de esta sesión. Varias pulsaciones seguidas de flechas, − o + cuentan como un solo paso.'],
      ['Después de descartar', 'Al descartar los cambios de una página, deshacer empieza de cero en esa página. Ver [[editor-de-pagina#descartar|Descartar cambios]].'],
    ] }],
    atajos: [['{Ctrl+Z}', 'Deshacer.'], ['{Ctrl+Mayús+Z} · {Ctrl+Y}', 'Rehacer.']],
    notas: [{ titulo: 'Si sales con algo sin guardar', texto: 'En las pantallas con **Guardar**, si te vas con cambios sin guardar, el panel te pregunta antes.' }, { titulo: 'En un Mac', texto: 'Donde dice {Ctrl}, usa {⌘}.' }],
    publicar: { llega: ['Lo guardado, cuando se publica.'], noLlega: ['Lo que deshaces: vuelve a como estaba.'] },
    relacionado: ['dos-personas-a-la-vez', 'borrador-y-publicar'],
  },
  {
    clave: 'dos-personas-a-la-vez', titulo: 'Dos personas a la vez', grupo: 'Primeros pasos',
    palabras: 'conflicto recargar ha cambiado otra persona silvana mireia turno editar yo editar aqui solo lectura esta editando banda pestana a la vez',
    para: 'Podéis trabajar a la vez en el panel, cada una desde su ordenador. Una página o un bloque global lo edita una sola persona cada vez: quien lo abre después lo puede mirar, pero no cambiar, hasta que le toque.',
    pasos: [
      'Si abres una página que otra persona está editando, arriba sale una banda ámbar: «Mireia está editando «Stands» desde las 10:42». Junto al nombre pone **Solo lectura**.',
      'Puedes mirarla entera: elegir secciones, cambiar de pestaña, de idioma y de tamaño en la vista previa. Lo que ella guarda te va llegando solo.',
      'Si necesitas editarla tú, pulsa **Editar yo** en la banda y confirma. Primero se guarda lo que ella tenía a medias («Guardando lo que Mireia tenía a medias…») y, en unos segundos, sale «Ahora editas tú «Stands»».',
      'A ella le sale «Silvana ha tomado el turno. Lo tuyo ya está guardado.» y su pantalla pasa a solo lectura. Si lo necesita, puede pedirlo otra vez con **Editar yo**.',
      'Si la otra persona cierra la página, la coges tú sola: sale en verde «Mireia ha cerrado «Stands». Ahora editas tú.».',
    ],
    opciones: [
      { titulo: 'Cuando no te toca', items: [
        ['Banda ámbar', 'Quién está editando y desde qué hora. Con **Editar yo** (en negro) pides editar tú.'],
        ['Solo lectura', 'Los campos se ven y se recorren con el teclado, pero no cambian. No salen las asas, los ojos, el menú ⋯, **Añadir sección**, deshacer, **Descartar cambios**, el interruptor de los ajustes finos ni **Cambiar imagen**.'],
        ['Si intentas cambiar algo', 'No pasa nada: ni escribir, ni pegar, ni arrastrar, ni {Ctrl+Z}. No se guarda nada.'],
      ] },
      { titulo: 'Pasar el turno', items: [
        ['Editar yo', 'Abre una ventana que explica qué pasará; empieza en **Cancelar**, así que pulsar {Intro} sin querer no hace nada. No se pierde nada: por eso es negra y no roja.'],
        ['Editar aquí', 'Si tienes la misma página abierta en dos pestañas, solo una edita. La otra lo dice («Ya estás editando «Stands» en otra pestaña») y **Editar aquí** la pasa a esa pestaña, sin preguntar.'],
        ['Si su ordenador no contesta', 'El turno pasa igual en unos 15 segundos. Si un ordenador se apaga o se queda sin conexión, la página queda libre al cabo de un minuto.'],
        ['Si no se ha podido guardar', 'Si al pasar el turno no se pudo guardar lo último de alguien (por ejemplo, sin conexión), su aviso lo dice: «Lo último que cambiaste no se ha podido guardar.»'],
        ['Deshacer', 'A quien deja de editar se le vacía ↶: deshacer podría pisar lo que haga la otra persona.'],
      ] },
      { titulo: 'En las demás pantallas', items: [
        ['Recargar', 'En Ajustes, Legal, Medios y las demás pantallas podéis estar las dos. Si tocáis lo mismo, el guardado se para antes de pisar el cambio de la otra y sale «… ha cambiado esto»: **Recargar** trae la versión más reciente y vuelves a hacer tu cambio sobre ella.'],
        ['Al descartar cambios', 'Si la otra persona cambia la página mientras tienes abierta la ventana de **Descartar cambios**, no se descarta nada y la ventana lo dice: pulsa **Recargar** para ver lo que hay ahora.'],
      ] },
    ],
    notas: [
      { titulo: 'Con el lector de pantalla', texto: 'Al abrir una página en solo lectura se oye «Solo lectura. Mireia está editando «Stands» desde las 10:42.». Cada campo dice que es de solo lectura y por qué, y si intentas cambiar algo se oye una vez: «Solo lectura: Mireia está editando «Stands».».' },
      { titulo: 'Un consejo', texto: 'Antes de pulsar **Editar yo**, si podéis, avisad a la otra persona: lo suyo se guarda, pero deja de poder editar.' },
    ],
    publicar: { llega: ['Lo que haya guardado cada una.'], noLlega: ['Nada de quien solo miraba: en solo lectura no se cambia nada.'] },
    relacionado: ['guardado-y-deshacer', 'editor-de-pagina', 'bloques-globales'],
  },
  {
    clave: 'idiomas-al-escribir', titulo: 'Escribir en varios idiomas', grupo: 'Primeros pasos',
    palabras: 'ingles catalan espanol traducir traduccion en preparacion es en ca',
    para: 'Los textos de la web se escriben en español, inglés y catalán, y el idioma lo eliges arriba, en «Editando en». El inglés y el catalán están en preparación: se pueden ir traduciendo, pero no salen en la web hasta que se encienden en Idiomas.',
    pasos: [
      'En la barra superior, pulsa **ES**, **EN** o **CA** al lado de «Editando en».',
      'Los campos de texto pasan a ese idioma. La vista previa del editor también.',
      'Escribe la traducción. Lo que no esté traducido se ve en español.',
    ],
    opciones: [{ items: [
      ['ES', 'El español: el idioma principal de la web. No se puede apagar.'],
      ['EN · CA con línea de puntos', 'En preparación: puedes traducir, pero ese idioma no sale en la web.'],
      ['EN/CA pendientes', 'En Páginas, la página tiene el título sin traducir en alguno de esos idiomas.'],
    ] }],
    notas: [{ titulo: 'Se recuerda', texto: 'El panel recuerda en este ordenador el último idioma que elegiste.' }],
    publicar: { llega: ['Los textos de los idiomas encendidos en [[idiomas]].', 'Si falta una traducción, el texto en español.'], noLlega: ['Los textos de los idiomas en preparación.'] },
    relacionado: ['idiomas', 'editor-de-pagina'],
  },
  {
    clave: 'el-panel-en-el-movil', titulo: 'El panel en el móvil', grupo: 'Primeros pasos',
    palabras: 'movil telefono tableta pantalla pequena hamburguesa',
    para: 'El panel también funciona en el móvil, para cambios rápidos como un texto o una foto. Los ajustes finos y el trabajo largo con la vista previa son más cómodos en el ordenador.',
    pasos: [
      'Abre el menú con el botón ☰ de la barra superior y elige la pantalla.',
      'En el editor, la lista de secciones y el formulario van uno debajo del otro.',
      'Para ver cómo queda, pulsa **Ver la vista previa**.',
    ],
    opciones: [{ items: [
      ['☰ · ✕', 'Abren y cierran el menú.'],
      ['Sin publicar', 'La versión corta de «Cambios sin publicar».'],
      ['Ajustes finos', 'Con la pantalla estrecha no hay asas sobre la vista previa: las cifras se cambian en la pestaña **Ajustes finos**, con − y +.'],
    ] }],
    notas: [{ titulo: 'La web en el móvil', texto: 'No hace falta un móvil para ver la web en pequeño: en el editor, la vista previa tiene el botón **Móvil**. Mientras no los toques, el móvil usa la mitad del aire del escritorio. Ver [[ajustes-finos]].' }],
    publicar: { llega: ['Lo mismo que desde el ordenador.'], noLlega: ['Nada distinto: el panel es el mismo.'] },
    relacionado: ['el-panel', 'ajustes-finos'],
  },
]

// ── Contenido ───────────────────────────────────────────────────────
const CONTENIDO = [
  {
    clave: 'inicio', titulo: 'Inicio', grupo: 'Contenido',
    palabras: 'resumen portada panel principal cambios accesos rapidos',
    para: 'El resumen del panel: cuándo se publicó por última vez, qué ha cambiado desde entonces y los últimos mensajes. Desde aquí también se llega rápido a lo más habitual.',
    pasos: [
      'Mira **Cambios sin publicar**: páginas, bloques y ajustes tocados desde la última publicación.',
      'Mira la **Revisión antes de publicar** y pulsa **Arreglar** en lo que quieras cambiar.',
      'Pulsa cualquiera para ir directamente a cambiarlo o revisarlo.',
      'Usa **Accesos rápidos** para crear una página o un trabajo.',
    ],
    opciones: [{ items: [
      ['Última publicación', 'Cuándo se publicó, quién y con qué nota. Debajo, el último cambio del borrador.'],
      ['Accesos rápidos', 'Nueva página y Nuevo trabajo, sin pasar por sus pantallas.'],
      ['Cambios sin publicar', 'La lista de lo cambiado, con un enlace a cada cosa.'],
      ['Revisión antes de publicar', 'Lo mismo que enseña la ventana Publicar: en rojo, lo que impide publicar; en ámbar, lo que conviene revisar. Cada aviso lleva **Arreglar**. **Revisar otra vez** la vuelve a hacer. Ver [[borrador-y-publicar#revision|qué se revisa]].'],
      ['Últimos mensajes', 'Los cinco últimos del formulario de contacto, con **Nuevo** si no se han leído.'],
    ] }],
    noDisponible: [
      { titulo: 'Nuevo artículo', texto: 'El acceso rápido para escribir un artículo del blog.' },
    ],
    publicar: { llega: ['Nada: Inicio solo resume.'], noLlega: ['Esta pantalla es solo del panel.'] },
    relacionado: ['borrador-y-publicar', 'paginas', 'mensajes'],
  },
  {
    clave: 'paginas', titulo: 'Páginas y Nueva página', grupo: 'Contenido',
    palabras: 'arbol servicios subservicios crear borrar duplicar ordenar ocultar plantilla',
    para: 'Todas las páginas de la web, ordenadas como en la web: Inicio, Servicios con sus subservicios, Trabajos, Otras páginas y Blog. Aquí se crean, se ordenan, se ocultan, se duplican y se borran.',
    pasos: [
      'Pulsa el nombre de una página para abrirla en el [[editor-de-pagina]].',
      'Para cambiar el orden, arrastra la página por su asa ⠿ dentro de su grupo, o usa ↑ ↓.',
      'Para crear una, pulsa **Nueva página** (ver [[paginas#nueva-pagina|Nueva página]], más abajo).',
    ],
    opciones: [
      { titulo: 'En cada página', items: [
        ['Nombre y dirección', 'El nombre interno (solo del panel) y dónde está en la web, por ejemplo /stands.'],
        ['Servicio, Subservicio, Página…', 'Su plantilla.'],
        ['Oculta', 'No sale en la web. Una página nueva nace oculta.'],
        ['Cambios sin publicar', 'Tiene cambios que la web todavía no tiene.'],
        ['EN/CA pendientes', 'Le falta el título en inglés o en catalán.'],
        ['↑ ↓', 'Sube o baja la página dentro de su grupo.'],
        ['Ocultar · Mostrar', 'La quita de la web o la vuelve a poner, sin borrarla.'],
        ['Duplicar', 'Crea una copia con todas sus secciones, oculta.'],
        ['Borrar', 'La borra con sus secciones y pregunta adónde llevar a quien entre por su dirección antigua. No se puede deshacer. Inicio, Trabajos, Blog y Contacto no se pueden borrar, ni una página que tenga subpáginas.'],
      ] },
    ],
    partes: [{
      id: 'nueva-pagina', titulo: 'Nueva página',
      para: 'La ventana para crear una página. La plantilla solo decide las secciones con las que nace; después todo se puede cambiar.',
      pasos: [
        'Elige la plantilla: Servicio, Subservicio, Página libre, Contacto…',
        'Si es un subservicio, elige el servicio del que cuelga.',
        'Escribe el nombre: también será su título en español. La dirección se propone sola; puedes cambiarla.',
        'Marca **Añadir al menú principal** si quieres que salga en el menú.',
        'Pulsa **Crear y editar**. La página se abre en el editor, oculta.',
      ],
      opciones: [{ items: [
        ['Plantilla', 'Las secciones con las que empieza la página.'],
        ['Servicio del que cuelga', 'Solo en los subservicios: su dirección empieza por la del servicio (/stands/…).'],
        ['Nombre', 'El nombre en el panel y el título en español.'],
        ['Dirección ES', 'Solo minúsculas sin tildes, números y guiones.'],
        ['Añadir al menú principal', 'La pone al final del menú.'],
      ] }],
    }],
    publicar: { llega: ['Las páginas visibles, en este orden en las listas y en el menú.', 'Si cambias o borras una dirección que ya estaba en la web, quien entre por la antigua irá a la nueva.'], noLlega: ['Las páginas ocultas (ni sus subpáginas).'] },
    relacionado: ['editor-de-pagina', 'ajustes-de-la-pagina', 'menu-y-pie'],
  },
  {
    clave: 'editor-de-pagina', titulo: 'Editor de página', grupo: 'Contenido',
    palabras: 'secciones lista formulario editar pagina contenido diseno ojo asa duplicar copiar descartar cambios sin publicar como en la web solo lectura editar yo esta editando',
    para: 'Aquí montas una página de la web con secciones: eliges una, cambias sus textos, imágenes y diseño, y ves el resultado al momento en la vista previa. Todo se guarda solo en el borrador; la web no cambia hasta que se publica.',
    pasos: [
      'En **Páginas**, pulsa el nombre de la página. El editor tiene tres zonas: la lista de secciones a la izquierda, el formulario en el centro y la vista previa a la derecha.',
      'Elige una sección en la lista, o haz clic sobre ella en la vista previa.',
      'Cámbiala en el formulario: **Contenido** para los textos, las imágenes y los enlaces; **Diseño** para el fondo, el espaciado y las demás opciones; **Ajustes finos** para el aire y los tamaños al píxel.',
      'Mira el cambio en la vista previa mientras escribes. Arriba verás «Guardando…» y, enseguida, «Guardado».',
      'Para añadir una sección, pasa el ratón entre dos filas de la lista y pulsa **+ Añadir sección** (o usa el botón del final de la lista). Se abre la [[biblioteca-de-secciones]].',
      'Para cambiar el orden, arrastra la sección por su asa ⠿.',
      'Para ver la página entera como en la web, pulsa **Vista previa ↗**: se abre en otra pestaña.',
    ],
    opciones: [
      { titulo: 'Cabecera', items: [
        ['Páginas › Servicio', 'Vuelve a la lista de páginas. La segunda palabra es el tipo de página.'],
        ['Nombre y dirección', 'Cómo se llama la página y, junto al tipo de página, dónde está en la web (por ejemplo, /stands). **Visible** u **Oculta** dice si sale en la web.'],
        ['Secciones · Ajustes de la página', 'El contenido de la página, o sus datos: título, dirección, cómo sale en los buscadores… Ver [[ajustes-de-la-pagina]].'],
        ['Sin publicar', 'En ámbar, junto al nombre: esta página tiene cambios que todavía no están en la web.'],
        ['Solo lectura', 'En gris, junto al nombre: otra persona está editando la página y tú solo puedes mirarla. Ver [[editor-de-pagina#solo-lectura|Si otra persona la está editando]].'],
        ['Guardado', '«Guardando…», «Guardado» o un aviso si algo no se ha podido guardar.'],
        ['↶ ↷', 'Deshacer y rehacer el último cambio. Al pasar el ratón dicen qué van a deshacer.'],
        ['Descartar cambios', 'Deja la página como está en la web. Solo sale si la página ya se ha publicado y tiene cambios desde entonces. Ver [[editor-de-pagina#descartar|Descartar cambios]].'],
        ['Vista previa ↗', 'La página entera, como se verá en la web, en otra pestaña.'],
        ['?', 'Abre este apartado a un lado, sin salir del editor.'],
      ] },
      { titulo: 'Lista de secciones', items: [
        ['Asa ⠿', 'Arrastra para cambiar el orden. Con el teclado: ponte en el asa y usa {↑} {↓}.'],
        ['Número y nombre', 'El orden en la página y el tipo de sección. Debajo, su primer texto o un resumen, como «3 imágenes».'],
        ['Punto azul', 'La sección tiene ajustes finos.'],
        ['Ojo', 'Oculta la sección: no sale en la web, pero no se borra. Oculta, se ve más clara y con el ojo tachado.'],
        ['Menú ⋯', 'Añadir sección debajo, Duplicar, Copiar a otra página, Subir, Bajar y, aparte y en rojo, Borrar (pide confirmación).'],
      ] },
      { titulo: 'Formulario', items: [
        ['Contenido', 'Textos, imágenes, botones y listas de la sección, en el idioma de «Editando en». Ver [[editor-de-texto]] y [[cambiar-imagen]].'],
        ['Diseño', 'Opciones cerradas: fondo, espaciado, alineación, tamaños… El color del texto se elige solo para que se lea bien.'],
        ['Ajustes finos', 'Aire, ancho, alto y posición de cada elemento, al píxel. Ver [[ajustes-finos]].'],
        ['Bloque global', 'Si la sección es un bloque compartido con otras páginas, el formulario lo dice y lleva a [[bloques-globales]]: el cambio se verá en todas.'],
      ] },
      { titulo: 'Vista previa', items: [
        ['Escritorio · Tableta · Móvil', 'El tamaño de pantalla que se ve: 1440, 820 o 390 píxeles. También decide qué se ajusta en Ajustes finos: el escritorio o el móvil.'],
        ['Porcentaje', 'Cuánto se ha reducido la vista para que quepa. No cambia la web.'],
        ['Actualizar', 'Vuelve a leer el resto de la web (menú, pie, bloques y otras páginas).'],
        ['Ajustes finos (interruptor)', 'Apagado, un clic elige una sección (marco negro con su nombre en lima). Encendido, elige un elemento suelto, como el título o una imagen (en azul, con asas para arrastrar).'],
        ['Clic en una foto', 'En la sección elegida, abre [[cambiar-imagen]].'],
      ] },
    ],
    atajos: [
      ['{Ctrl+Z}', 'Deshacer.'],
      ['{Ctrl+Mayús+Z} · {Ctrl+Y}', 'Rehacer.'],
      ['{↑} {↓} en el asa', 'Subir o bajar la sección.'],
      ['{↑} {↓} {Inicio} {Fin} en el menú ⋯', 'Recorrer las opciones; {Intro} elige y {Esc} cierra.'],
    ],
    publicar: {
      llega: ['Las secciones visibles, en el orden de la lista.', 'Sus textos, imágenes, diseño y ajustes finos.', 'Los textos de los idiomas que estén encendidos en la web.'],
      noLlega: ['Las secciones ocultas.', 'Los textos en inglés o catalán mientras esos idiomas estén en preparación.', 'Los marcos, asas y cifras azules de la vista previa: son solo del panel.'],
    },
    notas: [
      { titulo: 'Para que llegue a la web', texto: 'Lo que cambias aquí se guarda solo en el borrador. Para que se vea en la web, pulsa **Publicar** en la barra de arriba. Ver [[borrador-y-publicar]].' },
      { titulo: 'Si aparece «… ha cambiado esta sección»', texto: 'Casi nunca pasa, porque una página la edita una sola persona cada vez. Si aparece, el guardado se para para no pisar el cambio de la otra: pulsa **Recargar** y sigue desde lo último. Ver [[dos-personas-a-la-vez]].' }],
    partes: [{
      id: 'solo-lectura', titulo: 'Si otra persona la está editando',
      para: 'Una página la edita una sola persona cada vez. Si la abres mientras otra la edita, la ves entera pero en solo lectura, con una banda ámbar arriba que dice quién la edita y desde qué hora.',
      pasos: [
        'Mira lo que necesites: elige secciones en la lista o en la vista previa, cambia entre Contenido, Diseño y Ajustes finos, de idioma y de tamaño. La página se pone al día sola con lo que ella guarda.',
        'Para editar tú, pulsa **Editar yo** en la banda y confirma. Lo suyo se guarda antes y, en unos segundos, editas tú.',
        'Si ella cierra la página, la coges tú sola y sale en verde «Mireia ha cerrado «Stands». Ahora editas tú.».',
      ],
      opciones: [{ items: [
        ['Qué no sale', 'Las asas, los ojos, el menú ⋯, **Añadir sección**, deshacer, **Descartar cambios**, el interruptor de los ajustes finos, **Cambiar imagen** y los botones del editor de texto.'],
        ['Qué sí se puede', 'Elegir sección, cambiar de pestaña, de idioma (en «Editando en») y de tamaño en la vista previa. Los campos se recorren con el teclado.'],
        ['Si te quitan el turno', 'Sale «Silvana ha tomado el turno. Lo tuyo ya está guardado.» con **Entendido**, y tu pantalla pasa a solo lectura.'],
      ] }],
    }, {
      id: 'descartar', titulo: 'Descartar cambios',
      para: 'Deja la página exactamente como está en la web y quita del borrador todo lo que has cambiado en ella desde la última publicación. No se puede deshacer, así que antes de descartar el panel te enseña lo que se pierde.',
      pasos: [
        'Abre la página en el editor. Si ya está en la web y tiene cambios, junto a su nombre sale **Sin publicar** en ámbar y, arriba, el botón **Descartar cambios**.',
        'Pulsa **Descartar cambios**. Se abre una ventana en rojo con lo que se pierde: las secciones cambiadas, las nuevas, las borradas (que vuelven), el orden y los Ajustes de la página.',
        'Léelo con calma: la ventana empieza en **Cancelar**, así que pulsar {Intro} sin querer no descarta nada.',
        'Si quieres seguir, pulsa **Descartar los cambios**. Abajo sale «Cambios descartados: «Stands» está como en la web.» y la vista previa enseña la página como en la web.',
      ],
      opciones: [{ items: [
        ['Qué vuelve', 'Las secciones como estaban (también las ocultas y los textos en inglés o catalán que se estaban preparando), su orden, sus ajustes finos y los Ajustes de la página. Si vuelve la dirección de antes, sus subpáginas también recuperan la suya.'],
        ['Qué no cambia', 'Las demás páginas, los bloques globales, las fotos de Medios y el orden de la página en la lista de Páginas.'],
        ['Deshacer', 'Después de descartar, ↶ empieza de cero: lo descartado no se puede recuperar.'],
        ['Cuándo no sale', 'En una página que nunca se ha publicado (no tiene a qué volver), en una página sin cambios y si lo que está en la web se publicó antes de poder descartar (al volver a publicar, ya sale).'],
        ['Si no se puede', 'Si la dirección que tenía la usa ahora otra página, o si ya no existe un bloque global o la página madre que tenía, la ventana lo dice y no cambia nada.'],
      ] }],
    }],
    relacionado: ['biblioteca-de-secciones', 'ajustes-finos', 'editor-de-texto', 'cambiar-imagen', 'bloques-globales'],
  },
  {
    clave: 'biblioteca-de-secciones', titulo: 'Biblioteca de secciones', grupo: 'Contenido',
    palabras: 'anadir seccion nueva tipos catalogo',
    para: 'La ventana para añadir una sección a la página, con todos los tipos agrupados. También están los bloques globales, que se comparten con otras páginas.',
    pasos: [
      'En el editor, pulsa **+ Añadir sección** entre dos secciones o al final de la lista.',
      'Busca el tipo en su grupo: Cabeceras, Texto, Imagen, Listas, Llamadas a la acción, Contenido automático, Formularios o Bloques globales.',
      'Pulsa la tarjeta. La sección entra en ese sitio con textos de ejemplo.',
      'Cambia sus textos y sus fotos en el formulario.',
    ],
    opciones: [{ items: [
      ['Tarjeta', 'El nombre del tipo y para qué sirve. Ver [[tipos-de-seccion]].'],
      ['Bloques globales', 'Secciones compartidas, como la llamada a contacto o los logos: se cambian en un solo sitio y se ven igual en todas las páginas.'],
      ['Textos [PENDIENTE: …]', 'Los textos de ejemplo de una sección nueva empiezan así, para que se vea que falta cambiarlos.'],
    ] }],
    atajos: [['{Esc}', 'Cierra la ventana sin añadir nada.']],
    publicar: { llega: ['La sección nueva, con lo que le pongas.'], noLlega: ['Nada mientras no la añadas.'] },
    notas: [{ titulo: 'Un aviso', texto: 'Si una sección se queda con un texto [PENDIENTE: …], se verá así en la web. Cámbialo antes de publicar.' }],
    relacionado: ['tipos-de-seccion', 'editor-de-pagina', 'bloques-globales'],
  },
  {
    clave: 'ajustes-de-la-pagina', titulo: 'Ajustes de la página', grupo: 'Contenido',
    palabras: 'seo buscadores google titulo descripcion direccion cabecera clara oscura ficha visible listas indexar compartir',
    para: 'Los datos de una página que no son sus secciones: el título, la dirección, la cabecera y cómo sale en Google y al compartirla. Se abren con la pestaña **Ajustes de la página** del editor y se guardan solos.',
    pasos: [
      'En el editor, pulsa la pestaña **Ajustes de la página**.',
      'Cambia lo que necesites. Los textos van en el idioma de «Editando en».',
      'Vuelve a **Secciones** para seguir con el contenido.',
    ],
    opciones: [
      { titulo: 'Direcciones', items: [
        ['ES · EN · CA', 'Dónde estará la página en cada idioma. Las de inglés y catalán solo existen con el idioma encendido.'],
        ['Plantilla', 'El tipo de página. No se puede cambiar.'],
      ] },
      { titulo: 'Ajustes', items: [
        ['Nombre interno', 'Cómo se llama en el panel. No sale en la web.'],
        ['Título visible', 'El título de la página en la web y en la pestaña del navegador.'],
        ['Dirección', 'La parte final de la dirección: solo minúsculas sin tildes, números y guiones.'],
        ['Cabecera', 'Clara (logo y menú oscuros) u oscura (para ir con la portada con logo).'],
        ['Visible', 'Si sale en la web.'],
        ['Aparecer en listas', 'Si sale en las listas automáticas de páginas (por ejemplo, los subservicios de un servicio).'],
        ['SEO', 'Cómo sale en Google: título (mejor hasta 60 letras), descripción (entre 120 y 155), imagen para compartir en redes y **No indexar** (que Google no la enseñe).'],
        ['Ficha', 'En servicios y subservicios, el resumen y la imagen de las tarjetas y listas. En los trabajos, el cliente, el año, los servicios, la portada y si es destacado.'],
      ] },
      { titulo: 'Página madre', items: [['Servicio del que cuelga', 'Solo en subservicios: lo pasa a otro servicio con **Cambiar de servicio**. Su dirección cambia con él.']] },
    ],
    atajos: [['{Ctrl+Z}', 'Deshacer el último cambio de los ajustes.']],
    publicar: { llega: ['El título, la dirección, la cabecera y lo de los buscadores.', 'Si cambias una dirección que ya estaba en la web, la antigua llevará a la nueva.'], noLlega: ['El nombre interno.'] },
    relacionado: ['editor-de-pagina', 'paginas'],
  },
  {
    clave: 'ajustes-finos', titulo: 'Ajustes finos', grupo: 'Contenido',
    palabras: 'aire margen pixel px mover ancho alto proporcion asas azul tope heredar restablecer espacio',
    para: 'Los ajustes finos sirven para dar aire, mover y cambiar el tamaño de cada elemento de una sección al píxel, viéndolo en la vista previa. Siempre con topes: nada se sale de la pantalla ni tapa a otro elemento.',
    pasos: [
      'En el editor, elige la sección y enciende el interruptor **Ajustes finos** de la vista previa.',
      'Haz clic en el elemento que quieras: el título, el texto, una imagen… Se marca en azul con asas.',
      'Arrastra las asas para dar aire arriba o abajo, o para cambiar el ancho o el alto. Las cifras se ven mientras arrastras.',
      'O usa las flechas del teclado: 1 píxel cada vez, 10 con {Mayús}.',
      'Para escribir una cifra exacta, usa la pestaña **Ajustes finos** del formulario, con − y +.',
      'Para el móvil, pulsa **Móvil** en la barra de la vista previa y ajústalo aparte.',
    ],
    opciones: [
      { titulo: 'Qué se ajusta', items: [
        ['Aire arriba y abajo', 'El espacio vacío por encima y por debajo del elemento (en la sección, su relleno).'],
        ['Mover', 'Desplazar el elemento a izquierda o derecha dentro de su hueco. Nunca fuera de él.'],
        ['Ancho', 'El ancho de una caja de texto, como mucho el de su columna.'],
        ['Alto o proporción', 'En las imágenes: el alto, o la proporción (4:3, 1:1…). Mandan sobre lo elegido en Diseño.'],
      ] },
      { titulo: 'Cómo se ve cada cifra', items: [
        ['auto, en cursiva', 'Automático: lo decide el diseño. Borde discontinuo.'],
        ['Cifra azul con ✕', 'Ajustada a mano. ✕ la vuelve a automático.'],
        ['· hereda', 'En el móvil: viene del escritorio mientras no la toques.'],
        ['⚠ tope, en ámbar', 'Ha llegado a su límite; debajo pone por qué, y el botón que ya no hace nada se apaga.'],
        ['Error en rojo', 'Una cifra escrita fuera de los límites no se guarda.'],
      ] },
      { titulo: 'Otros botones', items: [
        ['− · +', 'Restan o suman 1 píxel (10 con {Mayús}).'],
        ['↺ Restablecer', 'Quita los ajustes: del elemento en escritorio, del elemento en móvil o de toda la sección.'],
        ['Escritorio · Móvil (etiqueta)', 'Qué se está ajustando. Lo decide la barra de la vista previa; con **Tableta**, se ajusta el escritorio.'],
      ] },
    ],
    notas: [
      { titulo: 'El móvil', texto: 'Mientras no lo toques, el móvil usa la mitad del aire y del alto del escritorio, y la misma proporción. Los anchos y el mover no pasan al móvil.' },
      { titulo: 'Límites', texto: 'Aire: de 0 a 400 píxeles en escritorio y hasta 200 en móvil. Ancho: de 120 a 1440. Mover: hasta 720 a cada lado. Alto: de 80 a 1200.' },
      { titulo: 'Qué no tiene', texto: 'El menú de la cabecera no tiene ajustes finos. Los de un bloque global se hacen en [[bloques-globales]] y valen en todas las páginas. Con la pantalla estrecha no hay asas: se usa la pestaña.' },
    ],
    atajos: [
      ['{↑} {↓}', 'Pasan aire de arriba abajo del elemento elegido.'],
      ['{←} {→}', 'Mueven el elemento dentro de su hueco.'],
      ['{Mayús} + flecha', '10 píxeles cada vez.'],
      ['{Esc}', 'Suelta el elemento elegido.'],
      ['{↑} {↓} en una cifra', 'Suman o restan 1 (10 con {Mayús}).'],
    ],
    publicar: { llega: ['El aire, el ancho, el alto, la proporción y el mover de cada elemento, en escritorio y en móvil.'], noLlega: ['El azul, las asas, las rayas y las cifras: son solo del panel.'] },
    relacionado: ['editor-de-pagina', 'glosario', 'el-panel-en-el-movil'],
  },
  {
    clave: 'editor-de-texto', titulo: 'Editor de texto y enlaces', grupo: 'Contenido',
    palabras: 'negrita cursiva enlace link titulo subtitulo lista cita pegar word google docs marcador',
    para: 'Los campos de texto largo tienen una barra de botones para dar formato: negrita, cursiva, enlaces y, en los textos largos, títulos, listas, citas e imágenes. Al pegar desde Word o Google Docs, se queda el formato útil y se quita lo demás.',
    pasos: [
      'Escribe en el campo como en cualquier documento.',
      'Selecciona una palabra y pulsa un botón de la barra (o su atajo).',
      'Para un enlace, selecciona el texto y pulsa el botón del enlace: se abre la ventana [[editor-de-texto#enlace|Poner un enlace]].',
      'Para pegar, copia del documento y pega con {Ctrl+V}.',
    ],
    opciones: [{ items: [
      ['Negrita · Cursiva', 'Destacan una palabra o una frase.'],
      ['Enlace', 'Lleva a una página de la web, a otra web, a un correo o a un teléfono.'],
      ['H2 · H3', 'Título y subtítulo dentro del texto (solo en los textos largos).'],
      ['Listas', 'Con viñetas o numerada.'],
      ['Cita', 'Un párrafo destacado.'],
      ['Salto de línea', 'Una línea nueva sin empezar párrafo ({Mayús+Intro}).'],
      ['Imagen', 'Una foto de Medios dentro del texto, sin encuadre.'],
      ['Insertar marcador', 'Solo en las páginas legales: los titulares, el correo, la tabla de cookies o la fecha, que se rellenan solos. Ver [[legal]].'],
    ] }],
    partes: [{
      id: 'enlace', titulo: 'Poner un enlace',
      para: 'La ventana para crear o cambiar un enlace. Si enlazas una página de la web, el enlace sigue funcionando aunque esa página cambie de dirección.',
      pasos: ['Elige a dónde lleva: una página de la web, otra web, un correo o un teléfono.', 'Elige la página o escribe la dirección, el correo o el teléfono.', 'Pulsa **Poner el enlace**.'],
      opciones: [{ items: [
        ['Página', 'Una página de la web. Debajo, **Ancla** (opcional) lleva a una parte concreta de esa página.'],
        ['Otra web', 'Tiene que empezar por https://. Se abre en otra pestaña.'],
        ['Correo · Teléfono', 'Al pulsarlo, se abre el correo o la llamada.'],
        ['Texto del enlace', 'Solo en los botones: lo que se lee. Si se deja vacío, el título de la página.'],
        ['Quitar el enlace', 'Deja el texto sin enlace.'],
      ] }],
    }],
    atajos: [['{Ctrl+B}', 'Negrita.'], ['{Ctrl+I}', 'Cursiva.'], ['{Ctrl+K}', 'Poner un enlace.'], ['{Mayús+Intro}', 'Salto de línea.'], ['{←} {→} en la barra', 'Recorren los botones.']],
    publicar: { llega: ['El texto con su formato y sus enlaces.'], noLlega: ['Los colores, tipos de letra y tamaños pegados de otros documentos: la web usa los suyos.'] },
    relacionado: ['editor-de-pagina', 'cambiar-imagen', 'legal'],
  },
  {
    clave: 'cambiar-imagen', titulo: 'Cambiar imagen', grupo: 'Contenido',
    palabras: 'foto imagen encuadre punto focal zoom recorte decorativa texto alternativo subir',
    para: 'La ventana para poner o cambiar una foto y decidir su encuadre: qué parte de la foto se ve siempre y cuánto se acerca. Se ve a la vez cómo queda en escritorio y en móvil.',
    pasos: [
      'Pulsa **Cambiar imagen** en el formulario, o haz clic en la foto en la vista previa (en la sección elegida).',
      'Elige una foto de la biblioteca, búscala por su nombre o arrastra una nueva para subirla.',
      'Arrastra el punto a lo más importante de la foto: el recorte siempre lo dejará dentro.',
      'Si hace falta, acércala con el **Zoom** (de 100 % a 200 %).',
      'Pulsa **Usar esta imagen**. Cada cambio se guarda al momento y se puede deshacer.',
    ],
    opciones: [{ items: [
      ['Buscar en Medios', 'Busca por el nombre de la foto.'],
      ['Punto focal', 'Lo más importante de la foto. Con el teclado, se mueve con las flechas.'],
      ['Zoom', 'Cuánto se acerca la foto dentro de su hueco.'],
      ['Así se verá en escritorio · En móvil', 'La foto con la forma real que tendrá en cada pantalla.'],
      ['Volver al centro y 100 %', 'Quita el encuadre.'],
      ['Imagen decorativa', 'Para fotos de adorno: los lectores de pantalla se la saltan.'],
      ['Texto alternativo (de Medios)', 'La descripción de la foto para quien no la ve. Se cambia en Medios, con **Editar en Medios**.'],
      ['Quitar la imagen', 'Deja el hueco sin foto (si el campo lo permite).'],
      ['Cancelar', 'Deja la foto como estaba al abrir la ventana.'],
    ] }],
    atajos: [['Flechas en el punto', 'Mueven el punto focal.'], ['{Esc}', 'Cierra la ventana (como Cancelar).']],
    notas: [{ titulo: 'Logos', texto: 'Los logos se ven siempre enteros: no tienen encuadre.' }, { titulo: 'Otra foto', texto: 'Al elegir otra foto, el encuadre vuelve al centro y al 100 %.' }],
    publicar: { llega: ['La foto con su encuadre y su zoom, en el tamaño justo para cada pantalla.', 'Su texto alternativo.'], noLlega: ['El punto y las vistas de la ventana.'] },
    relacionado: ['medios', 'editor-de-pagina'],
  },
  {
    clave: 'medios', titulo: 'Medios', grupo: 'Contenido',
    palabras: 'biblioteca fotos imagenes subir borrar texto alternativo donde se usa logos svg',
    para: 'La biblioteca con todas las fotos y logos de la web. Aquí se suben, se les pone nombre y texto alternativo, se ve dónde se usa cada una y se borran las que no se usan.',
    pasos: [
      'Arrastra tus fotos a la pantalla, o pulsa **Subir imágenes**. Se preparan y se suben de una en una.',
      'Pulsa una foto para abrir su ficha.',
      'Escribe su **Texto alternativo**: qué se ve en ella, en una frase.',
      'Pulsa **Guardar**.',
    ],
    opciones: [{ items: [
      ['Buscar', 'Por nombre o por texto alternativo.'],
      ['Todas · En uso · Sin usar · Sin texto alternativo', 'Filtros de la biblioteca.'],
      ['Nombre (solo para el panel)', 'Para encontrarla. No sale en la web.'],
      ['Texto alternativo', 'La descripción para quien no ve la foto, por idioma. Si falta, sale **Sin texto alternativo**.'],
      ['Color dominante', 'El color medio de la foto. Se usa mientras carga.'],
      ['Dónde se usa', 'Las páginas, bloques y ajustes que la tienen, con un enlace a cada uno.'],
      ['Borrar', 'Solo si no se usa en ningún sitio. No se puede deshacer.'],
    ] }],
    notas: [
      { titulo: 'Al subir', texto: 'Cada foto se guarda en cuatro tamaños, sin los datos de la cámara ni de dónde se hizo. El archivo puede ser grande: el panel lo reduce.' },
      { titulo: 'Logos', texto: 'Mejor en SVG: se adapta a cualquier tamaño.' },
    ],
    publicar: { llega: ['Las fotos que se usan, con su texto alternativo.'], noLlega: ['Las fotos que no se usan en ningún sitio.', 'Su nombre interno.'] },
    relacionado: ['cambiar-imagen', 'marca'],
  },
  {
    clave: 'bloques-globales', titulo: 'Bloques globales', grupo: 'Contenido',
    palabras: 'bloque compartido cta cifras logos presupuesto usado en todas las paginas solo lectura editar yo esta editando',
    para: 'Los bloques globales son secciones que se editan una vez y se repiten en varias páginas, como la llamada a contacto, las cifras o los logos de clientes. Un cambio aquí se ve en todas las páginas que los usan.',
    pasos: [
      'Pulsa **Editar** en el bloque que quieras.',
      'Cámbialo como una sección del editor: Contenido, Diseño y Ajustes finos, con su vista previa. Se guarda solo.',
      'Para ponerlo en una página, en el editor pulsa **+ Añadir sección** y elígelo en el grupo **Bloques globales**.',
    ],
    opciones: [{ items: [
      ['Usado en', 'Las páginas que tienen el bloque.'],
      ['Del sistema', 'El menú y el pie: no se pueden borrar. Se editan en [[menu-y-pie]].'],
      ['Borrar', 'Solo si no se usa en ninguna página. No se puede deshacer.'],
      ['Ajustes finos', 'Los de un bloque global valen en todas las páginas.'],
      ['Solo lectura', 'Un bloque lo edita una sola persona cada vez (también el menú y el pie). Si otra lo está editando, sale la banda «Mireia está editando el bloque «Presupuesto» desde las 10:42» y lo puedes mirar, pero no cambiar. **Editar yo** te pasa el turno. Ver [[dos-personas-a-la-vez]].'],
    ] }],
    atajos: [['{Ctrl+Z}', 'Deshacer.'], ['{Ctrl+Mayús+Z}', 'Rehacer.']],
    noDisponible: [{ titulo: 'Crear bloques', texto: 'Se podrá convertir una sección en bloque global, y una página podrá separar un bloque para tener una copia propia.' }],
    publicar: { llega: ['El bloque, igual en todas las páginas que lo usan.'], noLlega: ['Un bloque que no está en ninguna página.'] },
    relacionado: ['menu-y-pie', 'editor-de-pagina'],
  },
  {
    clave: 'menu-y-pie', titulo: 'Menú y pie', grupo: 'Contenido',
    palabras: 'menu principal cabecera pie de pagina redes correo enlaces',
    para: 'El menú principal de la cabecera y el pie que sale en todas las páginas. Son dos bloques globales del sistema y se editan como una sección, con su vista previa.',
    pasos: [
      'Pulsa **Editar el menú** o **Editar el pie**.',
      'En el menú, añade, quita u ordena los elementos. Cada uno lleva a una página de la web o a otra web.',
      'En el pie, cambia el logo, la frase, el correo, las redes y los enlaces.',
      'Se guarda solo.',
    ],
    opciones: [{ items: [
      ['Elemento del menú', 'A dónde lleva y su texto por idioma. Si se deja vacío, el título de la página.'],
      ['Orden', 'Arrastrando por el asa o con Subir y Bajar.'],
      ['Pie', 'Logo, frase, correo, redes sociales y enlaces.'],
      ['Enlaces legales', 'Se añaden solos al pie: no hace falta ponerlos.'],
      ['Solo lectura', 'El menú y el pie los edita una sola persona cada vez. Si otra los está editando, sale la banda ámbar y **Editar yo**. Ver [[dos-personas-a-la-vez]].'],
    ] }],
    atajos: [['{Ctrl+Z}', 'Deshacer.']],
    notas: [{ titulo: 'Ajustes finos', texto: 'El menú no tiene ajustes finos. El pie sí, el aire de la sección.' }],
    publicar: { llega: ['El menú y el pie, en todas las páginas.'], noLlega: ['Los elementos que lleven a una página oculta.'] },
    relacionado: ['bloques-globales', 'paginas'],
  },
  {
    clave: 'vista-previa', titulo: 'Vista previa a pantalla completa', grupo: 'Contenido',
    palabras: 'ver web borrador navegar pestana',
    para: 'La web entera como quedará al publicar, con lo que hay en el borrador, en otra pestaña. Se puede navegar por todas las páginas como si fuera la web.',
    pasos: [
      'En el editor, pulsa **Vista previa ↗**.',
      'Navega por la web con su menú y sus enlaces.',
      'Para cambiar de idioma, usa ES · EN · CA de la banda de arriba.',
      'Para volver, pulsa **Volver al panel** o usa la pestaña del editor.',
    ],
    opciones: [{ items: [
      ['Banda de arriba', '«Vista previa del borrador · no es la web pública»: recuerda que esto no lo ve nadie más.'],
      ['Esta página está oculta', 'Se ve aquí, pero no saldrá en la web.'],
      ['Idioma apagado', 'Puedes revisar la traducción; lo que falte se ve en español.'],
      ['Actualizar', 'Vuelve a leer lo último guardado.'],
    ] }],
    notas: [{ titulo: 'Lo guardado', texto: 'Enseña lo último guardado. Si acabas de escribir, espera a ver «Guardado» en el editor y pulsa **Actualizar**.' }],
    publicar: { llega: ['Lo que ves aquí es lo que llegará.'], noLlega: ['La banda de arriba.'] },
    relacionado: ['editor-de-pagina', 'borrador-y-publicar'],
  },
  {
    clave: 'trabajos', titulo: 'Trabajos', grupo: 'Contenido',
    palabras: 'portafolio casos de estudio proyectos ficha cliente ano',
    para: 'Los casos de estudio del portafolio, en el orden en que salen en la web. Cada trabajo es una página con su ficha (cliente, año, servicios y portada) y sus secciones.',
    pasos: [
      'Pulsa **Nuevo trabajo**, escribe el nombre y pulsa **Crear y editar**.',
      'Rellena su **Ficha** (en Ajustes de la página) y monta el caso con secciones en el editor.',
      'Ordena los trabajos con ↑ ↓.',
    ],
    opciones: [{ items: [
      ['Nombre', 'Abre el trabajo en el editor.'],
      ['Visible · Oculto', 'Si sale en la web.'],
      ['↑ ↓', 'El orden en la web.'],
      ['Ficha', 'Cliente, año, servicios, resumen, portada y destacado.'],
    ] }],
    noDisponible: [{ titulo: 'Rejilla con miniaturas', texto: 'Los trabajos se verán con su portada, se podrán filtrar por servicio y ordenar arrastrando.' }],
    publicar: { llega: ['Los trabajos visibles, en este orden.'], noLlega: ['Los ocultos.'] },
    relacionado: ['ajustes-de-la-pagina', 'editor-de-pagina'],
  },
  {
    clave: 'blog', titulo: 'Blog', grupo: 'Contenido',
    palabras: 'articulos entradas posts noticias',
    para: 'Los artículos del blog, separados en borradores y publicados. Cada uno sale en los idiomas que se marquen en él.',
    pasos: ['Mira la lista: título, dirección, idiomas y fecha de cada artículo.'],
    opciones: [{ items: [
      ['Borradores', 'Artículos que todavía no salen en la web.'],
      ['Publicados', 'Los que ya salen, con su fecha.'],
      ['ES · EN · CA', 'Los idiomas en que sale el artículo.'],
    ] }],
    noDisponible: [{ titulo: 'Escribir artículos', texto: 'El editor de artículos: título, dirección, descripción, portada, el texto con el editor de botones, sus idiomas y los servicios relacionados.' }],
    publicar: { llega: ['Los artículos publicados, en sus idiomas.'], noLlega: ['Los borradores.'] },
    relacionado: ['editor-de-texto'],
  },
]

// ── Diseño ──────────────────────────────────────────────────────────
const DISENO = [
  {
    clave: 'marca', titulo: 'Marca', grupo: 'Diseño',
    palabras: 'colores paleta lima naranja logo favicon contraste tipografia tokens',
    para: 'Los colores, los logos y el icono de la pestaña de la web. Si cambias un color aquí, cambia en toda la web; los fondos de las secciones se eligen entre estos colores.',
    pasos: [
      'Escribe el color nuevo (#RRGGBB) o elígelo con el cuadrado de color.',
      'Pulsa **Guardar** en ese color.',
      'Para los logos, pulsa **Cambiar imagen** en cada uno y luego **Guardar**.',
    ],
    opciones: [
      { titulo: 'Colores', items: [
        ['Muestra y código', 'El color actual.'],
        ['Restaurar original', 'Vuelve al color de vuestro sistema de diseño.'],
        ['Original', 'El color de partida y su nombre en el sistema de diseño.'],
      ] },
      { titulo: 'Logos y favicon', items: [
        ['Logo claro', 'Para fondos oscuros: la portada y la cabecera oscura.'],
        ['Logo oscuro', 'Para fondos claros.'],
        ['Logo del pie', 'El del pie de todas las páginas.'],
        ['Favicon', 'El icono de la pestaña del navegador.'],
      ] },
    ],
    notas: [
      { titulo: 'El color del texto', texto: 'No se elige: la web pone en cada fondo el color de texto, de enlace y de botón que mejor se lee.' },
      { titulo: 'La tipografía', texto: 'TikTok Sans es fija, como en la maqueta.' },
    ],
    noDisponible: [{ titulo: 'Tabla de contraste y aviso', texto: 'Los seis fondos con su texto, sus enlaces y su botón, con la cifra de contraste y un aviso si alguna combinación no se lee bien. También se podrán traer y llevar los colores de vuestro sistema de diseño.' }],
    publicar: { llega: ['Los colores en toda la web.', 'Los logos y el favicon.'], noLlega: ['Los colores que no se guarden.'] },
    relacionado: ['medios', 'editor-de-pagina'],
  },
]

// ── Legal e idiomas ─────────────────────────────────────────────────
const LEGAL = [
  {
    clave: 'legal', titulo: 'Legal', grupo: 'Legal e idiomas',
    palabras: 'aviso legal privacidad accesibilidad titulares nif domicilio rgpd formulario consentimiento marcadores conservacion',
    para: 'Los datos y textos legales de la web: las titulares, las cuatro páginas legales y los textos del formulario de contacto. Los textos legales debe revisarlos Outstand o su asesoría.',
    pasos: [
      'En **Titulares**, añade o cambia el nombre, el NIF y el domicilio de cada titular, y pulsa **Guardar**.',
      'En **Páginas legales**, elige la pestaña (Aviso legal, Privacidad, Cookies o Accesibilidad) y escribe el texto.',
      'Pon los datos que cambian con **Insertar marcador**, en lugar de escribirlos a mano.',
      'Pulsa **Guardar**.',
    ],
    opciones: [{ items: [
      ['Titulares', 'Salen en las páginas legales, en la información del formulario y en el pie.'],
      ['Privacidad y conservación', 'El correo para temas de privacidad y cuántos meses se guardan los mensajes del formulario.'],
      ['Páginas legales', 'Su título, su dirección, su texto y cómo salen en Google.'],
      ['Marcadores', 'Los titulares, el correo, la tabla de cookies y la fecha de actualización: se rellenan solos con los datos de esta pantalla y de Cookies.'],
      ['Fecha de actualización', 'Se pone sola al cambiar el texto, los titulares o la tabla de cookies.'],
      ['Textos del formulario', 'La información que sale debajo del formulario de contacto y el texto de la casilla, que empieza sin marcar.'],
      ['Quitar', 'Quita una titular (pide confirmación).'],
    ] }],
    publicar: { llega: ['Las páginas legales con los marcadores ya rellenos y su fecha.', 'Los textos del formulario.'], noLlega: ['Nada se queda fuera: todo lo de Legal es público.'] },
    relacionado: ['cookies', 'editor-de-texto', 'mensajes'],
  },
  {
    clave: 'cookies', titulo: 'Cookies', grupo: 'Legal e idiomas',
    palabras: 'cookies banner consentimiento analytics google tag manager meta pixel servicios externos',
    para: 'La tabla de cookies de la política, los servicios externos (como Google Analytics) y el aviso de cookies de la web. El aviso se enciende solo cuando hay algún servicio que necesita permiso de quien visita la web.',
    pasos: [
      'Para añadir un servicio, pulsa **+ Añadir servicio externo**, elige cuál, escribe su identificador y pulsa **Añadir servicio**.',
      'Añade sus cookies a la tabla con **+ Añadir cookie**.',
      'Revisa la política de privacidad en [[legal]].',
    ],
    opciones: [{ items: [
      ['Estado del aviso', 'Desactivado si no hay ningún servicio que lo necesite; activo si lo hay.'],
      ['Servicios externos', 'Solo se escribe su identificador (por ejemplo, G-…): nunca se pega código.'],
      ['Tabla de cookies', 'Nombre, de quién es, si es propia o de terceros, para qué sirve y cuánto dura.'],
      ['Textos del aviso', 'Lo que dice el aviso y su ventana de configuración, por idioma.'],
      ['Quitar', 'Quita un servicio (y sus cookies) o una cookie de la tabla.'],
    ] }],
    noDisponible: [{ titulo: 'El aviso en la web', texto: 'Con un servicio activo, la web enseñará el aviso con Aceptar todo, Rechazar todo y Configurar, y no cargará nada sin permiso.' }],
    publicar: { llega: ['La tabla de cookies en la política.', 'Los servicios activos, solo con permiso.'], noLlega: ['Los servicios apagados.'] },
    relacionado: ['legal', 'ajustes'],
  },
  {
    clave: 'idiomas', titulo: 'Idiomas', grupo: 'Legal e idiomas',
    palabras: 'ingles catalan encender apagar traduccion',
    para: 'Aquí se encienden y se apagan el inglés y el catalán de la web. El español es el idioma principal y no se puede apagar.',
    pasos: [
      'Pulsa **Encender** o **Apagar** en el idioma.',
      'Lee el aviso y confirma.',
      'El cambio llega a la web al publicar.',
    ],
    opciones: [{ items: [
      ['Por defecto', 'El español.'],
      ['Encendido', 'El idioma sale en la web, con su selector.'],
      ['En preparación (apagado)', 'Se puede traducir en el panel, pero no sale en la web.'],
      ['Encender', 'Lo que no esté traducido se verá en español.'],
      ['Apagar', 'Sus direcciones llevarán a la versión en español. Sus textos no se borran.'],
    ] }],
    noDisponible: [{ titulo: 'Lo que falta por traducir', texto: 'Para cada idioma, cuánto está traducido y la lista de textos que faltan, con un enlace a cada uno.' }],
    publicar: { llega: ['Los idiomas encendidos, con sus direcciones (/en, /ca).'], noLlega: ['Los idiomas apagados, aunque tengan textos.'] },
    relacionado: ['idiomas-al-escribir'],
  },
]

// ── Gestión ─────────────────────────────────────────────────────────
const GESTION = [
  {
    clave: 'newsletter', titulo: 'Newsletter', grupo: 'Gestión',
    palabras: 'boletin suscriptores suscripcion correo modulo',
    para: 'La suscripción a la newsletter, con doble confirmación por correo y baja en cada envío. Esta pantalla solo sale en el menú con el módulo Newsletter activado en [[ajustes]].',
    pasos: ['Activa el módulo en **Ajustes › Módulos**.', 'Escribe los textos del formulario y del correo de confirmación, y pulsa **Guardar**.'],
    opciones: [{ items: [['Textos', 'Lo que dice el formulario de alta y el correo de confirmación.']] }],
    noDisponible: [{ titulo: 'Suscriptores', texto: 'La lista de suscriptores con su estado, descargar los confirmados, dar de baja y borrar.' }],
    publicar: { llega: ['Con el módulo activado, la sección de suscripción en las páginas que la tengan.'], noLlega: ['Nada mientras el módulo esté desactivado.'] },
    relacionado: ['ajustes'],
  },
  {
    clave: 'mensajes', titulo: 'Mensajes', grupo: 'Gestión',
    palabras: 'formulario contacto correos consultas leer borrar conservacion',
    para: 'Los mensajes que llegan por el formulario de contacto de la web. Se pueden marcar como leídos y borrar, y el panel avisa de los que llevan guardados más tiempo del que dice Legal.',
    pasos: ['Filtra con **Todos**, **No leídos** o **Leídos**.', 'Responde desde tu correo pulsando la dirección de la persona.', 'Marca el mensaje como leído o bórralo.'],
    opciones: [{ items: [
      ['Nuevo', 'Mensaje sin leer.'],
      ['Correo y teléfono', 'Al pulsarlos, se abre el correo o la llamada.'],
      ['Marcar como leído · no leído', 'Para llevar la cuenta.'],
      ['Borrar', 'Lo borra para siempre: también sirve cuando alguien pide que se borren sus datos.'],
      ['Aviso de plazo', 'Hay mensajes más antiguos que el plazo de conservación de Legal: conviene borrarlos.'],
    ] }],
    noDisponible: [{ titulo: 'El formulario de la web', texto: 'Los mensajes llegarán aquí cuando el formulario de contacto de la web esté funcionando.' }],
    publicar: { llega: ['Nada: los mensajes nunca salen en la web.'], noLlega: ['Ningún mensaje ni dato de quien escribe.'] },
    relacionado: ['legal', 'inicio'],
  },
  {
    clave: 'ajustes', titulo: 'Ajustes', grupo: 'Gestión',
    palabras: 'general dominio telefono redes seo modulos textos interfaz 404 botones historial versiones version volver publicaciones redirecciones redireccion direcciones antiguas web antigua',
    para: 'Los ajustes generales de la web (nombre, dominio, teléfono, redes, cómo sale en Google, módulos y textos fijos), el historial de publicaciones y las redirecciones. Nada de esto es secreto: todo puede acabar en la web.',
    pasos: ['Pulsa **Abrir** en la parte que quieras.', 'Cambia lo que necesites.', 'Pulsa **Guardar**. En el Historial y en las Redirecciones no hace falta: cada cosa se hace al momento.'],
    opciones: [{ items: [
      ['General', 'Nombre de la web, dominio, teléfono visible y redes sociales.'],
      ['Correo visible', 'El correo que sale en la web.'],
      ['SEO global', 'La plantilla del título de todas las páginas: %s se cambia por el título de cada una (por ejemplo, «%s · Outstand»). Y la imagen para compartir por defecto.'],
      ['Módulos', 'Blog, Trabajos y Newsletter. Al apagar uno, su pantalla desaparece del menú.'],
      ['Textos de la interfaz', 'Botones, errores del formulario, página de «no encontrada», aviso de cookies… en el idioma de «Editando en».'],
      ['Historial de publicaciones', 'Las 30 últimas versiones publicadas, con **Ver** y **Volver a esta versión**. Ver [[ajustes#historial|más abajo]].'],
      ['Redirecciones', 'Las direcciones antiguas que llevan a otra página. Ver [[ajustes#redirecciones|más abajo]].'],
    ] }],
    partes: [
      {
        id: 'historial', titulo: 'Historial de publicaciones',
        para: 'Cada vez que se publica, la web queda guardada como una versión nueva. La lista enseña las 30 últimas, la más nueva arriba: su número, la fecha, quién publicó y la nota. La que está ahora en la web lleva **En la web**, y la que se publicó al volver atrás lleva **Vuelta a la 9** (la versión de la que viene).',
        pasos: [
          'Pulsa **Ver** para ver cómo era la web en esa versión. Se abre en otra pestaña y se puede navegar por todas sus páginas; no cambia nada.',
          'Si quieres que la web vuelva a estar así, pulsa **Volver a esta versión**.',
          'La ventana dice quién la publicó y cuándo, y qué va a pasar. Pulsa **Volver a la versión 12** (o **Cancelar**, o {Esc}).',
          'En la barra sale «Publicando la versión 12…» y, en 1 a 3 minutos, la web la enseña.',
        ],
        opciones: [{ items: [
          ['Ver', 'Abre esa versión en otra pestaña, con una banda arriba que dice qué versión es. **Volver al panel** te trae a este historial.'],
          ['Volver a esta versión', 'Vuelve a poner esa versión en la web. Se puede deshacer: se guarda como una versión nueva y el historial no se borra, así que puedes volver a la de antes igual.'],
          ['Volver en 1:23', 'Como Publicar, se puede hacer una vez cada 2 minutos: el botón dice cuánto falta.'],
          ['El borrador', 'No cambia: lo que estés preparando sigue en el panel, pero no está en la web. La barra dice «Lo publicado no coincide con el borrador» hasta que publiques.'],
          ['Las direcciones', 'Si una página tenía otra dirección en la versión que se quita, esa dirección lleva sola a la de la versión que vuelve: ningún enlace se rompe.'],
        ] }],
      },
      {
        id: 'redirecciones', titulo: 'Redirecciones',
        para: 'Una redirección hace que, al entrar en una dirección antigua, la web lleve sola a otra página, y Google lo entiende. Hay dos tipos: las **automáticas**, que se crean al publicar un cambio de dirección o al borrar u ocultar una página, y las **de a mano**, para las direcciones de la web antigua.',
        pasos: [
          'Abre **Redirecciones**. Arriba está la lista: desde qué dirección, a dónde lleva, su tipo y desde cuándo está.',
          'Para añadir una de la web antigua, escribe la **Dirección antigua** (por ejemplo /servicios-antiguos; también puedes pegar la dirección entera) y en **Lleva a** elige una página de la web.',
          'Pulsa **Añadir**. Si algo no vale, lo dice debajo del campo.',
          'Publica para que llegue a la web.',
        ],
        opciones: [{ items: [
          ['Automática', 'La crea la web al publicar. No se puede cambiar ni quitar: se quita sola si su dirección vuelve a ser una página.'],
          ['A mano', 'Las que añades tú. **Quitar** la quita al momento; el aviso de debajo tiene **Deshacer** por si te equivocas.'],
          ['Desde cuándo', 'La fecha y la versión que la llevó a la web. «Sin publicar» si todavía no ha llegado.'],
          ['Lo que no vale', 'Una dirección que ya es una página (aunque esté oculta), las del panel, Inicio, una que lleva a sí misma o una que ya tiene redirección. Y solo se puede llevar a una página que esté en la web.'],
          ['Sin cadenas', 'Si otra redirección llegaba a la dirección que añades, pasa a llevar directa a su destino final. Al publicar, la web también acorta las automáticas: si /a lleva a /b y /b a /c, /a lleva directa a /c.'],
        ] }],
      },
    ],
    publicar: { llega: ['Todo lo de Ajustes.', 'Las redirecciones de a mano que hayas añadido o quitado.'], noLlega: ['Los módulos apagados.', 'El historial: es solo del panel.'] },
    relacionado: ['borrador-y-publicar', 'paginas', 'newsletter', 'cookies'],
  },
  {
    clave: 'seguridad', titulo: 'Seguridad', grupo: 'Gestión',
    palabras: 'entrar acceso codigo correo sesion administradoras actividad registro',
    para: 'Quién puede entrar al panel, cuándo entró por última vez y quién ha cambiado qué. Para entrar no hay contraseñas: llega un código de un solo uso al correo.',
    pasos: ['Mira la lista de **Administradoras** y su último acceso.', 'Revisa el **Registro de actividad**.', 'Para salir del panel, pulsa **Cerrar sesión**.'],
    opciones: [{ items: [
      ['Administradoras', 'Las personas que pueden entrar. Para dar de alta o de baja a alguien, hay que pedírselo a Adrián: el panel no puede hacerlo, a propósito.'],
      ['Sesión', '**Cerrar sesión** sale del panel en este ordenador.'],
      ['Registro de actividad', 'Quién ha creado, cambiado o borrado cada cosa y cuándo. **Más antiguas** y **Más recientes** pasan de página.'],
    ] }],
    publicar: { llega: ['Nada.'], noLlega: ['Ningún dato de esta pantalla.'] },
    relacionado: ['dos-personas-a-la-vez'],
  },
]

export const GRUPOS_MANUAL = ['Primeros pasos', 'Contenido', 'Diseño', 'Legal e idiomas', 'Gestión', 'Referencia']

/** Los apartados escritos a mano (Referencia se añade en referencia.js). */
export const APARTADOS_ESCRITOS = [...PRIMEROS_PASOS, ...CONTENIDO, ...DISENO, ...LEGAL, ...GESTION]

/** Glosario corto (aparte, porque lo usa también la prueba de tecnicismos). */
export const GLOSARIO = [
  ['Aire', 'El espacio vacío por encima o por debajo de un elemento. Se da con los [[ajustes-finos]].'],
  ['Ajuste fino', 'Un cambio al píxel del aire, el ancho, el alto o la posición de un elemento.'],
  ['Bloque global', 'Una sección que se edita una vez y se repite en varias páginas. Ver [[bloques-globales]].'],
  ['Borrador', 'Lo que hay en el panel. No se ve en la web hasta que se publica. Ver [[borrador-y-publicar]].'],
  ['Dirección', 'Dónde está una página en la web, por ejemplo /stands.'],
  ['En preparación', 'Un idioma apagado: se puede traducir, pero no sale en la web.'],
  ['Heredar', 'En el móvil, usar lo del escritorio (la mitad del aire y del alto) mientras no se toque.'],
  ['Publicar', 'Pasar el borrador a la web.'],
  ['Punto focal', 'Lo más importante de una foto: el recorte siempre lo deja dentro.'],
  ['Sección', 'Cada parte de una página: un título, una galería, un texto…'],
  ['Texto alternativo', 'La descripción de una foto para quien no la ve.'],
  ['Tope', 'El límite de un ajuste fino. Sale en ámbar.'],
]

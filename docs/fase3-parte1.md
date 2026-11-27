# Fase 3 · Parte 1 — Guardado automático, deshacer y ordenar arrastrando

Fecha: 27/11/2026. Solo en local. Especificación: `claude/outstand-especificacion-panel.md` (v2), §3.0, §3.3, §3.4, §3.6 y §13.3 (regla 7). Parte anterior: `docs/fase2-parte2.md`.

La fase 3 va en 5 partes (aprobado por Adrián el 27/11): 1) guardado automático, deshacer y ordenar arrastrando; 2) biblioteca de medios y subida a R2; 3) cambiar imagen y encuadre; 4) editor de texto con botones y prueba final; 5) ajustes finos sobre la vista previa (aire, tamaño de las imágenes, ancho de las cajas y mover pixel a pixel, por separado en escritorio y móvil). Antes de las pantallas grandes (parte 2), una maqueta del editor para aprobarla.

## Qué hay

### Guardado automático (§3.0)
En el **editor de página** (secciones y ajustes de la página), en **Bloques globales** y en **Menú y pie**:
- Ya no hay botón Guardar: cada cambio se guarda solo **1,5 s después de dejar de escribir**. Muchos cambios seguidos son **un solo guardado**.
- En la cabecera, el aviso **«Guardando…» → «Guardado»** (con un punto que late mientras guarda). Antes de tocar nada: «Sin cambios».
- **Ocultar o mostrar** una sección se guarda **al momento**.
- La **vista previa en vivo** enseña cada cambio al momento, como antes; ahora también lo oculto y el orden, sin esperar al guardado.
- **Solo se envía lo que cambia**: al ocultar, `{ hidden }`; al escribir, `{ content }`; en los ajustes, solo los campos tocados.
- **Nunca dos guardados a la vez de lo mismo**: si se escribe mientras se guarda, se espera a la respuesta y se guarda otra vez con la versión nueva (`updated_at`). Lo que devuelve la API no sustituye a lo que hay en pantalla, así que no se pierde nada de lo que se sigue escribiendo.
- **Al elegir otra sección, pasar a Ajustes o salir de la pantalla**, lo pendiente se guarda al momento. Si se cierra la pestaña con algo pendiente, el navegador pregunta antes.

### Cuando algo no se guarda
| Qué pasa | Qué se ve | Qué hace el panel |
|---|---|---|
| **Otra persona ha cambiado lo mismo** (409) | En el formulario: «Mireia ha cambiado esta sección. Lo que has cambiado después no se ha guardado: al recargar verás su versión.» + **Recargar**. En la cabecera: «Sin guardar: otra persona ha cambiado esto». | Se para: no vuelve a intentarlo aunque se siga escribiendo (lo escrito se queda en pantalla). **Recargar** trae lo de la otra persona y se sigue desde ahí. Igual en los ajustes («esta página») y en los bloques («este bloque»). |
| **Un campo no vale** (400, p. ej. demasiado largo) | El error junto al campo y «No se ha guardado: revisa lo marcado». | Espera al siguiente cambio para volver a intentarlo. |
| **Sin conexión o error del servidor** | «No se ha guardado» + **Reintentar**. | También lo vuelve a intentar con el siguiente cambio. |
| **Salir de la pantalla con algo sin guardar** por uno de estos motivos | «Hay cambios que no se han podido guardar. Si sales ahora, se perderán. ¿Salir igualmente?» | Dentro de la misma pantalla (otra sección, Ajustes) no pregunta: lo sin guardar se queda esperando. |

### Deshacer y rehacer (§3.0)
- **Ctrl+Z** deshace y **Ctrl+Mayús+Z** o **Ctrl+Y** rehacen (en Mac, con ⌘). También con los dos botones ↶ ↷ de la cabecera, que dicen qué van a deshacer («Deshacer: Cambio en «6. Tarjetas»»). Al hacerlo, un aviso breve: «Deshecho: …».
- **Qué se puede deshacer**: los cambios en el formulario de cada sección, de los ajustes de la página y de los bloques (también su nombre); **ocultar y mostrar**; y **el orden de las secciones**. Lo deshecho se guarda solo, como cualquier otro cambio.
- **Un paso = lo que se escribe sin pausa**: cada vez que se deja de escribir 1,5 s empieza un paso nuevo. Cosas distintas (otra sección, otro bloque) son siempre pasos distintos.
- Deshacer un cambio de **otra sección** vuelve a elegirla, para que se vea qué ha cambiado. Igual con los ajustes de la página.
- Hacer un cambio nuevo después de deshacer **borra lo que se podía rehacer** (como en cualquier programa).
- **Durante la sesión**: al recargar la página o cambiar de pantalla, el historial empieza de cero.
- **No se deshacen**: añadir, duplicar, copiar y borrar secciones (borrar ya pide confirmación). Al borrar una sección o pulsar Recargar tras un conflicto, sus pasos se quitan del historial. Si el orden ya no se puede deshacer porque alguien ha añadido o borrado secciones, se avisa («No se ha podido deshacer: Las secciones de la página han cambiado…») y se recarga.
- **Dentro de un campo de texto**, Ctrl+Z deshace el paso del panel (no letra a letra). Si el historial está vacío, el navegador hace lo de siempre.
- Con una ventana abierta (borrar, biblioteca de secciones…), los atajos no hacen nada.

### Ordenar arrastrando (§3.3 y §3.4)
- **Secciones del editor** y **árbol de Páginas**: cada elemento tiene un **asa ⠿** a la izquierda. Se arrastra con ratón, lápiz o dedo; el elemento sigue al puntero, con sombra, y **una línea naranja** marca dónde caerá. **Escape** cancela.
- En el árbol, cada grupo se ordena por separado (los servicios entre ellos, las subpáginas de un servicio entre ellas…); las demás páginas no se mueven.
- **Con el teclado**, los botones ↑ ↓ siguen estando (el asa no recibe el foco, para no duplicar). En el editor, ordenar con ↑ ↓ también se deshace.
- Ordenar se guarda al momento.

### Base de datos: migración `0002_orden_sin_version.sql`
- **Ordenar ya no cambia la versión** (`updated_at`) de las secciones ni de las páginas, ni quién las cambió por última vez (`updated_by`). Antes, ordenar renovaba la versión de todas las secciones de la página, y el siguiente guardado automático de cualquiera de ellas habría dado un conflicto (409) aunque nadie hubiera tocado su contenido. Lo mismo pasaba al añadir una sección en medio cuando había que renumerar.
- Ahora la versión solo se renueva cuando cambia algo que se edita en un formulario (contenido, diseño, oculta, ajustes…). El orden sigue marcando «Cambios sin publicar» y queda en el registro de actividad.
- Cambia en la API: `PUT /paginas/:id/secciones/orden`, `PUT /paginas/orden` y la renumeración al añadir o duplicar ya no escriben `updated_by`.

## Archivos
| Archivo | Qué cambia |
|---|---|
| `migrations/0002_orden_sin_version.sql` | **Nuevo.** Los disparadores de `updated_at` de `pages` y `page_sections` solo saltan con las columnas que se editan. |
| `src/admin/guardado.js` | **Nuevo.** El guardador: espera de 1,5 s, versiones, 409, 400, errores, `ya()` para guardar al momento y el estado de varios a la vez. JavaScript puro. |
| `src/admin/historial.js` | **Nuevo.** Deshacer y rehacer: pasos por pausa, acciones (ordenar), límite de 200 pasos. JavaScript puro. |
| `src/admin/arrastre.js` | **Nuevo.** Dónde cae lo que se arrastra y cómo queda el orden (también por grupos del árbol). |
| `src/admin/componentes/Edicion.jsx` | **Nuevo.** `useEdicion()` (guardadores + historial de una pantalla, atajos de teclado y qué hacer al salir) y `<BarraEdicion>` (aviso del guardado y botones ↶ ↷). |
| `src/admin/componentes/Arrastre.jsx` | **Nuevo.** `useArrastre()` y el asa `<Asa>`. |
| `src/admin/componentes/EditorSeccion.jsx` | Ya no guarda: recibe el valor y avisa de cada cambio. Enseña el conflicto y los errores de su sección. Sin botones Guardar ni Descartar (Deshacer los sustituye). |
| `src/admin/pantallas/EditorPagina.jsx` | Guardado automático y deshacer de secciones y ajustes; ocultar al momento; arrastrar; la vista previa con todo lo que hay en pantalla. |
| `src/admin/pantallas/Bloques.jsx` | Guardado automático y deshacer del bloque y de su nombre. |
| `src/admin/pantallas/Paginas.jsx` | Arrastrar dentro de cada grupo del árbol. |
| `src/admin/App.jsx` | Al navegar, la pantalla sabe a dónde se va (dentro de la misma pantalla no pregunta). |
| `src/admin/api.js`, `src/admin/componentes/comun.jsx` | El aviso de conflicto dice qué ha cambiado: «Mireia ha cambiado esta sección». |
| `src/admin/componentes/FormularioGuardable.jsx` | Solo el comentario (los ajustes de página ya no lo usan; las demás pantallas siguen con Guardar hasta su fase). |
| `src/server/admin/secciones.js`, `src/server/admin/paginas.js` | Ordenar y renumerar ya no escriben `updated_by`. |
| `src/admin/admin.css` | Aviso del guardado, botones ↶ ↷, asa, elemento que se arrastra y línea de destino. |
| `tests/web/vista-en-vivo.test.jsx` | La prueba de «cambia sin guardar» ahora usa Deshacer en lugar de Descartar. |
| `README.md` | Estado y estructura. |

No hay dependencias nuevas: no hace falta `npm install`. **Sí hay migración nueva**: `npm run db:migrar` (no borra nada; `npm run db:reset` también la aplica).

## Pruebas nuevas (`npm test`: 958 en verde + 7 pendientes)
| Archivo | Qué comprueba |
|---|---|
| `tests/web/guardado.test.js` | El guardador con un reloj simulado: espera de 1,5 s exactos; muchos cambios = un guardado con el último valor y la versión leída; «inmediato»; «guardando»; cambios durante un guardado (nunca dos a la vez, el segundo con la versión nueva); lo de la API no pisa lo escrito; volver a lo guardado no guarda; `ya()`; 409 (se para, conserva lo escrito, Recargar); 400 (espera al siguiente cambio); sin conexión (Reintentar); datos nuevos al recargar; solo lo que cambia; estado de varios. |
| `tests/web/historial.test.js` | Pasos por pausa, cosas distintas, rehacer se borra con un cambio nuevo, ocultar siempre es un paso, etiquetas, acciones que fallan, olvidar, límite. |
| `tests/web/arrastre.test.js` | Dónde cae, mover a una posición y ordenar un grupo sin mover las demás hermanas. |
| `tests/web/editor-guardado.test.jsx` | El editor y los bloques en un navegador simulado con una API de mentira que guarda y da 409 como la de verdad: **guardado a los 1,5 s de verdad** (una sola vez, solo `content`, con la versión leída); dos guardados seguidos sin conflicto consigo mismo; guardar al elegir otra sección; 400 junto al campo; **409** con «Mireia ha cambiado esta sección», sin más guardados y con Recargar; **Ctrl+Z, Ctrl+Mayús+Z, Ctrl+Y, ⌘+Z y los botones** (en el campo y en la vista previa, y se guarda lo deshecho); deshacer en otra sección la vuelve a elegir; sin historial, Ctrl+Z no se intercepta; **ocultar al momento y deshacerlo**; **arrastrar por el asa** (orden en la lista, la vista previa y la API) y deshacerlo; Escape cancela; ↑ ↓ y deshacer; ajustes de la página; bloque global con su nombre; árbol de páginas por grupos. |
| `tests/guardado-api.test.js` | Contra la API real (mismo motor que Cloudflare): el guardador con el cliente de verdad encadena guardados; ocultar solo envía `hidden`; un 409 de otra persona para el guardado y no pisa lo suyo; 400 y después bien; **ordenar no cambia `updated_at` ni `updated_by`** (secciones y páginas) y sí marca cambios sin publicar; añadir en medio (renumerando) tampoco; después de ordenar se sigue guardando con la versión leída; contenido, diseño, ocultar y ajustes sí la cambian. |

`npm run comprobar:dist` sigue en verde.

### Recorrido con Chrome sin pantalla (no se entrega)
Con `npm run db:reset` y `npm run dev:cf`, a 1680 px:
- Escribir en el título de Stands: la vista previa cambia al momento, «Guardando…» y **«Guardado» a los 1,49 s**. Al recargar la página, el título nuevo sigue ahí.
- Ctrl+Z: el título vuelve atrás, con «Deshecho: Cambio en «1. Título de página»»; Ctrl+Mayús+Z lo rehace; los dos se guardan.
- Arrastrar con el ratón la sección 1 debajo de la 3: el orden cambia en la lista y en la vista previa, se guarda y sigue así al recargar. Mientras se arrastra, la sección flota con sombra y la línea naranja marca el destino.
- Ocultar una sección: se guarda al momento; la vista previa a 390 px.
- Páginas: arrastrar Stands al final de los servicios (Retail, Escenografía, Stands); las demás páginas no se mueven.
- Panel a 390 px: nada se desborda. Sin errores en la consola.

## Decisiones de esta parte (revisables)
1. **Qué se guarda solo**: secciones, bloques globales (también el nombre), Menú y pie y ajustes de la página. Las demás pantallas (Ajustes generales, Legal, Cookies, Marca…) siguen con el botón Guardar hasta su fase (6 y 8), para no dar errores de validación a medio escribir (por ejemplo, un NIF).
2. **Sin «Descartar cambios» en cada sección**: Deshacer lo sustituye. «Descartar cambios de esta página» (volver a lo publicado) llega en la fase 4.
3. **Ctrl+Z dentro de un campo** deshace el paso del panel, no letra a letra.
4. **Ordenar no cambia la versión** (migración 0002): mover secciones no corta el guardado de nadie.
5. **El historial es de cada pantalla y de la sesión**: se pierde al recargar o al cambiar de pantalla.
6. **Añadir, duplicar, copiar y borrar no se deshacen** (borrar pide confirmación; lo demás se borra si sobra).
7. **El árbol de Páginas se ordena arrastrando dentro de su grupo**, pero no se deshace con Ctrl+Z (allí no se edita nada más).
8. **Las listas dentro de un formulario** (tarjetas, cifras, enlaces…) se siguen ordenando con ↑ ↓; arrastrarlas puede llegar con la parte 5 (ajustes finos).

## Siguiente: fase 3 · parte 2
Antes, la **maqueta del editor** (vista previa con selección y asas, panel lateral, biblioteca de medios y encuadre) para aprobarla. Después, la biblioteca de medios con la subida a R2 local (§3.10, §13.2 y §13.6).

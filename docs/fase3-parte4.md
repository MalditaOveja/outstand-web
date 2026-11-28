# Fase 3 · Parte 4 — Editor de texto con botones y prueba final de la fase 3

Fecha: 28/11/2026. Solo en local. Especificación: `claude/outstand-especificacion-panel.md` (v2), §3.0, §3.4, §3.9, §3.12, §5.1, §8.4, §13.3 (regla 5) y §15. Anexo 02, C.2 y C.3 (editor y saneador) y B.2 (ventanas). Parte anterior: `docs/fase3-parte3.md`.

Ha cabido todo: no queda nada de esta parte para otra.

## 0 · Arreglo: botones oscuros que son enlaces (texto negro sobre negro)

- **Causa**: en `src/admin/admin.css`, la regla general de los enlaces del panel (`.op-panel a…`, clase + etiqueta) pesaba más que la del botón (`.op-boton--principal`, solo clase), así que todo `<a class="op-boton op-boton--principal">` (el componente `Enlace`) salía con el texto oscuro del panel. Lo mismo pasaba con `op-boton--peligro` como enlace y, en la barra oscura, con cualquier botón blanco que fuera un enlace (`.op-barra a` le ponía el texto claro).
- **Arreglo**: esas dos reglas generales ya no tienen especificidad (`:where(…)`): cualquier clase de un enlace gana. No cambia nada más.
- **Prueba automática** (`tests/web/estilos.test.js`): carga `admin.css` en el navegador simulado y calcula el color real del texto y del fondo de **cada variante de botón** (`op-boton`, `--principal`, `--lima`, `--peligro`…; 74 casos), **como enlace y como `<button>`**, en el panel, en una tarjeta, en una ventana y en la barra oscura: exige **4,5:1** y que el enlace y el botón de la misma clase tengan el mismo color. Con la hoja de estilos de antes fallan 14 de estas pruebas (entre ellas, la de «Editar el menú»).
- **Recorrido con Chrome** (abajo): contraste real del texto de **todos los botones de todas las pantallas**.

## 1 · Editor de texto con botones

Sustituye a la caja de HTML en todos los campos `rico` y `rico_largo` del panel: secciones y bloques (Texto, Texto e imagen, Texto largo…), Legal (páginas legales y textos del formulario) y cualquier otro que use el catálogo. Lo usará también el Blog (fase 7), que se monta con el mismo formulario.

### Botones
| Campo | Botones |
|---|---|
| `rico` | **Negrita** (Ctrl+B) · **Cursiva** (Ctrl+I) · **Enlace** (Ctrl+K) |
| `rico_largo` | lo anterior + **Título (H2)** · **Subtítulo (H3)** · **Lista con viñetas** · **Lista numerada** · **Cita** · **Salto de línea** (también Mayús+Intro) · **Imagen** |
| Legal | + **Marcador** (menú) |

- Negrita, cursiva, títulos, cita, listas y enlace funcionan como **interruptores** y enseñan su estado (`aria-pressed`, fondo oscuro con texto blanco).
- Sin selección, negrita y cursiva se aplican a lo siguiente que se escriba.
- Subrayado, colores, tamaños, alineación… **no se aplican** (ni con atajos ni desde el menú del navegador).

### Enlaces (ventana con las reglas del anexo B.2)
- **A dónde lleva**: *Página de la web* (de una lista; se guarda **por id**, `href="pagina:<id>"`, con un ancla opcional: si la página cambia de dirección, el enlace la sigue), *Dirección web* (solo `https://`), *Correo* o *Teléfono*. Las mismas reglas que el saneador; los errores salen junto a su campo («Tiene que ser segura: empieza por https://…»).
- Sin texto elegido, pide el **texto del enlace** (con una página, si se deja vacío, su título).
- Con el cursor en un enlace: **«Editar el enlace»** dice a dónde lleva ahora («Retail (/retail)») y tiene **«Quitar el enlace»**.
- En la web, el enlace a una página sale con su dirección en ese idioma; si la página está **oculta o borrada**, queda el texto sin enlace. Los externos se abren en otra pestaña (`rel="noopener noreferrer"`).

### Imágenes dentro de un texto largo
- **Imagen** abre la ventana «Cambiar imagen» de la parte 3 (buscar, elegir o **subir ahí mismo**). Dentro del texto la foto se ve entera (no tiene encuadre).
- Se guarda `<img src="/media/<id>/960.webp" alt="…">` (§5.1: solo `src` y `alt`). Al dibujar la web se le ponen la dirección buena (local o `media.outstandesign.com`), **srcset, sizes** (`(max-width: 640px) 100vw, 720px`), **width y height**, y el **texto alternativo de la biblioteca** en el idioma de la página (si se corrige en Medios, se corrige también aquí; si la biblioteca no tiene, el que se guardó).
- **«Dónde se usa»** las cuenta (secciones, bloques, blog y **ahora también las páginas legales**) y no se pueden borrar mientras estén en un texto. La API rechaza (400 junto al campo) una imagen que no esté en la biblioteca.
- Una foto pegada desde otra web se quita y se avisa: «Súbela con el botón Imagen».

### Pegar desde Word, Google Docs o una web
Se limpia **al momento** con el mismo saneador: se quedan negritas, cursivas, títulos (H1 pasa a H2; H4–H6, a H3), listas, citas y enlaces permitidos; se van estilos, fuentes, colores, clases, scripts y enlaces peligrosos. Google Docs: el `<b style="font-weight:normal">` que lo envuelve todo no es negrita, y sus negritas y cursivas por estilo sí se conservan. En un campo `rico`, los títulos y listas pegados quedan como texto. Texto sin formato: las líneas en blanco hacen párrafos.

### Deshacer
- **Cada pausa al escribir es un paso** (el historial de la pantalla, 1,5 s) y **cada botón es un paso** («Deshacer: Negrita en «3. Texto»»).
- **Ctrl+Z / Ctrl+Mayús+Z / Ctrl+Y nunca usan el deshacer propio del navegador**: van al del editor, así no se pelean.
- En **Legal** (con Guardar, decisión 17) no hay historial de pantalla: la caja lleva **el suyo**, con las mismas reglas.

### Idiomas, vista previa y guardado
- ES · EN · CA como los demás textos. Al traducir, debajo sale el **español con su formato** como referencia (y «sin traducir: se verá el español»).
- La **vista previa en vivo cambia mientras se escribe**. Se guarda solo donde ya se guardaba solo; en Legal, con **Guardar**.

### Marcadores de Legal
El botón **Marcador** abre un menú (flechas, Inicio, Fin, Esc vuelve al botón) con *Titulares*, *Correo de privacidad*, *Tabla de cookies* y *Fecha de actualización*. En la caja se ven como **fichas** (píldora oscura con texto lima) que no se pueden editar por dentro: se borran enteras. Se guardan como `{{titulares}}`, `{{correo}}`, `{{tabla_cookies}}` y `{{fecha_actualizacion}}`; si se copian y pegan, siguen siendo fichas.

### Accesible
- Barra con `role="toolbar"`, nombre («Formato de «Párrafos»») y `aria-controls`; **un solo botón en el orden del Tab** y **flechas, Inicio y Fin** para moverse.
- Botones de **44 × 44 px** con nombre, atajo (`title`, `aria-keyshortcuts`) y estado (`aria-pressed`). El clic no se lleva el foco de la caja (no se pierde la selección).
- La caja es un `textbox` de varias líneas con su etiqueta, sus ayudas y sus errores (`aria-describedby`, `aria-invalid`).
- Contraste AA en todo (medido con Chrome, abajo). Todo se hace con el teclado.

### Lo que se guarda
Exactamente lo de §5.1: `rico` = `p strong em a br`; `rico_largo` = `p h2 h3 strong em ul ol li a img br blockquote`. Sale siempre del saneador (también los espacios duros, que se guardan como espacios normales) y **la API lo vuelve a sanear**: si llega algo peligroso, se guarda saneado como hasta ahora.

### Cómo está hecho (sin dependencias nuevas)
- `src/admin/editor/dom.js`: las órdenes cambian la caja directamente con `Range` (**sin `document.execCommand`**, que está obsoleto y cada navegador lo hace a su manera). Ninguna cambia el texto, solo lo envuelve: la selección se guarda como posiciones en el texto (contando el paso de un bloque a otro) y vuelve a su sitio. Se prueban sin navegador real.
- `src/admin/editor/html.js`: de la caja a lo guardado, pegar y las reglas de la ventana del enlace.
- `src/admin/componentes/EditorTexto.jsx`: la barra, la caja, la ventana del enlace, la imagen, el menú de marcadores y el deshacer.
- El navegador solo escribe (letras, Intro, Retroceso); cualquier resto suyo (`<div>`, `<span style>`) no llega a guardarse y la caja se vuelve a dibujar limpia al salir de ella.

## API y web
- **Saneador** (`src/shared/sanitize.js`): acepta `href="pagina:<id>"` o `"pagina:<id>#ancla"` (id en minúsculas, números y `_`; nada más con ese prefijo). Al dibujar, `resolverEnlace` y `resolverImagen` (solo la web, nunca al guardar) dan la dirección real y los atributos de la imagen. Funciones nuevas: `hrefRico`, `enlacePagina`, `imagenesEnHtml`, `paginasEnHtml`, `idImagenDe`.
- **Validación** (`src/shared/validate.js`): las imágenes de la biblioteca dentro de un texto tienen que existir (400 junto al campo, p. ej. `content.cuerpo.es`). Los enlaces a páginas borradas **no** dan error al guardar (para no bloquear el guardado automático): la web no los dibuja y la revisión antes de publicar (fase 4, §8.4) lo avisará.
- **Dónde se usa** (`src/server/admin/usos.js`): también las páginas legales («Legal › «Aviso legal»»).
- **Web** (`src/site/comun.jsx`, `Html`): enlaces por id resueltos (también en la vista previa, que lleva a la vista previa de esa página) e imágenes con `srcset`/`sizes`/`width`/`height` (`atributosImagenTexto` en `src/shared/images.js`).

## Archivos
| Archivo | Qué es |
|---|---|
| `src/admin/componentes/EditorTexto.jsx` | **Nuevo.** El editor con botones. |
| `src/admin/editor/dom.js` | **Nuevo.** Órdenes sobre la caja (sin execCommand). |
| `src/admin/editor/html.js` | **Nuevo.** Guardar, pegar, marcadores y reglas del enlace. |
| `src/admin/componentes/Formulario.jsx` | Los campos `rico` y `rico_largo` usan el editor; referencia en español con formato. |
| `src/admin/componentes/FormularioGuardable.jsx` | Pantallas con Guardar: la caja lleva su propio historial. |
| `src/admin/formularios.js` | El campo sabe si lleva marcadores. |
| `src/admin/pantallas/Legal.jsx` | Sin el aviso «llega en la fase 3». |
| `src/admin/pantallas/Medios.jsx` | «Dónde se usa» en Legal. |
| `src/admin/admin.css` | Arreglo del contraste de los botones-enlace; estilos del editor. |
| `src/shared/sanitize.js`, `src/shared/validate.js`, `src/shared/images.js`, `src/shared/modelos.js` | Enlaces por id, imágenes en el texto, marcadores en Legal. |
| `src/site/comun.jsx` | La web resuelve enlaces e imágenes de los textos. |
| `src/server/admin/usos.js` | «Dónde se usa» en las páginas legales. |
| `README.md`, `docs/fase3-parte4.md` | Estado y esta guía. |

**Sin dependencias nuevas y sin migraciones nuevas.**

## Pruebas (1263 en verde + 6 pendientes de fases posteriores)
| Archivo | Qué comprueba |
|---|---|
| `tests/web/estilos.test.js` (+76) | **Contraste del texto de cada botón** del panel, como enlace y como botón, en zonas claras y en la barra oscura (≥ 4,5:1), y mismo color en enlace y botón. |
| `tests/web/editor-dom.test.js` (33) | Posiciones y selección (fin de un párrafo ≠ principio del siguiente, fichas); negrita y cursiva (trozos, varios párrafos, quitar del medio, `<b>`/`<i>`, sin selección); H2, H3, cita (y deshacer una cita con párrafos); listas (unir, partir, cambiar de tipo); enlaces (con formato dentro, sin anidar, sin selección, cambiar y quitar); insertar saltos, fichas e imágenes; pegar bloques en medio de un párrafo. |
| `tests/web/editor-html.test.js` (19) | Lo guardado sale saneado y canónico; perfiles `rico` y `rico_largo`; espacios duros, marca invisible y `<br>` final; fichas ↔ `{{marcadores}}` (ida y vuelta); **pegar desde Word y Google Docs**; texto sin formato; reglas del enlace (página por id, https, correo, teléfono). |
| `tests/web/editor-texto.test.jsx` (22) | El componente: **toolbar** (nombre, flechas, Inicio, Fin, un solo botón en el Tab), botones por perfil, `textbox`; **Ctrl+B, Ctrl+I** (paso de deshacer y `aria-pressed`); escribir sin paso; un cambio de fuera repinta y lo propio no; **Ctrl+Z nunca del navegador**; formatos no admitidos; **historial propio en Legal**; **pegar** con aviso de imágenes; **ventana del enlace** (foco, Esc, página por id, https con error, correo, teléfono, editar, quitar); **menú de marcadores** (flechas, Esc, insertar); el formulario al traducir. |
| `tests/web/editor-guardado.test.jsx` (+2) | En el editor de página: escribir cambia la vista previa al momento y se guarda solo; la negrita es otro paso; **Ctrl+Z en la caja los deshace por orden** y se guarda; un enlace a otra página se guarda por id y la vista previa lleva allí. |
| `tests/web/texto-rico-web.test.jsx` (6) | La web: enlaces por id con la dirección de cada idioma, sin enlace si la página está oculta o borrada, siguen a la página si cambia de URL, en la vista previa; fotos del texto con srcset, sizes, width, height y el alt de la biblioteca; en producción, desde el dominio de imágenes. |
| `tests/api-texto-rico.test.js` (9) | El saneador (`pagina:` válidos y no válidos, canónico, `resolverEnlace`, `resolverImagen`) y la API de verdad: lo peligroso se guarda saneado; texto largo con todo; **imagen que no está en la biblioteca: 400 junto al campo**; **Legal con marcadores y una foto que cuenta en «Dónde se usa» y no se puede borrar** hasta quitarla del texto. |

`npm run comprobar:dist` sigue en verde: la web pública no lleva el panel ni el editor.

## Recorrido con Chrome sin pantalla (no se entrega)
Con `npm run db:reset` y `npm run dev:cf`, Chrome sin pantalla (Playwright de la máquina de pruebas, no se añade al proyecto).

### Contraste real de todos los botones
24 vistas: las 14 pantallas del menú, el editor de Stands (secciones y ajustes), el bloque CTA, la ficha de Medios, las ventanas Nueva página, Biblioteca de secciones, Cambiar imagen y Enlace, el menú de marcadores de Legal y el editor con botones pulsados. Se mide el color calculado del texto de **cada botón visible** (`button`, `a.op-boton`, pestañas, opciones de menú) frente a su fondo real: **572 botones, todos ≥ 4,5:1** (el mínimo, 6,77:1). «Editar el menú» y «Editar el pie»: **15,52:1** (antes, negro sobre negro). Las 16 miniaturas de foto de «Cambiar imagen» no tienen texto visible (solo el nombre para lectores de pantalla) y no se miden. Sin errores en la consola.

### El editor en un Chrome de verdad
- Stands › 3. Texto: Ctrl+B pone negrita y el botón queda pulsado; escribir cambia la vista previa al momento; «Guardado» a los 1,5 s.
- Ctrl+K → página Retail → `<a href="pagina:pag_retail">`; en la vista previa lleva a `/admin/vista-previa/es/retail`. Editar el enlace («Ahora lleva a: Retail (/retail)») → Quitar. **Ctrl+Z**: vuelve el enlace («Deshecho: Quitar enlace en «3. Texto»»); otro Ctrl+Z, sin enlace; Ctrl+Mayús+Z, otra vez.
- Nosotros › Texto largo: párrafo → H2, Intro, lista con viñetas, numerada, cita, salto de línea: el orden y los bloques salen bien y la vista previa los enseña.
- **Pegado desde Word** (con `<style>`, `MsoNormal`, `<o:p>`, `<script>`, `javascript:` y una foto de otra web): queda `<p><strong>Negrita de Word</strong> y normal</p>…` con el aviso de la imagen quitada.
- **Legal**: con el teclado, Mayús+Tab a la barra, Fin, Intro abre el menú, Intro inserta «Titulares» y el foco vuelve a la caja; el correo, con el ratón. Retroceso borra la ficha entera; Ctrl+Z (historial propio) la devuelve. Guardar → `Responsables: {{titulares}}. Escríbenos a {{correo}}`.
- **Imagen** en el texto largo: la ventana «Elegir imagen · Nosotros › 2. Texto largo › Texto»; en la vista previa, `srcset` con los anchos, `sizes`, `width` y el alt de la biblioteca; «Dónde se usa» la cuenta.
- **Panel a 390 px**: la barra se parte en dos líneas, ningún botón mide menos de 44 px y nada se desborda.

Salieron y se corrigieron tres fallos que las pruebas sin navegador no veían: tras pulsar un botón en un párrafo vacío **el cursor saltaba al párrafo anterior** (el final de un párrafo y el principio del siguiente eran la misma posición: ahora el paso de bloque cuenta); el `<div>` que crea Chrome al pulsar Intro **perdía la selección** al convertirlo en párrafo (ahora la posición se lee antes, y además Intro crea párrafos); y las opciones del menú de marcadores **no tenían nombre** para los lectores de pantalla.

### Prueba final de la fase 3 (§15), sin tocar código
Solo con el panel:
1. **La página de relleno «Pop-up stores»** de los datos iniciales se borra desde Páginas (su URL se redirige a Retail).
2. **Nueva página › Subservicio** de Retail, «Pop-up stores»: dirección propuesta `pop-up-stores`; nace con Título, Galería, Texto, CTA, Píldoras, Columnas, Presupuesto y Lista de enlaces.
3. **Título** «Pop-up stores» y subtítulo: en la vista previa, «POP-UP STORES».
4. **Galería con fotos propias subidas en ese momento** (tres JPEG de 2400 × 1600 **con datos de cámara**), desde «Cambiar imagen › Subir nueva». La primera, **encuadrada**: punto focal arrastrado al círculo naranja (79 %, 25 %) y zoom al **140 %** con el teclado.
5. **Texto con el editor nuevo**: Ctrl+A y escrito de nuevo; **negrita** en «experiencia de marca» y **enlace** «diseño retail» → Retail. Guardado: `…una <strong>experiencia de marca</strong>… <a href="pagina:pag_retail">diseño retail</a>.`
6. **Reordenar arrastrando**: «Texto» por encima de «Galería» (Título → Texto → Galería → CTA).
7. **Ocultar** «Píldoras» (oculta en la base de datos) y **Ctrl+Z**: «Deshecho: Ocultar «5. Píldoras con imagen»», visible otra vez.
8. **Visible** en los ajustes de la página.
9. **La web** (vista previa a pantalla completa, los mismos componentes que la web pública):
   - a **1440 px**: el orden nuevo, la negrita, el enlace a `/retail`; la primera foto en una caja de **444 × 400** con `object-position: 79% 25%`, `scale(1.4)`, `sizes` agrandado y `960.webp`; el círculo dentro del recorte;
   - a **390 px**: caja de **366 × 275** (4:3), el mismo encuadre, nada se desborda;
   - Retail ya la lista entre sus subservicios.
10. **Medios**: las tres fotos en **WebP** de 480/960/1440/2048 px, **sin EXIF**, y «Dónde se usa: Pop-up stores › Galería».

Todo guardado en la base de datos y sin errores en la consola. Nota: en la vista previa en vivo, la sección **elegida** se ve aunque esté oculta (para poder editarla; ya era así); las demás ocultas no salen.

## Decisiones de esta parte (revisables)
1. **Enlaces a páginas por id dentro del texto: `href="pagina:<id>"`** (regla nueva y estrecha del saneador). La web lo convierte en la dirección de cada idioma; si la página está oculta o borrada, queda el texto sin enlace.
2. **Un enlace a una página borrada no impide guardar** (no bloquea el guardado automático); lo avisará la revisión antes de publicar (fase 4).
3. **Dirección web: solo `https://`**. Para las páginas de la propia web, «Página de la web» (por id), no una ruta escrita a mano.
4. **Las fotos dentro de un texto no tienen encuadre ni casilla «decorativa»**: se ven enteras y su texto alternativo es el de la biblioteca en el idioma de la página.
5. **Sin `document.execCommand`** (obsoleto): las órdenes son propias. Escribir, Intro y Retroceso los sigue haciendo el navegador.
6. **Los espacios duros se guardan como espacios normales** y nunca dos seguidos.
7. **En Legal, la caja tiene su propio deshacer** (la pantalla sigue con Guardar, decisión 17).
8. **«Pegar» es un paso de deshacer**; se avisa de las imágenes quitadas.

## Siguiente: fase 3 · parte 5
Ajustes finos sobre la vista previa (decisión 19).

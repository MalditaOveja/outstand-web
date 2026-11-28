# Fase 3 · Parte 3 — «Cambiar imagen» y encuadre

Fecha: 28/11/2026. Solo en local. Especificación: `claude/outstand-especificacion-panel.md` (v2), §3.0, §3.4, §3.10 (encuadre por uso), §4.2 (oscurecimiento de las píldoras), §5.1 (campo `imagen`), §5.3, §8.4 y §13.3. Maqueta del editor aprobada: tablero 4, «Cambiar imagen y encuadre», y en el tablero 1, «Imagen · clic para elegir». Parte anterior: `docs/fase3-parte2.md`.

Ha cabido todo en esta parte, incluidas las demás imágenes del panel (logos y favicon en Marca, portada y ficha de la página, imagen para compartir del SEO): no queda nada pendiente para otra.

## Qué hay

### Dónde se abre
- **Formulario de cualquier sección** (y de los bloques globales): cada campo de imagen enseña una miniatura **con su encuadre**, el nombre, el texto alternativo (o «Decorativa», o el aviso «Sin texto alternativo…») y el encuadre en cifras («72 % · 35 % · zoom 140 %»), con los botones **Cambiar imagen y encuadre** (o **Elegir imagen** si está vacío) y **Quitar** (solo si el campo no es obligatorio).
- **Clic en una foto de la vista previa**: en la sección elegida, cada foto lleva encima el letrero **«Imagen · clic para cambiar»** (como en el tablero 1). Un clic abre la ventana con ese campo («Stands › 2. Galería › Imagen 2 de 3»). Las fotos de otras secciones no: primero se elige la sección, como hasta ahora. Con el teclado se llega por el formulario.
- **Ajustes de la página**: imagen para compartir (SEO) y ficha (imagen para listas y tarjetas de servicios y subservicios; portada de los trabajos).
- **Ajustes › SEO global**: imagen para compartir por defecto.
- **Marca › Logos y favicon**: logo claro, logo oscuro, logo del pie y favicon. Se guardan con **Guardar**, como el resto de Marca (decisión 17).

### La ventana (tablero 4)
Título «Cambiar imagen» (o «Elegir imagen») y debajo dónde está: «Stands › 2. Galería › Imagen 1 de 3».

**1 · Elige una foto**
- Buscador «Buscar en Medios»: por nombre y por el texto alternativo de cualquier idioma, sin tildes ni mayúsculas (como Medios). Recibe el foco al abrir.
- Rejilla con las fotos de la biblioteca (la elegida, recuadrada) y el botón **+ Subir nueva**.
- **Subir ahí mismo**, con el botón o **soltando la foto sobre la ventana** («Suelta la foto para subirla»). Es la misma cola de la parte 2: se prepara en el navegador (4 anchos en WebP, sin EXIF ni GPS, color dominante) y se sube de una en una, con su progreso. Al terminar, entra en la biblioteca y **se elige para este campo** (si se sueltan varias, la primera que queda lista; las demás se quedan en Medios). Un error en una no para las demás.

**2 · Encuadre**
- La **foto entera** con el **punto focal**: un círculo de 44 px que se arrastra (o se pulsa en cualquier sitio de la foto). Con el teclado: **flechas** (1 %; con Mayús, 10 %), **Inicio** (al centro), **+** y **−** (zoom).
- **Zoom** del 100 al 200 % de 5 en 5, con su cifra («140 %»).
- **Así se verá en escritorio** y **En móvil**, con la proporción real de esa sección a 1440 y a 390 px (tabla de abajo) y el mismo dibujo que la web.
- **↺ Volver al centro y 100 %** (desactivado si ya lo está).
- Los **logos** (portada con logo, logos de clientes, logo del pie, Marca) se ven enteros: la ventana enseña la imagen completa y no tiene encuadre.

**Debajo**
- Casilla **Imagen decorativa**: «Solo adorna: los lectores de pantalla se la saltan y no necesita texto alternativo». En las **píldoras** está marcada y desactivada (allí la foto siempre es decorativa: el texto va encima).
- **Texto alternativo (de Medios)**: «Stand de Natura Sens» · **Editar en Medios** (se abre en otra pestaña con la ficha de esa imagen ya abierta; al volver, la ventana lo lee otra vez). Si no tiene y no es decorativa, aviso ámbar (es el aviso del §8.4 de la revisión). En los logos de clientes dice que el nombre de la marca es el texto alternativo.
- **Quitar la imagen** (si no es obligatoria), **Cancelar** y **Usar esta imagen**.

### Guardado y deshacer
- **Cada cambio se aplica al momento**: la vista previa de detrás lo enseña y se guarda solo, como el resto del editor (1,5 s después).
- **Cada cambio es un paso de deshacer**: elegir otra foto, **soltar** el punto focal, **soltar** el zoom, marcar o desmarcar «decorativa», «Volver al centro». Mientras se arrastra solo cambia la ventana. Con el teclado, las pulsaciones seguidas de las flechas son **un solo paso** (se cierra al parar 0,7 s o al salir del control). Las etiquetas dicen qué se deshace: «Deshacer: Cambiar el zoom en «2. Galería»».
- **Cancelar** devuelve el campo a como estaba al abrir la ventana (y eso también se puede deshacer). **Usar esta imagen**, **Esc** y **✕** cierran y se quedan con lo que hay.
- Ctrl+Z no actúa con la ventana abierta (como con las demás ventanas): se deshace al cerrarla.

### Proporción real de cada uso (a 1440 y a 390 px, de `site.css`)
| Uso | Escritorio | Móvil |
|---|---|---|
| Galería, proporción libre | 444 × 400 (3 columnas; cambia con 2 y 4) | 4:3 |
| Galería, 4:3 · 1:1 · 3:4 | esa proporción | esa proporción |
| Imagen a todo el ancho | 1440 × 346 / 432 / 518 (baja, media, alta) | 390 × 200 / 240 / 260 |
| Imagen a todo el ancho, «la de la foto» | sin recorte | sin recorte |
| Texto e imagen | 17:10 · 4:3 · 1:1 · 3:4 | la misma |
| Píldoras | 321 × 250 | 366 × 148 |
| Ficha del trabajo · portada | 16:9 (en las listas de trabajos, 4:3) | 16:9 |
| Imagen para compartir (SEO) | 1200 × 630 | 1200 × 630 |
| Ficha (listas y tarjetas) | 4:3 | 4:3 |
| Logos | sin recorte | sin recorte |

### En la web (y en la vista previa en vivo)
- **object-position** con el punto focal y el **zoom** con `transform: scale()` desde ese mismo punto (la foto no se sale de su caja: todas las cajas recortan).
- **srcset** con todos los anchos y **sizes agrandado con el zoom**: una foto al 140 % en una galería de 3 columnas pide `(max-width: 640px) 140vw, 46.2vw` (solo se agrandan los tamaños, nunca las condiciones), así el navegador no elige un archivo que se vería borroso.
- **width** y **height** de la foto original (sin saltos al cargar).
- **alt=""** en las decorativas (y en las píldoras); el texto de la biblioteca en las demás, en el idioma de la página.
- **Logos**: sin punto focal ni zoom aunque el campo los tenga.
- **Píldoras**: el oscurecimiento sale del color dominante de la foto elegida (§4.2, entre 35 % y 75 %, hasta 4,5:1).
- La marca `data-os-imagen` (para el clic en la vista previa) **solo sale en la vista previa del panel**, nunca en la web pública.

## API (§13.3, regla 5)
No hay rutas nuevas: las imágenes se guardan con las de siempre (`PUT /secciones/:id`, `PUT /bloques/:id`, `PUT /paginas/:id`, `PUT /ajustes/:clave`). Lo que se comprueba del campo `imagen`:
- **x** e **y**: números entre 0 y 100; **zoom**: número entre 1 y 2; **decorativa**: `true` o `false`. Un texto («1.5»), `null` o un número fuera de rango: **400** junto al campo («content.imagenes[0].imagen.zoom: Debe ser un número entre 1 y 2.»).
- **Campos desconocidos** dentro de la imagen (`alt`, `src`, `style`…): **400** «Campo desconocido».
- **Que la imagen exista en la biblioteca**: si no, **400 junto a su campo** («content.imagenes[2].imagen.media: Esta imagen no está en la biblioteca de Medios (puede que la hayan borrado). Elige otra.»). Antes salía con el campo genérico `media`; ahora cada imagen que falta da su propio error, también en los logos de Marca (`value.favicon`) y en la ficha y el SEO de la página (`meta.imagen.media`, `seo.imagen.media`). Cambio en `src/shared/validate.js` (apunta dónde está cada imagen) y `src/server/admin/comun.js`.
- Quitar una imagen deja el campo vacío; si es obligatoria, lo avisará la revisión antes de publicar (fase 4), como el resto de lo obligatorio.

«Dónde se usa» y «no se puede borrar si está en uso» (parte 2) siguen igual: buscan el id de la imagen donde esté, así que al cambiar una foto la nueva pasa a «en uso» y la anterior deja de contar ese sitio.

## Archivos
| Archivo | Qué es |
|---|---|
| `src/admin/componentes/CambiarImagen.jsx` | **Nuevo.** La ventana: biblioteca, subir, punto focal, zoom, vistas, decorativa, texto alternativo, Quitar, Cancelar. |
| `src/shared/encuadre.js` | **Nuevo.** Reglas del encuadre (punto focal desde el puntero, teclas, redondeo, foto nueva al centro) y la proporción real de cada uso. |
| `src/shared/images.js` | `sizesConZoom`; `encuadre: false` para los logos (sin estilo). |
| `src/shared/validate.js`, `src/server/admin/comun.js` | Dónde está cada imagen, para el 400 junto al campo. |
| `src/shared/schemas/campos.js`, `logos.js`, `portada_logo.js`, `pie.js`, `pildoras.js` | Opciones del campo para el panel: `encuadre: false` (logos), `decorativa: 'siempre'` (píldoras), `alt` (logos de clientes). No cambian lo que se guarda. |
| `src/site/comun.jsx` y las secciones con fotos (`galeria`, `imagen_ancha`, `texto_imagen`, `pildoras`, `portada_logo`, `logos`), `chrome/Pie.jsx` | `ruta` del campo (marca de la vista previa) y logos sin encuadre. |
| `src/admin/componentes/Formulario.jsx` | El campo de imagen con miniatura, estado y botones; `alCambiar(valor, { etiqueta, paso })`. |
| `src/admin/componentes/VistaEnVivo.jsx` | Botones «Imagen · clic para cambiar» sobre las fotos de la sección elegida; Esc con dos ventanas. |
| `src/admin/pantallas/EditorPagina.jsx`, `Bloques.jsx`, `componentes/EditorSeccion.jsx` | Cada cambio de la ventana es un paso; la ventana desde la vista previa; las fotos recién subidas en la vista previa. |
| `src/admin/pantallas/Marca.jsx`, `componentes/AjusteForm.jsx`, `FormularioGuardable.jsx` | Logos y favicon editables; la imagen del SEO global con su proporción. |
| `src/admin/pantallas/Medios.jsx`, `rutas.js` | `/admin/medios?imagen=<id>` abre esa ficha («Editar en Medios»). |
| `src/admin/vista-en-vivo.js` | `conMedios`: la vista previa conoce las fotos recién subidas sin volver a leer toda la web. |
| `src/admin/componentes/comun.jsx` (`useReferencias`), `Modal.jsx` (subtítulo), `formularios.js` (`campoEn`, `nombreEnLista`) | Piezas que usa la ventana. |
| `src/admin/admin.css` | Estilos de la ventana, del campo de imagen y de los botones sobre la vista previa. |
| `README.md` | Estado y estructura. |

**Sin dependencias nuevas y sin migraciones nuevas.**

## Pruebas (1096 en verde + 6 pendientes de fases posteriores)
| Archivo | Qué comprueba |
|---|---|
| `tests/api-imagen.test.js` (17) | Contra la API real: el campo imagen guarda el encuadre tal cual y acepta los extremos; **x, y fuera de 0–100, zoom fuera de 1–2, textos y `null`: 400 junto al campo**; «decorativa» solo sí o no; **campos desconocidos: 400**; sin imagen o id raro; **imagen que no está en la biblioteca: 400 junto a su campo y no se guarda nada** (varias, cada una en su campo); quitar una imagen; ficha y SEO de la página, logos de Marca e imagen del SEO global. **Dónde se usa**: la foto nueva pasa a usarse en la galería y la anterior deja de contar ese uso; **no se puede borrar mientras está en la galería (409)** y sí al volver a la anterior; marcar decorativa o cambiar el encuadre no cambia dónde se usa; también en el SEO de la página y en Marca. |
| `tests/web/cambiar-imagen.test.jsx` (27) | La ventana en un navegador simulado: título, dónde está, foco en el buscador, **Tab no sale, Esc cierra y el foco vuelve**; buscar; **elegir otra foto es un paso** (encuadre al centro, «decorativa» se conserva); **subir con el botón** y **soltar varias** (una con error); **arrastrar el punto focal: un paso al soltar**; **flechas** (Mayús, + −, Inicio; seguidas = un paso; un paso a medias se cierra antes del siguiente); **zoom 100–200 de 5 en 5, un paso al soltar**; las dos vistas con la proporción real y el mismo encuadre que la web; «Volver al centro»; logos sin encuadre; **decorativa** (también la de las píldoras, fija); texto alternativo y «Editar en Medios»; Quitar solo si no es obligatoria; **Cancelar vuelve a como estaba**; un campo vacío; logos de Marca (solo el id); 44 px. **En el editor de página**: desde el formulario, la foto nueva se ve al momento en la vista previa, se guarda sola y **Deshacer** la devuelve; **con un clic en la foto de la vista previa**, cada cambio es un paso y se deshacen uno a uno; las fotos de otras secciones no se pulsan. |
| `tests/web/encuadre.test.jsx` (13) | Las reglas del encuadre y la proporción de cada uso; `sizes` con el zoom. **La web pinta el encuadre**: object-position, zoom desde el punto focal, srcset, sizes agrandado, width y height, **alt vacío en las decorativas**, logos enteros, la marca de la vista previa solo en la vista previa y **el oscurecimiento de las píldoras según el color dominante** de la foto nueva. |
| `tests/web/cambiar-imagen-datos.test.js` (7) | El campo de una ruta del catálogo, «Imagen 1 de 3», las opciones del panel no cambian lo que se guarda, dónde está cada imagen para el 400, `conMedios` y `/admin/medios?imagen=`. |

`npm run comprobar:dist` sigue en verde. Las dos cosas también desde una instalación limpia con `npm ci`.

## Recorrido con Chrome sin pantalla (no se entrega)
Con `npm run db:reset` y `npm run dev:cf`, Chrome sin pantalla a 1680 px (panel) y la web a 1440 y a 390 px. Foto de prueba: `stand-nuevo.jpg`, JPEG de 2400 × 1600 **con datos de la cámara (EXIF)** y un círculo naranja arriba a la derecha.

1. **Stands › 2. Galería**: en la vista previa, las 3 fotos de la galería llevan «Imagen · clic para cambiar». Clic en la primera → «Cambiar imagen · Stands › 2. Galería › Imagen 1 de 3», con el foco en el buscador.
2. **Subida nueva** con «Subir nueva»: «✓ Lista · 4 tamaños, 43 KB en total» en 0,6 s, y queda elegida. El archivo `960.webp` en R2 es un WebP de verdad y **no lleva EXIF**.
3. **Punto focal** arrastrado hasta el círculo: «70 % horizontal, 35 % vertical»; dos veces → con el teclado: **72 %**. **Zoom** con las flechas del deslizador: **140 %**. Vistas: «Así se verá en escritorio · 3 columnas» (444 / 400) y «En móvil · 4:3».
4. **Usar esta imagen**: el foco vuelve a la foto de la vista previa; «Guardado» a los 1,1 s. En la base de datos: `{ media: <nueva>, x: 72, y: 35, zoom: 1.4, decorativa: false }`. Dónde se usa la nueva: «Stands › 2. Galería»; borrarla mientras se usa: **409**.
5. **La web** (vista previa a pantalla completa, los mismos componentes que la web pública):
   - a **1440 px**: caja de 444 × 400, `object-position: 72% 35%`, `scale(1.4)`, `sizes="(max-width: 640px) 140vw, 46.2vw"`, `width="2400" height="1600"`, elige `960.webp`; el círculo naranja queda dentro del recorte;
   - a **390 px**: caja de 366 × 275 (4:3), el mismo encuadre y el círculo dentro.
6. **Otra como decorativa**: con el teclado, Tab hasta «Cambiar imagen y encuadre» de la imagen 2, Intro, Espacio en «Imagen decorativa» («No hace falta: en la web sale con alt=""»), Esc (el foco vuelve al botón). En la base de datos `decorativa: true`; en la vista previa, su `alt=""`.
7. **Deshacer** con Ctrl+Z, paso a paso: «Marcar como decorativa → Cambiar el zoom → Mover el punto focal → Mover el punto focal → Cambiar imagen». **La galería vuelve a estar exactamente como al principio** (también en la base de datos) y la foto subida queda «sin usar» (ya se podría borrar en Medios).
8. **Otras pantallas**: en Marca, los cuatro logos con «Cambiar imagen» (la ventana enseña el logo entero, sin encuadre); en los ajustes de Lumina, «Portada del trabajo · 16:9» y «En móvil · 16:9»; en Ajustes › SEO global, «Imagen para compartir por defecto».
9. **Panel a 390 px**: la ventana ocupa la pantalla en una columna, nada se desborda (ancho de la página 390 px) y ningún control mide menos de 44 px. Sin errores en la consola.

Durante el recorrido salió y se corrigió un fallo que las pruebas sin navegador no veían: con el teclado, **cada pulsación de las flechas era un paso** (8 pasos para llegar al 140 %). Ahora las pulsaciones seguidas son un solo paso. Y un detalle: a 390 px la fila del zoom se partía en dos; ahora va en una línea.

## Decisiones de esta parte (revisables)
1. **Los cambios de la ventana se aplican y se guardan al momento** (no al pulsar «Usar esta imagen»): así se ven en la vista previa de detrás y cada uno es un paso de deshacer, como pedía la parte. **Cancelar** vuelve a como estaba al abrir; **Esc** y **✕** cierran quedándose con lo que hay (se puede deshacer).
2. **Al elegir otra foto, el encuadre vuelve al centro y al 100 %** (es otra composición); «decorativa» se conserva.
3. **Las pulsaciones seguidas de las flechas son un solo paso** (se cierra al parar 0,7 s).
4. **Clic en la foto de la vista previa solo en la sección elegida**: el primer clic elige la sección (como siempre) y el segundo, la foto. Evita abrir la ventana sin querer al ir a elegir una sección.
5. **Los logos no tienen encuadre** (se ven enteros): ni en la ventana ni en la web, aunque el campo traiga x, y o zoom.
6. **«Editar en Medios» se abre en otra pestaña**, para no perder la ventana ni el editor; al volver, el texto alternativo se lee otra vez.
7. **sizes se agranda con el zoom** para que el navegador elija un archivo con detalle suficiente.
8. **Marca sigue con Guardar** (decisión 17); los logos y el favicon se eligen con la misma ventana.

## Siguiente: fase 3 · parte 4
Editor de texto con botones y prueba final con Chrome sin pantalla: crear el subservicio «Pop-up stores» con fotos propias, reordenar, ocultar una sección y verlo en el móvil, sin tocar código.

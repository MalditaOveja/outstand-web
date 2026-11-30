# Fase 4 · Parte 2b: «Descartar cambios de esta página» (en local)

Fecha: 30/11/2026. Solo en local. Boceto aprobado: tablero L de la página «Publicar · boceto (fase 4)», partes 1, 2 y 4. La parte 3, «Volver a esta versión», se hizo en la 2a. Parte anterior: `docs/fase4-parte2a.md`.

**Con esta parte se cierra la fase 4**, salvo la parte 3, «Descargar como plantilla» (decisión 29).

**Sin migraciones, dependencias ni variables nuevas.**

## Qué hay

### Copia privada del borrador al publicar (decisión 28)
Al publicar se guarda también una copia de cada página tal como está en el borrador:
- con su nombre interno;
- con sus secciones ocultas;
- con los textos de todos los idiomas, también los que están en preparación;
- con las fechas y quién la cambió por última vez.

Va en la misma instantánea, como partes `borrador:<id>`. Por eso no hace falta migración, y la copia se borra sola con su versión cuando hay más de 30.

**Nunca sale en lo público**. La quitan:
- `/api/public/snapshot`, y por tanto la web generada;
- «Ver» del Historial;
- la comparación de «Lo publicado no coincide con el borrador».

La condición SQL está en un solo sitio: `SIN_COPIAS`, en `src/shared/descartar.js`.

**«Volver a esta versión»** copia todas las partes de la versión a la que se vuelve, también sus copias privadas. Después, «Descartar» vuelve a lo de esa versión.

**Medios**: una foto que solo usa la copia sigue «en uso», así que no se puede borrar (decisión 2 del paso 0). Un caso típico es una sección borrada después de publicar. En «Dónde se usa» sale «Guardada para «Descartar cambios» de «Stands» (hasta la próxima publicación)». Esa línea solo aparece si la copia es lo único que guarda la foto. Así no cambian las cuentas de usos de siempre.

### La API (solo administradoras, como todo `/api/admin`)
| Ruta | Qué hace |
|---|---|
| `GET /api/admin/paginas/:id/descartar` | `disponible`, `motivo` (`nunca_publicada` · `sin_copia` · `sin_cambios`), `mensaje`, `publicacion` (versión, fecha y quién), `perdidas` (lo que se perdería) y `huella` (16 caracteres). |
| `POST /api/admin/paginas/:id/descartar` | Recibe `{ huella }` y deja la página como en la última publicación. Respuestas: 409 si la huella ya no es la de ahora (con `updated_by` para «Mireia ha cambiado esta página»), 409 con el motivo si no se puede, y 400 sin huella. |

**Solo se puede descartar si se cumplen las tres cosas**:
- la página está en la web (tiene su parte `page:<id>` en la versión actual);
- la versión actual tiene su copia;
- hay algo distinto.

**No cuenta como cambio**:
- cambiar algo y dejarlo como estaba;
- las fechas;
- la dirección completa, si la que ha cambiado es la de la madre;
- el orden de la página en la lista de Páginas (decisión 1).

**Qué vuelve al descartar**:
- las secciones nuevas se quitan;
- las borradas vuelven con su mismo id;
- el orden, las ocultas, el contenido en todos los idiomas, el Diseño y los ajustes finos;
- los Ajustes de la página: nombre, título, dirección, madre, cabecera, visible, listas, buscadores y ficha;
- si vuelve la dirección de antes, se recalculan las de sus subpáginas, y las que quedan como en la web recuperan también su fecha.

**No se tocan** las demás páginas, los bloques globales, las fotos, los ajustes ni las redirecciones.

**Errores claros, sin cambiar nada** (409):
- «La dirección /stands la usa ahora «Retail». Cambia la dirección de esa página y vuelve a intentarlo.»
- La página madre o un bloque global que tenía ya no existen (decisión 3).
- Una foto ya no está en Medios. No debería pasar, porque la copia las guarda.

**Dos personas a la vez**, con dos protecciones:
- la ventana manda la huella de la página que leyó;
- el lote empieza con dos guardas, la versión de la página y la firma de sus secciones (ids, fechas y orden), por si alguien guarda justo en ese instante.

**Todo en un solo lote de D1**:
- las filas vuelven con su fecha de la copia, así que la página sale de «Cambios sin publicar»;
- se escribe la línea de `audit_log`: acción `editar` y entidad `pagina`, con `{ descartar: true, version, secciones_cambiadas, secciones_quitadas, secciones_recuperadas, orden, ajustes, subpaginas_con_nueva_url }`. `audit_log.action` no admite otra palabra sin migración.

Seguridad › Registro de actividad dice «… descartó los cambios de una página».

**La barra al día** (decisión 4): si, después de descartar, todo el borrador queda igual que lo publicado, `site_state.last_change_at` vuelve a la hora de la publicación y la barra dice «Todo publicado». «Igual que lo publicado» quiere decir que se cumple todo esto:
- lo público coincide;
- coinciden las redirecciones;
- cada página coincide con su copia, y son las mismas páginas;
- nada tiene fecha posterior a la publicación.

Solo se hace si nadie ha cambiado nada en ese rato. Si hay cambios en otras páginas (también borrados), «Cambios sin publicar» sigue.

### En el editor (tablero L, 1 y 2)
- **«Sin publicar»** en ámbar junto al nombre, como en el boceto. El lector de pantalla oye «Cambios sin publicar».
- **«Descartar cambios»** en la cabecera, solo en páginas con cambios publicados (decisión 5):
  - es blanco con ↺, porque lo rojo es la confirmación;
  - lo pregunta a la API cuando cambia lo guardado y no queda nada por guardar, con una pausa de 0,6 s;
  - mientras se guarda, sale apagado y dice por qué: «Espera a que se guarde lo último que has cambiado.»
- **La confirmación** (`role="alertdialog"`, con las reglas B.2):
  - título «¿Descartar los cambios de «Stands»?» y debajo «La página vuelve a estar como en la web (versión 13, hoy a las 18:42).»;
  - «Se pierde:», en este orden: lo cambiado sección por sección (con «(ajustes finos)», «(ocultada)», «(diseño)»…), las secciones nuevas, las borradas que vuelven, el orden y los Ajustes de la página;
  - el recuadro ámbar «**No se puede deshacer.** Las demás páginas, los bloques globales y las fotos no cambian.»;
  - el foco empieza en Cancelar; Tab no sale de la ventana; Escape cierra y devuelve el foco;
  - «Descartar los cambios» va en rojo.
- **Los textos** salen de `frasesPerdidas` (`src/shared/descartar.js`). Si dos secciones de la lista se llaman igual, llevan su número: «Texto (n.º 3)».

### Después (tablero L, 4)
- El aviso oscuro «Cambios descartados: «Stands» está como en la web.» (`role="status"`). Se va a los 10 s y tiene un botón para cerrarlo. En el móvil sale encima del botón «Ver la vista previa».
- Se recargan la página y la vista previa en vivo, que ya enseñan lo publicado.
- **Deshacer empieza de cero**: lo hacen `edicion.reiniciar()` y `historial.vaciar()`.
- La barra se actualiza (`refrescarEstado`).
- Si la sección elegida ya no existe, el editor elige otra.
- El foco va al nombre de la página, porque el botón ya no está.

### Cambio en la cabecera del editor
Con la insignia y el botón, la cabecera ya no cabía en una fila a 1440 px: le faltaban 82 px. Para que siga en una fila, como en el rediseño 5b:
- la dirección (`/stands`) pasa a la línea de las migas: «Páginas › Servicio · /stands»;
- la insignia dice «Sin publicar», como en el boceto.

Así cabe en una fila desde unos 1380 px. Por debajo, igual que antes a 1100 px, los botones bajan a una segunda línea sin desbordar. En el móvil, «Descartar cambios» va en su propia línea, a lo ancho.

### Manual (decisiones 23 y 26)
- **Editor de página**:
  - en la cabecera, «Sin publicar» y «Descartar cambios»;
  - una parte nueva, **Descartar cambios** (`#descartar`), con pasos y opciones: qué vuelve, qué no cambia, deshacer, cuándo no sale y qué pasa si no se puede.
- **Borrador y publicar**: Descartar cambios en «En páginas y secciones».
- **Dos personas a la vez**: qué pasa si la otra cambia la página con la ventana abierta.
- **Guardado y deshacer**: después de descartar, deshacer empieza de cero.
- Descartar no salía en ningún «todavía no está disponible». Va sin tecnicismos ni jerga de fases (lo comprueba `tests/web/manual.test.jsx`).

## Archivos
| Archivo | Qué es |
|---|---|
| `src/shared/descartar.js` | **Nuevo.** La copia (`copiaDePagina`), `diferencias`, `huella`, `frasesPerdidas`, `SIN_COPIAS`. |
| `src/server/admin/descartar.js` | **Nuevo.** `GET` y `POST /paginas/:id/descartar` y `borradorComoPublicado`. |
| `src/admin/componentes/Descartar.jsx` | **Nuevo.** `useDescartable`, el botón, la ventana y el aviso. |
| `src/server/admin/publicar.js` | Guarda las copias al publicar y lleva su cuenta al volver a una versión. `instantaneaActual` va sin copias; nuevos `leerCopia` y `copiasDelBorrador`. |
| `src/server/publico.js` | `/api/public/snapshot` sin las copias. |
| `src/server/admin/usos.js`, `src/admin/pantallas/Medios.jsx` | Las fotos que guarda la copia («Guardada para «Descartar cambios»…»). |
| `src/server/admin/router.js` | Las dos rutas. |
| `src/admin/pantallas/EditorPagina.jsx` | La insignia, el botón, la ventana, el después y la dirección en las migas. |
| `src/admin/componentes/Edicion.jsx`, `src/admin/historial.js` | `reiniciar()` y `vaciar()`. |
| `src/admin/formato.js` | «descartó los cambios de una página». |
| `src/admin/admin.css` | Bloque «Editor › Descartar cambios de esta página», con lo del móvil dentro del `@media (max-width: 900px)` del final. |
| `src/admin/manual/apartados.js` | Ver «Manual». |
| `README.md` | La parte 2b. |
| `tests/…` | Ver «Pruebas». |

## Pruebas (2009 en verde + 6 pendientes; antes 1948)
- **`tests/api-descartar.test.js` (26)**:
  - **la copia privada**: una por página, con nombre interno, secciones ocultas e inglés en preparación;
  - **nunca sale en `/api/public/snapshot`**, ni en «Ver» ni después de «Volver»; «Volver» se lleva las copias;
  - la foto que solo guarda la copia no se puede borrar;
  - **solo existe con cambios publicados**: no sale sin publicar, en una página nueva, en una página oculta en la web, sin copia ni sin cambios;
  - lo que se perdería, sección por sección; el orden sí cuenta y el orden de la página en la lista, no; cambiar y dejarlo como estaba tampoco;
  - **deja la página EXACTAMENTE como la copia**, con las fechas, las ocultas y las traducciones;
  - **no toca nada más**: se comparan antes y después las otras páginas, secciones, bloques, fotos, ajustes, colores, redirecciones e instantáneas;
  - subpáginas, dirección ocupada, bloque borrado;
  - **409 con dos personas** y con dos ventanas; 400 y 405;
  - **`audit_log`**;
  - **la barra al día**, con y sin otros cambios, también con un borrado en otra página;
  - descartar después de «Volver»;
  - **solo las administradoras** (401 y 403).
- **`tests/web/descartar.test.jsx` (31)**:
  - el botón y la insignia solo con cambios publicados; se van al deshacer;
  - apagado y con el porqué mientras se guarda;
  - la ventana en rojo con lo que se pierde;
  - **el foco en Cancelar, Tab dentro y Escape que cierra y devuelve el foco**; Cancelar;
  - **después**: el aviso, la vista previa con lo publicado, **deshacer vacío**, `refrescarEstado`, el foco en el nombre y que se puede seguir editando; la sección elegida que desaparece; cerrar el aviso;
  - 409 con «Mireia ha cambiado esta página» y «Recargar»; el error de la dirección ocupada;
  - los textos de «Se pierde:», la huella, `vaciar` y el registro de actividad;
  - **contraste ≥ 4,5:1 y 44 px de 11 elementos nuevos**; lo del móvil dentro del `@media` del final.
- **`tests/registro.test.js`**: `POST /paginas/:id/descartar` deja su línea.
- Las esperas van por tiempo (`Date.now`). La prueba de «mientras se guarda» usa la espera de verdad (1,5 s).
- `npm test` tres veces seguidas y `npm run comprobar:dist`, en verde.

## Recorrido con Chrome sin pantalla (no se entrega)
Con `npm run db:reset` y `npm run dev:cf`:
1. **Antes de publicar**, «Descartar cambios» no sale en Stands. Al publicar desde la barra sale «Publicado ✓ · versión 1». Publicada y sin cambios, tampoco sale.
2. **Los seis cambios**, todos desde el panel:
   - el texto del título;
   - una sección nueva (Tarjetas, desde el «⋯»);
   - una borrada (Lista de enlaces);
   - una oculta (Texto, con el ojo);
   - un ajuste fino (+2 px de aire arriba en Columnas);
   - los Ajustes de la página (dirección `stands-y-ferias` y descripción para buscadores). Las 6 subpáginas pasan a `/stands-y-ferias/…`.
3. Salen la insignia «Sin publicar» y el botón.
4. **La ventana**:
   - dice: «Lo cambiado en 3 secciones: Título de página, Texto (ocultada) y Columnas (ajustes finos).» · «La sección nueva «Tarjetas».» · «El borrado de la sección «Lista de enlaces»: vuelve a la página.» · «Los cambios de los Ajustes de la página (dirección y descripción para buscadores).»;
   - el foco va a Cancelar; 10 Tab sin salir; Escape devuelve el foco al botón. Lo mismo a 1440, 2560, 1280, 1100 y 390 px.
5. **Descartar**:
   - sale el aviso y la vista previa enseña «STANDS»;
   - deshacer queda apagado y el foco va al nombre;
   - la barra pasa de «Cambios sin publicar» a **«Todo publicado»**;
   - las migas dicen `/stands` y la subpágina vuelve a `/stands/stands-para-ferias`.
6. **Comprobado en la base de datos**: Stands es igual que su copia, también en las fechas. Las otras 17 páginas, los bloques, las fotos y los ajustes son iguales que antes. `/api/public/snapshot` no trae «borrador:» ni nombres internos. `audit_log`: `editar` con `descartar: true`.
7. **Medidas**:
   - sin desborde a 1440, 2560, 1280, 1100 y 390 px;
   - **contraste real de lo nuevo ≥ 4,5:1 (mínimo 7:1)**; los cuatro controles nuevos miden 44 px;
   - **sin errores en la consola**.

Salió y se corrigió con el recorrido:
- **La cabecera del editor pasaba a dos filas a 1440 px**. Ahora la dirección va en las migas y la insignia dice «Sin publicar» (ver arriba).
- **En el móvil, el aviso tapaba «Ver la vista previa»**. Ahora sale encima.
- **En el móvil, el «?» quedaba solo en una tercera línea**. Ahora «Descartar cambios» va en su propia línea, a lo ancho.

## Decisiones de esta parte (aprobadas por Adrián el 30/11, «aprobado todo»)
1. El orden de la página en la lista de Páginas no se descarta, porque se comparte con las hermanas. La madre sí vuelve.
2. Las fotos de la copia privada cuentan como «en uso».
3. Si un bloque global o la página madre que tenía ya no existen, sale un error claro y no cambia nada.
4. La barra al día: las filas recuperan su fecha y, si todo el borrador queda como lo publicado, dice «Todo publicado».
5. La insignia ámbar junto a «Visible».

Además: la dirección pasa a las migas (ver «Cambio en la cabecera del editor»).

## Pendiente para después (decisión 30)
**Turno de edición** (Adrián, 30/11: «tienes que hacer algo para concurrencia que no puedan editar las dos a la vez»), en una conversación nueva y con boceto antes:
- la primera persona que abre una página o un bloque global tiene el turno;
- la otra lo ve en solo lectura con «Mireia está editando «Stands» desde las 10:42» y **«Editar yo»** (con confirmación);
- el turno se suelta solo en 1 minuto sin señal;
- la API lo exige;
- migración `0003_turnos.sql`.

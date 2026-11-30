# Turno de edición (en local): parte A (la API y el turno invisible) y parte B (lo que se ve)

Fecha: 30/11/2026. Solo en local. Decisión 30 del documento de requisitos. Boceto aprobado: página «Turno de edición · boceto» del lienzo (tableros T1 a T4). Partes anteriores: `docs/fase4-parte2b.md` y `docs/fase3-parte1.md` (dos personas a la vez).

El turno de edición va en **dos partes**, porque no cabía con garantías en una sola conversación:
- **Parte A (esta):** la tabla, la API del turno y la exigencia en todas las rutas. También la parte del panel que no se ve (coger el turno, dar señal y soltarlo), las dos identidades en local y los dos arreglos de publicar.
- **Parte B (entregada, ver «Parte B» al final):** lo que se ve. Incluye la banda «Mireia está editando…», el solo lectura en los editores de página y de bloques, «Editar yo» con su confirmación y el aviso a quien pierde el turno. También el manual (Dos personas a la vez, Editor de página y Bloques globales), el recorrido con dos navegadores y las capturas junto al boceto.

Después de la parte A, el panel funciona igual que antes para una persona. Con dos personas en la misma página, la segunda no puede guardar nada. En lugar de «No se ha guardado», la API le responde: «Mireia está editando «Stands». Para cambiarla, ábrela y pulsa «Editar yo».». La banda y el solo lectura llegan en la parte B.

## Lo que cambia

**Una migración nueva: `migrations/0003_turnos.sql`** (aprobada en la decisión 30):
- solo añade la tabla `edit_turns` y no toca ningún dato;
- no tiene disparadores: tener una página abierta no es cambiar el borrador, así que no marca «Cambios sin publicar»;
- no entra en la instantánea.

**Dos variables nuevas, solo en local** (en `.dev.vars.example`; hay que copiarlas a `.dev.vars`): `DEV_ADMIN_2_EMAIL` y `DEV_ADMIN_2_NAME`. Sin ellas todo funciona como antes.

**Sin dependencias nuevas.**

## Cómo funciona

| Quién | Qué |
|---|---|
| Cada pestaña del panel | Al cargar, crea un número al azar de 32 caracteres (`TOKEN_PESTANA`, en `src/admin/turno.js`). Lo manda en la cabecera `X-Outstand-Turno` de todas sus escrituras. No se guarda en el navegador. |
| El editor de una página o de un bloque global (también Menú y pie, que abren el editor del bloque) | Al abrirse da señal (`PUT /turnos/…`). Si nadie tiene el turno, la API se lo da. Después da señal cada 5 s, y enseguida al volver a la pestaña. |
| La API | Escribe la señal como mucho cada 10 s; las demás solo leen. **Tras 1 minuto sin señal, el turno queda suelto** y lo coge la siguiente pestaña que dé señal. Lo decide la API con la hora de la última señal; no hace falta borrar nada. |
| Al cerrar el editor | `DELETE /turnos/…`. |
| Al cerrar la pestaña o recargar (`pagehide`) | El mismo `DELETE`, con `keepalive`, para que llegue aunque la página se cierre. |
| «Editar yo» (la parte B pondrá el botón) | `POST /turnos/…/pedir` deja apuntada la petición. La pestaña que tiene el turno la ve en su siguiente señal, guarda lo pendiente y suelta el turno: entonces **pasa directamente a quien lo pidió**. Si no lo suelta en 15 s, pasa igual cuando quien lo pidió vuelve a preguntar. |
| Al quedar suelto | Lo coge solo quien estaba mirando, en su siguiente señal (decisión 4 del paso 0). |

**El turno es por pestaña, no por persona** (decisión 1). Si Silvana tiene «Stands» abierta en dos pestañas, solo una tiene el turno. La API distingue los dos casos en el mensaje: «Ya estás editando «Stands» en otra pestaña. Haz el cambio allí, o pulsa «Editar aquí» en esta.»

### La API (solo administradoras, como todo `/api/admin`)
| Ruta | Qué hace |
|---|---|
| `PUT /api/admin/turnos/:tipo/:id` con `{ token }` | Señal. Si el turno está suelto, lo coge. `:tipo` es `pagina` o `bloque`. |
| `POST /api/admin/turnos/:tipo/:id/pedir` con `{ token }` | «Editar yo». Si está suelto, lo coge al momento. Si lo tiene otra pestaña, apunta la petición; a los 15 s, pasa igual. |
| `DELETE /api/admin/turnos/:tipo/:id` con `{ token }` | Soltar. Si alguien lo pidió, pasa a esa persona. Si quien lo pidió cierra su editor, la petición se olvida. |

Las tres responden `turno`, con estos campos:
- `tuyo` y `libre`;
- `de` (`{ email, nombre }`) y `desde`;
- `misma_persona`;
- `pedido`: quién lo ha pedido; solo se lo dice a quien tiene el turno;
- `esperando`: si esta pestaña lo ha pedido.

Página o bloque que no existe: 404. Número mal formado: 400. Siguen las reglas de siempre: Access, la lista `admins`, y `Origin` y `X-Outstand-Panel` en las escrituras.

### La API exige el turno
Estas rutas responden **409** mientras **otra pestaña** tiene el turno de esa página o bloque:

| Recurso | Rutas |
|---|---|
| Página | `PUT /paginas/:id` (Ajustes de la página) · `DELETE /paginas/:id` · `POST /paginas/:id/descartar` · `POST /paginas/:id/secciones` · `PUT /paginas/:id/secciones/orden` |
| La página de la sección | `PUT /secciones/:id` · `DELETE /secciones/:id` · `POST /secciones/:id/duplicar` · `…/convertir-en-bloque` · `…/desvincular` |
| La página de destino | `POST /secciones/:id/copiar` (la de origen no cambia) |
| Bloque global | `PUT /bloques/:id` · `DELETE /bloques/:id` |

La respuesta lleva `{ ok: false, codigo: 'sin_turno', error, recurso, de: { email, nombre }, desde, misma_persona }`. El `error` es la frase para la pantalla: «Mireia está editando «Stands». Para cambiarla, ábrela y pulsa «Editar yo».» (con un bloque: «Para cambiarlo, ábrelo…»).

El panel lo convierte en un error de tipo `sin_turno` (`src/admin/api.js`), con `error.turno`. La parte B lo usará para pasar a solo lectura.

**Si nadie tiene la página abierta, el cambio pasa** (decisión 5 del paso 0). Es lo que ocurre al borrar una página desde Páginas o al copiar una sección a otra página. No exigen turno: ordenar la lista de Páginas (decisión 31), duplicar una página o crear páginas y bloques.

**Dos protecciones**, como en Descartar:
- una comprobación antes del lote, que da el mensaje claro;
- **una guarda dentro del lote**, por si otra pestaña coge el turno justo en ese instante. Así no se guarda nada. La pone `dbConTurno` (`src/server/admin/turnos.js`), que el router aplica a todas las rutas de la tabla de arriba, y las rutas no cambian.

El aviso «Mireia ha cambiado esta sección · Recargar» (409 por versión) **se queda como red de seguridad**.

### Registro de actividad
- Coger el turno queda en `audit_log`: acción `editar`, entidad `turno`, `entity_id` `pagina:<id>` o `bloque:<id>`.
- El detalle es `{ tomado: true }`. Al quitárselo a otra persona: `quitado_a` y `cedido` (lo soltó) o `sin_respuesta` (pasaron los 15 s). Tras un minuto sin señal: `sin_senal_de`.
- Las señales y soltar el turno no se apuntan.
- `audit_log.action` no admite otra palabra sin rehacer la tabla, y eso tocaría datos.
- Seguridad › Registro de actividad dice «Silvana empezó a editar una página» o «Silvana pasó a editar una página que editaba Mireia».

## Dos identidades en local
Para probar con dos navegadores (decisión 7 del paso 0):
- `DEV_ADMIN_2_EMAIL=otra@outstand.local` y `DEV_ADMIN_2_NAME=Segunda persona` en `.dev.vars`;
- `npm run db:reset` añade esa segunda persona a `admins`;
- en el segundo navegador, `http://localhost:8788/admin/?identidad=2`. El panel guarda la cookie `os_identidad_local=2` y quita `?identidad=2` de la dirección. Con `?identidad=1` se vuelve a la primera.

La API solo hace caso de esa cookie con `ENVIRONMENT=local`, en `localhost` o `127.0.0.1` y con `DEV_ADMIN_2_EMAIL` puesto. Igual que la primera identidad, tiene que estar en `admins`. En pruebas y producción no existe: manda Access. Las pruebas lo comprueban, y `comprobar:dist` busca también `DEV_ADMIN_2_EMAIL` entre los secretos.

## Arreglos de publicar (pendientes del 30/11)
- **Sin aviso a Cloudflare** (la API responde `construccion: 'sin_aviso'` porque falta `DEPLOY_HOOK_URL`): el panel lo dice al momento, sin esperar 6 minutos. Chip «La web no está al día» y, debajo de la barra, «Está publicado (versión 14), pero no se ha podido avisar para generar la web. Avisa a Adrián.». No sale «Comprobar otra vez», porque no serviría. El manual (Borrador y publicar › Si la web no se actualiza) lo explica.
- **En local**, el chip dice «Publicando… la web cambia en unos segundos». La ventana Publicar y la confirmación de «Volver a esta versión» también. En pruebas y producción sigue diciendo «1–3 minutos». Lo decide `yo.entorno` (`tiempoDeLaWeb` en `src/admin/componentes/Publicar.jsx`).
- **La publicación casi instantánea en Cloudflare** sigue sin decidir. Conviene decidirla antes de la fase 5.

## Archivos
Nuevos:
- `migrations/0003_turnos.sql`
- `src/server/admin/turnos.js`
- `src/admin/turno.js`
- `src/admin/componentes/Turno.jsx` (`useTurno`)
- `tests/api-turnos.test.js`
- `tests/panel-turno.test.js`
- `tests/web/turno.test.js`
- `tests/ayuda/turno-de-prueba.js`
- este documento

Cambiados:
- `src/server/admin/router.js`: rutas del turno y la exigencia
- `functions/api/admin/_middleware.js`: segunda identidad
- `src/admin/api.js`: cabecera, `sin_turno` y `alSalir`
- `src/admin/App.jsx`: número de la pestaña, `?identidad=` y `local`
- `src/admin/pantallas/EditorPagina.jsx` y `Bloques.jsx`: `useTurno`
- `src/admin/componentes/Publicar.jsx` y `Historial.jsx`
- `src/admin/formato.js`
- `src/admin/manual/apartados.js`
- `seed/construir.js` y `seed/cargar.mjs`
- `.dev.vars.example`
- `scripts/comprobar-dist.mjs`
- `vitest.config.js`: pisa `DEV_ADMIN_2_EMAIL` de `.dev.vars` en las pruebas
- `README.md`
- pruebas que abren editores, para que el turno no cuente en sus peticiones: `editor-guardado`, `vista-en-vivo`, `descartar`, `finos-editor` y `cambiar-imagen`
- `tests/web/publicar.test.jsx`
- `tests/panel-formularios.test.js`

## Pruebas
- **`tests/api-turnos.test.js`** (reloj simulado con `vi.setSystemTime`):
  - la migración;
  - las dos identidades, que fuera de local no sirven;
  - coger el turno, la señal cada 10 s y el turno por pestaña;
  - **el turno se suelta solo al minuto** y al cerrar;
  - lo recupera quien perdió la señal si nadie lo cogió;
  - bloques;
  - «Editar yo»: se apunta, pasa al soltar y pasa a los 15 s sin reiniciar la cuenta, también entre dos pestañas de la misma persona;
  - **las 13 rutas que exigen turno**, con y sin cabecera, sin cambiar nada;
  - copiar a otra página y bloques;
  - con turno se guarda; sin nadie, también;
  - la guarda dentro del lote;
  - solo administradoras (403, 401 y 200 con Access), y `Origin` y `X-Outstand-Panel`;
  - `audit_log`.
- **`tests/panel-turno.test.js`**: de principio a fin con el cliente del panel y dos personas. La primera edita y la segunda no puede; «Editar yo» pasa el turno después de guardar lo pendiente; al cerrar, lo coge quien mira; Descartar.
- **`tests/web/turno.test.js`**:
  - la señal al abrir y cada 5 s, sin dos a la vez;
  - soltar al cerrar y con `pagehide` (`keepalive`);
  - la señal al volver a la pestaña;
  - sin conexión;
  - «Editar yo»;
  - la cabecera en las escrituras (no en las lecturas);
  - el error `sin_turno`.
- **`tests/web/publicar.test.jsx`**: `sin_aviso` al momento y sin mirar la web; «en unos segundos» en local.

## Cómo se prueba a mano (antes de la parte B)
1. Copia las dos líneas nuevas de `.dev.vars.example` a `.dev.vars`. Después, `npm run db:reset`, `npm run db:migrar` y `npm run dev:cf`.
2. **Navegador 1**: `http://localhost:8788/admin/` (Desarrollo). Abre Páginas › Stands.
3. **Navegador 2** (otro perfil de Chrome, o Edge): `http://localhost:8788/admin/?identidad=2` (Segunda persona). Abre Stands y cambia un texto: sale «No se ha guardado» y no se guarda.
4. Cierra la pestaña del navegador 1. En unos segundos, el navegador 2 ya guarda (pulsa «Reintentar»).
5. La API sin turno, desde PowerShell, con el navegador 1 otra vez en Stands:
   ```powershell
   curl.exe -s -X PUT http://localhost:8788/api/admin/secciones/pag_stands_s03 -H "Origin: http://localhost:8788" -H "X-Outstand-Panel: 1" -H "Content-Type: application/json" -H "Cookie: os_identidad_local=2" -d "{}"
   ```
   Responde 409 con «Desarrollo está editando «Stands». Para cambiarla, ábrela y pulsa «Editar yo».».

---

# Parte B: lo que se ve

Fecha: 30/11/2026. Solo en local. Boceto aprobado: página «Turno de edición · boceto» (tableros T1 a T4), construido tal cual, con las 5 decisiones del paso 0 (abajo). **Sin migraciones, dependencias ni variables nuevas.**

## Qué ve cada persona

**Quien abre una página o un bloque que otra pestaña está editando** (T1, T2 y T4):
- **la banda ámbar** debajo de la cabecera: «Mireia está editando «Stands» desde las 10:42. Puedes mirarla, pero no cambiar nada mientras tanto.», con el círculo de su inicial y **«Editar yo»** en negro. En el móvil, la frase corta («…pero no cambiar nada.») y el botón a lo ancho. Con un bloque: «Mireia está editando el bloque «Presupuesto»… Puedes mirarlo…»;
- la insignia gris **«Solo lectura»** (con candado) junto al nombre y en el título del formulario;
- **solo lectura**:
  - la lista sin asas, ojos, «⋯» ni «Añadir sección»;
  - sin deshacer ni rehacer, «Descartar cambios», el interruptor «Ajustes finos» ni «Cambiar imagen» (ni el clic en las fotos de la vista previa);
  - los campos se ven en gris claro, siguen en el orden del Tab y son de solo lectura (`readOnly` y `aria-readonly`), con la frase de la banda en su `aria-describedby`. Los desplegables y las casillas no se apagan: no cambian y lo dicen;
  - el editor de texto, sin botones (`contenteditable="false"`, `aria-readonly`, enfocable);
  - la pestaña «Ajustes finos» enseña las cifras, sin − ni + ni ✕ ni «Restablecer»;
  - en Ajustes de la página, sin «Cambiar de servicio»;
  - la nota «Puedes cambiar de pestaña, de sección y de idioma para mirar. Para editar, «Editar yo» arriba.» al pie del formulario;
- **se puede mirar**: elegir sección (lista o vista previa), las pestañas, el idioma de «Editando en» y el dispositivo de la vista previa;
- **se pone al día sola cada 10 s** con lo que guarda la otra persona (una lectura de la página o del bloque, sin «Cargando» y sin mover la sección, la pestaña ni el foco).

**«Editar yo»** (T3.1 y T3.2):
- la confirmación «¿Editar «Stands» tú?» (`Modal`, reglas B.2): subtítulo «Mireia la está editando desde las 10:42.», los tres puntos del boceto, **foco en Cancelar**, Tab dentro, Escape y el fondo la cierran y el foco vuelve a «Editar yo»; el botón de confirmar es negro (no se pierde nada). En el móvil, a pantalla entera, con «Editar yo» y Cancelar a lo ancho abajo;
- después, la banda dice «Guardando lo que Mireia tenía a medias… Enseguida podrás editar.» (`role="status"`), con el botón en gris y un círculo que gira (`aria-disabled`, descrito por la frase);
- cuando el turno llega: la página se vuelve a leer y abajo sale «Ahora editas tú «Stands».» (`role="status"`, se va a los 10 s).

**Quien pierde el turno** (T3.3 y T4): ve `pedido` en su señal, **guarda lo pendiente** (`edicion.ya()`, como mucho 10 s), **suelta el turno** (`turno.soltar()`: `DELETE`, que lo pasa a quien lo pidió) y su historial de deshacer se vacía. Encima de la banda le sale «Silvana ha tomado el turno. Lo tuyo ya está guardado.» (`role="alert"`, con «Entendido», que lleva el foco a la banda). Si algo no se pudo guardar: «… Lo último que cambiaste no se ha podido guardar.». Su pantalla pasa a solo lectura; si el foco estaba en un campo, no se mueve; si estaba en algo que desaparece, va a la banda. Desde que ve la petición, ya no deja cambiar nada.

**Otros casos** (T3.4):
- **otra pestaña de la misma persona**: «Ya estás editando «Stands» en otra pestaña, desde las 10:42. Aquí solo puedes mirarla.» con **«Editar aquí»**, sin confirmación. A la otra pestaña: «Has pasado a editar «Stands» en otra pestaña. Lo de aquí ya está guardado.»;
- **el turno queda libre** (la otra cierra el editor o la pestaña): lo coge sola quien mira, en su siguiente señal, con la banda verde «Mireia ha cerrado «Stands». Ahora editas tú.» (`role="status"`, 10 s). Con la misma persona: «Has cerrado «Stands» en la otra pestaña. Ahora editas aquí.»;
- **si su ordenador no contesta**, quien ha pedido el turno vuelve a pedirlo cada segundo y la API lo pasa a los 15 s;
- **bloques globales, Menú y pie**: lo mismo en el editor de bloques.

**Lector de pantalla**: al pasar a solo lectura se oye «Solo lectura. Mireia está editando «Stands» desde las 10:42.». Escribir, borrar, pegar, cortar, soltar, arrastrar, Ctrl+Z/Mayús+Z/Y y los atajos de formato no hacen nada y se oye **una sola vez** «Solo lectura: Mireia está editando «Stands».» (otra vez solo tras 10 s sin intentos). Copiar, seleccionar todo, Tab y las flechas siguen.

**En solo lectura no se intenta guardar nada**: `useEdicion` queda bloqueado (`edicion.bloquear`), así que no hay ningún 409 en la consola. Si aun así llega un 409 `sin_turno` (escribir en el primer instante, antes de la primera señal), el editor pregunta enseguida quién tiene el turno y pasa a solo lectura.

## Cómo está hecho
| Archivo | Qué |
|---|---|
| `src/admin/componentes/SoloLectura.jsx` (nuevo) | `<SoloLectura>`: el contexto (`useSoloLectura`, `camposSoloLectura`), para los intentos en la fase de captura (`esIntento`), el aviso único, el anuncio al abrir y el foco. Bloquea `useEdicion`. |
| `src/admin/componentes/Turno.jsx` | `useTurnoEditor` (estados, ceder, pedir, ponerse al día y los avisos), `BandaTurno`, la confirmación, `InsigniaSoloLectura` y `NotaSoloLectura`. `useTurno` se queda (sin nada visible). |
| `src/admin/turno.js` | `soltar()` (ceder sin cerrar el editor), el intervalo configurable y los textos en un solo sitio: `textosTurno`, `textoLibre`, `textoPerdido`, `horaDe`. |
| `src/admin/componentes/Edicion.jsx` | `bloquear(avisar)` y `todoGuardado()`. |
| `Formulario.jsx`, `EditorTexto.jsx`, `AjustesFinos.jsx`, `VistaEnVivo.jsx` | leen `useSoloLectura()`. |
| `src/admin/pantallas/EditorPagina.jsx` y `Bloques.jsx` | la banda, la insignia, la lista y la nota; `actualizar()` lee la página o el bloque sin «Cargando». |
| `src/admin/componentes/Iconos.jsx` | `candado` y `lapiz`. |
| `src/admin/admin.css` | la banda, los avisos, los campos de solo lectura y la confirmación; lo del móvil, repetido en su `@media` al final. |
| `src/admin/manual/apartados.js` | Dos personas a la vez (reescrito), Editor de página (insignia y la parte `#solo-lectura`), Bloques globales y Menú y pie. |

Los tiempos (señal 5 s, ponerse al día 10 s, volver a pedir 1 s, guardar antes de soltar 10 s) se pueden acortar en las pruebas con `tiemposTurno` en el contexto del panel.

**Cabecera del editor** (medida antes de poner la insignia): con «Solo lectura» no salen deshacer ni «Descartar cambios», así que es más corta que con el turno. Medida con Chrome: **en una fila a 1440, 1300, 1280 y 1100 px** (814 px de contenido en solo lectura; 944 px con el turno) y sin desbordar a 2560 ni a 390.

## Pruebas
- **`tests/web/turno-visible.test.jsx`** (33): dos «pestañas» (dos raíces de React) contra un servidor de mentira que lleva el turno como la API:
  - los textos (página, bloque, misma persona) y qué pulsaciones son un intento;
  - dos personas: la banda, la insignia, lo que se quita, los campos de solo lectura con la frase como descripción, el editor de texto sin botones;
  - **nada cambia**: escribir, Backspace, Ctrl+Z, Ctrl+Mayús+Z, Ctrl+Y, ⌘V, pegar, cortar, soltar y arrastrar quedan parados; copiar y Tab no; **un solo aviso**; **ninguna escritura** y la sección igual;
  - se puede mirar (sección, pestañas, Ajustes de la página, Móvil) y se pone al día sola;
  - «Editar yo»: **B.2** (foco en Cancelar, 6 Tab dentro, Mayús+Tab, Escape devuelve el foco), «Guardando…», **se guarda lo pendiente de Mireia**, el turno cambia, a ella le sale el aviso (y «Entendido» lleva el foco a la banda), su pantalla pasa a solo lectura y no vuelve a intentar guardar; Silvana ve lo de Mireia y guarda;
  - lo pendiente que no se puede guardar; un ordenador que no contesta (pasa a los 15 s);
  - otra pestaña («Editar aquí»), el turno libre (verde) y un bloque global;
  - el contraste (≥ 4,5:1, sin transparencias) y los 44 px de lo nuevo, y las reglas del móvil al final de `admin.css`;
  - el manual: los tres apartados lo cubren y sin tecnicismos.
- Las esperas van por tiempo (`Date.now`).

## Recorrido con Chrome sin pantalla, dos navegadores (no se entrega)
Con `npm run db:reset` y `npm run dev:cf`, dos contextos de Chrome: «Desarrollo» y `?identidad=2` («Segunda persona»):
1. Las dos identidades. Desarrollo abre Stands; Segunda persona la abre y ve la banda, las dos insignias, 0 asas, ojos y «⋯», sin deshacer ni «Ajustes finos», la nota y el título de solo lectura.
2. Escribe «xyz», Backspace, Ctrl+Z y Ctrl+V: el valor no cambia, **0 escrituras** y el anuncio «Solo lectura: Desarrollo está editando «Stands».». Elige la sección 3 y Diseño: sí.
3. Sin desbordar a 2560, 1300, 1280, 1100 y 390 px; la cabecera en una fila hasta 1100.
4. **Contraste real**: negrita de la banda 12,8:1, su texto 9,0:1, «Editar yo» 15,5:1, «Solo lectura» 8,7:1, la nota 10,3:1, la inicial 4,75:1, el verde 10,9:1, «Editar yo» mientras espera 9,1:1 y el aviso oscuro 17,5:1. «Editar yo» mide 44 px.
5. **«Editar yo»** con lo de Desarrollo a medias: foco en Cancelar, 10 Tab dentro, Escape devuelve el foco; al confirmar, «Guardando lo que Desarrollo tenía a medias…», «Ahora editas tú «Stands».», a Desarrollo «Segunda persona ha tomado el turno. Lo tuyo ya está guardado.» con su banda; en la base de datos, «Stands a medias»; Segunda persona guarda.
6. **Otra pestaña de Segunda persona**: «Ya estás editando… en otra pestaña», «Editar aquí» sin ventana, «Has pasado a editar…» en la primera; al cerrar la segunda, «Has cerrado «Stands» en la otra pestaña. Ahora editas aquí.».
7. **Cerrar la pestaña**: Desarrollo ve en verde «Segunda persona ha cerrado «Stands». Ahora editas tú.».
8. **Bloques**: Presupuesto y Menú principal, con su banda, la confirmación «¿Editar el bloque «…» tú?» y el aviso.
9. **Sin errores en la consola** ni respuestas ≥ 400 en ningún momento.

Salió y se corrigió con el recorrido y las capturas junto al boceto:
- la banda se quedaba con el foco (y su anillo) al abrir la página ya en solo lectura: ahora el foco solo va a la banda cuando se deja de editar;
- los campos de solo lectura parecían editables: ahora en gris claro, sin tirador, contador ni la ayuda de cómo escribir (como en T1);
- en el móvil, la confirmación separaba los puntos y estiraba «Editar yo»; y el aviso de quien pierde el turno va encima de la banda (T4), no flotando;
- «Editar yo» mientras se espera tenía la transparencia de los botones apagados (bajaba el contraste): ahora gris sin transparencia.

## Decisiones de esta parte (aprobadas por Adrián el 30/11, «todo aprobado»)
1. La pestaña «Ajustes finos» se queda para mirar las cifras (sin − ni + ni «Restablecer»); fuera el interruptor de la vista previa.
2. Quien pierde el turno se queda con el deshacer vacío.
3. Al coger el turno se vuelve a leer la página; mientras se mira, se pone al día sola cada 10 s.
4. Si lo pendiente no se pudo guardar: «… Lo último que cambiaste no se ha podido guardar.».
5. Desplegables y casillas enfocables, con `aria-readonly` y la frase como descripción; cualquier cambio se ignora.

Además, textos que el boceto no tenía (otra pestaña de la misma persona): «Ahora editas «Stands» en esta pestaña.», «Has pasado a editar «Stands» en otra pestaña. Lo de aquí ya está guardado.», «Has cerrado «Stands» en la otra pestaña. Ahora editas aquí.» y «Guardando lo que tenías a medias en la otra pestaña…».

## Cómo se prueba a mano
1. `npm run db:reset` y `npm run dev:cf`.
2. **Navegador 1** (Chrome): `http://localhost:8788/admin/`, Páginas › Stands. **Navegador 2** (ventana de incógnito, otro perfil o Edge): `http://localhost:8788/admin/?identidad=2`, Stands. Sale la banda: intenta escribir, pegar, arrastrar o Ctrl+Z (no cambia nada) y mira secciones, pestañas, idioma y Móvil.
3. Escribe en el navegador 1 y, enseguida, pulsa «Editar yo» en el 2 y confirma: «Guardando…», «Ahora editas tú»; en el 1, el aviso y la banda.
4. Abre Stands en otra pestaña del navegador 2: «Editar aquí».
5. Cierra la pestaña que edita: en unos 5 s, la otra lo dice en verde y ya edita.
6. Lo mismo en Bloques globales › Presupuesto y en Menú y pie.

# Turno de edición · Parte A: la API, la migración y el turno invisible (en local)

Fecha: 30/11/2026. Solo en local. Decisión 30 del documento de requisitos. Boceto aprobado: página «Turno de edición · boceto» del lienzo (tableros T1 a T4). Partes anteriores: `docs/fase4-parte2b.md` y `docs/fase3-parte1.md` (dos personas a la vez).

El turno de edición va en **dos partes**, porque no cabía con garantías en una sola conversación:
- **Parte A (esta):** la tabla, la API del turno y la exigencia en todas las rutas. También la parte del panel que no se ve (coger el turno, dar señal y soltarlo), las dos identidades en local y los dos arreglos de publicar.
- **Parte B (siguiente):** lo que se ve. Incluye la banda «Mireia está editando…», el solo lectura en los editores de página y de bloques, «Editar yo» con su confirmación y el aviso a quien pierde el turno. También el manual (Dos personas a la vez, Editor de página y Bloques globales), el recorrido con dos navegadores y las capturas junto al boceto.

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

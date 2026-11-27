# outstand-web

Web de Outstand (outstandesign.com). Todo en Cloudflare: Pages (web y funciones de la API), D1 (base de datos), R2 (imágenes) y Access (entrada al panel). React + Vite.

Documentación del proyecto (en el proyecto de Claude «purawebxpress»):
- `claude/outstand-requisitos.md`: contexto, decisiones y pendientes.
- `claude/outstand-especificacion-panel.md`: especificación técnica (v2, 27/11/2026).

En este repositorio: `docs/fase1-parte1.md`, `docs/fase1-parte2.md` y `docs/fase1-parte3.md` (qué se construyó y por qué, con la lista de rutas de la API y las pantallas del panel) y `docs/datos-iniciales.md` (qué páginas trae la base de datos local).

## Primera vez en un ordenador

```bash
npm ci                      # instala exactamente las versiones de package-lock.json
cp .dev.vars.example .dev.vars   # en Windows (PowerShell): copy .dev.vars.example .dev.vars
npm run db:reset            # crea la base de datos local y carga los datos iniciales
```

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Solo la web, con recarga al instante: http://localhost:5173 (sin base de datos ni API). |
| `npm run dev:cf` | Web **y** funciones de Cloudflare con la base de datos y el R2 locales: http://localhost:8788. **El panel, en http://localhost:8788/admin**. Para pararlo: Ctrl+C. |
| `npm test` | Pruebas automáticas (esquema, datos iniciales, URL, funciones, catálogo, saneador, API del panel, permisos, cliente de la API y formularios del panel). |
| `npm run comprobar:dist` | Genera `dist/` y comprueba que la web pública no lleva el código del panel ni ningún secreto. |
| `npm run verificar` | `npm test` y `npm run comprobar:dist` seguidos. |
| `npm run db:reset` | Borra la base de datos y el R2 locales y los vuelve a crear con los datos iniciales. **Antes, para `dev:cf`.** |
| `npm run db:resumen` | Muestra el árbol de páginas que hay en la base de datos local. |
| `npm run db:migrar` | Aplica las migraciones pendientes a la base de datos local. |
| `npm run db:datos` | Carga los datos iniciales que falten (no pisa lo que ya exista). |
| `npm run build` | Genera `dist/`. |

Todo lo de `db:` trabaja **solo en local** (carpeta `.wrangler/`, fuera de git). Nada de esto toca Cloudflare en Internet.

## Estructura

```
functions/            funciones de Cloudflare (API y /media/)
  api/admin/          API del panel: la puerta (_middleware.js) y sus rutas
migrations/           esquema de la base de datos D1
seed/                 datos iniciales: páginas del modelo, fotos provisionales y script de carga
scripts/              utilidades de la base de datos local
admin.html            página del panel (/admin), con noindex
src/admin/            el panel: se descarga aparte, con import() diferido
  api.js              cliente único de la API del panel
  formularios.js      formularios generados desde el catálogo
  pantallas/          una por pantalla
src/shared/           JavaScript puro que usan la web, el panel, la API y el build
  schemas/            catálogo de secciones (campos, opciones y valores por defecto)
  validate.js         validación de todo lo que se guarda
  sanitize.js         saneador de HTML (el mismo en navegador, API y build)
src/server/           solo para las funciones (no llega al navegador)
  admin/              rutas de la API del panel
tests/                pruebas automáticas (se ejecutan en el mismo motor que Cloudflare)
public/_routes.json   solo /api y /media pasan por las funciones; el resto es estático
public/_redirects     /admin/* sirve el panel
scripts/comprobar-dist.mjs   comprobación de dist/ (sin panel en la web pública, sin secretos)
```

## Secretos

`.dev.vars` (copia de `.dev.vars.example`) guarda las variables de local y **nunca se sube a git**. En pruebas y producción, los secretos van en Cloudflare (Pages → Ajustes → Variables y secretos).

## Estado

Fase 1 terminada (solo local): base de datos, datos iniciales, API del panel (`/api/admin/*`) con las reglas de seguridad del §13.3 y **el esqueleto del panel en `/admin`** con todas las pantallas del §3. Lo que depende de fases posteriores aparece marcado como «Llega en la fase X». La web pública sigue siendo la página provisional «Hola» hasta la fase 2. Toda la web lleva `noindex` hasta el lanzamiento.

Para abrir el panel en local: `npm run dev:cf` y http://localhost:8788/admin (se entra directamente con la identidad de desarrollo de `.dev.vars`).

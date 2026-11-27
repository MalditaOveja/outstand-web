# outstand-web

Web de Outstand (outstandesign.com). Todo en Cloudflare: Pages (web y funciones de la API), D1 (base de datos), R2 (imágenes) y Access (entrada al panel). React + Vite.

Documentación del proyecto (en el proyecto de Claude «purawebxpress»):
- `claude/outstand-requisitos.md`: contexto, decisiones y pendientes.
- `claude/outstand-especificacion-panel.md`: especificación técnica (v2, 27/11/2026).
- `claude/outstand-fase0-guia.md`: guía de la fase actual.

## Comandos

```bash
npm ci          # instala exactamente las versiones de package-lock.json
npm run dev     # web en local: http://localhost:5173
npm run build   # genera dist/
npm run preview # sirve dist/ en local: http://localhost:4173
```

## Estado

Fase 0 (solo en local): página provisional «Hola». El despliegue en la cuenta de Cloudflare de Outstand llega en la fase 5.
Toda la web lleva `noindex` (ver `public/_headers`) hasta el lanzamiento.

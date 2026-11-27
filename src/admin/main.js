// Arranque del panel (/admin). Este archivo es diminuto a propósito: el código
// del panel (React, pantallas, formularios) se descarga con import() diferido
// solo aquí, en /admin. La web pública (index.html) no lo carga nunca
// (anexo 02, B.2; lo comprueba scripts/comprobar-dist.mjs).
const raiz = document.getElementById('panel')

import('./App.jsx')
  .then(({ montar }) => montar(raiz))
  .catch((e) => {
    console.error('[panel] no se pudo cargar:', e)
    raiz.textContent = 'No se pudo cargar el panel. Comprueba la conexión y recarga la página.'
  })

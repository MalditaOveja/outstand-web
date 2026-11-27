// Textos de relleno de las 4 páginas legales (la migración ya crea las filas con
// su título y dirección). Llevan los marcadores de §3.12 para que se vea dónde
// irán los datos automáticos. Los textos definitivos los revisa Outstand o su
// asesor: no se redactan aquí como consejo jurídico.
import { lorem } from './ayuda.js'

const cuerpo = (extra = '') =>
  ({ es: `<p>${lorem(2)}</p><h2>Lorem ipsum</h2><p>{{titulares}}</p><p>${lorem(3)}</p>${extra}<p>Última actualización: {{fecha_actualizacion}}</p>` })

export const LEGAL = {
  aviso_legal: cuerpo(),
  privacidad: cuerpo('<p>Contacto: {{correo}}</p>'),
  cookies: cuerpo('{{tabla_cookies}}'),
  accesibilidad: cuerpo(),
}

// Titulares: NO se cargan aquí. Sus nombres, NIF y domicilios se introducen en
// el panel (pantalla Legal), nunca en el código.

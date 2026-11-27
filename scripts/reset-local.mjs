// Borra la base de datos y el R2 LOCALES (carpetas .wrangler/state/v3/d1 y r2).
// Lo usa `npm run db:reset`, que después vuelve a crear el esquema y los datos iniciales.
// No toca nada de Cloudflare en Internet: solo archivos de tu ordenador.
import { rmSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const estado = fileURLToPath(new URL('../.wrangler/state/v3/', import.meta.url))

for (const carpeta of ['d1', 'r2']) {
  const ruta = `${estado}${carpeta}`
  if (!existsSync(ruta)) continue
  try {
    rmSync(ruta, { recursive: true, force: true })
  } catch (error) {
    console.error(`\n✖ No se pudo borrar ${ruta}.`)
    console.error('  ¿Está en marcha «npm run dev:cf»? Páralo con Ctrl+C y vuelve a intentarlo.\n')
    console.error(' ', error.message)
    process.exit(1)
  }
}
console.log('✔ Base de datos y R2 locales borrados.')

// Carga los datos iniciales en la base de datos y el R2 LOCALES (carpeta .wrangler/).
// Uso: npm run db:datos   (o npm run db:reset para empezar de cero)
//
// - Solo funciona en local (ENVIRONMENT=local en .dev.vars).
// - No pisa nada: si un dato ya existe, se deja como está.
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { getPlatformProxy } from 'wrangler'
import { construirSentencias, archivosMedios, resumenDatos } from './construir.js'

const raiz = fileURLToPath(new URL('..', import.meta.url))
const carpetaMedios = fileURLToPath(new URL('./medios/', import.meta.url))

function salir(mensaje) {
  console.error(`\n✖ ${mensaje}\n`)
  process.exit(1)
}

if (!existsSync(new URL('../.dev.vars', import.meta.url))) {
  salir('Falta el archivo .dev.vars. Copia .dev.vars.example con el nombre .dev.vars y vuelve a intentarlo.')
}

const { env, dispose } = await getPlatformProxy({ configPath: `${raiz}wrangler.toml`, persist: true })

try {
  if (env.ENVIRONMENT !== 'local') {
    salir(`Este script solo funciona en local, y ENVIRONMENT vale «${env.ENVIRONMENT ?? '(vacío)'}». Revisa .dev.vars.`)
  }

  const tabla = await env.DB.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pages'`).first()
  if (!tabla) salir('La base de datos local está vacía. Ejecuta antes: npm run db:migrar')

  // Base de datos: todo en un solo lote (o entra todo o no entra nada)
  const sentencias = construirSentencias({
    devAdmin: env.DEV_ADMIN_EMAIL ? { email: env.DEV_ADMIN_EMAIL, name: env.DEV_ADMIN_NAME ?? '' } : undefined,
    devAdmin2: env.DEV_ADMIN_2_EMAIL ? { email: env.DEV_ADMIN_2_EMAIL, name: env.DEV_ADMIN_2_NAME ?? '' } : undefined,
  })
  await env.DB.batch(sentencias.map(({ sql, params }) => env.DB.prepare(sql).bind(...params)))

  // Imágenes: solo las que aún no están en el R2 local
  let subidas = 0
  for (const { key, file, contentType } of archivosMedios()) {
    if (await env.MEDIA.head(key)) continue
    const datos = await readFile(`${carpetaMedios}${file}`)
    await env.MEDIA.put(key, datos, { httpMetadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' } })
    subidas++
  }

  const n = resumenDatos()
  const cuenta = async (t) => (await env.DB.prepare(`SELECT count(*) AS n FROM ${t}`).first()).n
  console.log('\n✔ Datos iniciales cargados en local.')
  console.log(`  Páginas en la base de datos:   ${await cuenta('pages')} (de los datos iniciales: ${n.paginas})`)
  console.log(`  Secciones:                     ${await cuenta('page_sections')}`)
  console.log(`  Bloques globales:              ${await cuenta('global_blocks')}`)
  console.log(`  Imágenes:                      ${await cuenta('media')} (${subidas} archivos subidos ahora al R2 local)`)
  console.log(`  Administradoras:               ${await cuenta('admins')}${env.DEV_ADMIN_EMAIL ? ` (incluida ${env.DEV_ADMIN_EMAIL}${env.DEV_ADMIN_2_EMAIL ? ` y ${env.DEV_ADMIN_2_EMAIL}` : ''})` : ''}\n`)
} catch (error) {
  console.error('\n✖ No se pudieron cargar los datos iniciales:\n ', error.message, '\n')
  process.exitCode = 1
} finally {
  await dispose()
}

// Pruebas automáticas. Se ejecutan dentro del mismo motor que usa Cloudflare
// (workerd), con una base de datos D1 y un R2 locales que se crean vacíos
// para cada prueba. No tocan los datos de .wrangler/ ni nada en Internet.
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import { cloudflareTest, readD1Migrations, buildPagesASSETSBinding } from '@cloudflare/vitest-plugin'

export default defineConfig(async () => {
  const migrations = await readD1Migrations('migrations')
  // Archivos estáticos de la web (necesario para probar funciones de Pages).
  const assets = await buildPagesASSETSBinding(fileURLToPath(new URL('./public', import.meta.url)))
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.toml' },
        miniflare: {
          serviceBindings: { ASSETS: assets },
          bindings: {
            TEST_MIGRATIONS: migrations,
            ENVIRONMENT: 'local',
            DEV_ADMIN_EMAIL: 'dev@outstand.local',
          },
        },
      }),
    ],
    test: {
      include: ['tests/**/*.test.js'],
      setupFiles: ['tests/ayuda/preparar-db.js'],
    },
  }
})

// Pruebas automáticas, en dos grupos («proyectos»):
//
//  - workers: dentro del mismo motor que usa Cloudflare (workerd), con una base
//    de datos D1 y un R2 locales que se crean vacíos para cada prueba. No tocan
//    los datos de .wrangler/ ni nada en Internet. Son todas las de tests/*.test.js.
//  - navegador: los componentes de la web (tests/web/*.test.jsx) en Node con un
//    navegador simulado (happy-dom): se dibujan con renderToString, como en el
//    build, y se arrancan con hydrateRoot, como en el navegador.
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import { cloudflareTest, readD1Migrations, buildPagesASSETSBinding } from '@cloudflare/vitest-plugin'

export default defineConfig(async () => {
  const migrations = await readD1Migrations('migrations')
  // Archivos estáticos de la web (necesario para probar funciones de Pages).
  const assets = await buildPagesASSETSBinding(fileURLToPath(new URL('./public', import.meta.url)))
  return {
    test: {
      projects: [
        {
          plugins: [
            cloudflareTest({
              wrangler: { configPath: './wrangler.toml' },
              miniflare: {
                serviceBindings: { ASSETS: assets },
                bindings: {
                  TEST_MIGRATIONS: migrations,
                  ENVIRONMENT: 'local',
                  DEV_ADMIN_EMAIL: 'dev@outstand.local',
                  // La segunda identidad de desarrollo solo existe en las pruebas que la ponen.
                  DEV_ADMIN_2_EMAIL: '',
                  // Las pruebas nunca avisan a nadie al publicar, aunque .dev.vars lo tenga.
                  DEPLOY_HOOK_URL: '',
                },
              },
            }),
          ],
          test: {
            name: 'workers',
            include: ['tests/*.test.js'],
            setupFiles: ['tests/ayuda/preparar-db.js'],
          },
        },
        {
          test: {
            name: 'navegador',
            include: ['tests/web/*.test.{js,jsx}'],
            // En Windows, con todas las pruebas a la vez, las del editor llegan a
            // tardar más de los 5 s por defecto (sin fallar nada de lo que comprueban).
            testTimeout: 30_000,
            environment: 'happy-dom',
            // El navegador simulado no descarga nada (imágenes, estilos ni scripts).
            environmentOptions: {
              happyDOM: {
                url: 'http://localhost:8788/',
                settings: {
                  disableJavaScriptFileLoading: true,
                  disableCSSFileLoading: true,
                  disableIframePageLoading: true,
                  handleDisabledFileLoadingAsSuccess: true,
                  navigation: { disableMainFrameNavigation: true, disableChildFrameNavigation: true, disableChildPageNavigation: true },
                },
              },
            },
          },
        },
      ],
    },
  }
})

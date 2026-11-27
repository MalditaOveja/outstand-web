import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// Dos páginas de entrada:
//  - index.html: la web pública.
//  - admin.html: el panel (/admin). Su código va aparte y se carga con
//    import() diferido, así que el visitante de la web no lo descarga.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        web: fileURLToPath(new URL('./index.html', import.meta.url)),
        admin: fileURLToPath(new URL('./admin.html', import.meta.url)),
      },
    },
  },
})

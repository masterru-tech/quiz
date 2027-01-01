import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * База сборки.
 * По умолчанию — корень (`/`), чтобы `npm run dev` и `npm run preview` работали локально.
 * Для GitHub Pages база задаётся переменной окружения VITE_BASE:
 *   - репозиторий `familyquiz`  -> VITE_BASE=/familyquiz/
 *   - репозиторий `quiz`        -> VITE_BASE=/quiz/
 * В workflow `.github/workflows/deploy.yml` значение вычисляется автоматически
 * из имени репозитория: VITE_BASE=/${{ github.event.repository.name }}/
 */
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2020',
  },
  server: { host: '0.0.0.0', port: 5173, strictPort: false },
  preview: { host: '0.0.0.0', port: 4173, strictPort: false },
})

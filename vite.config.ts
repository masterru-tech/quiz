import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * База сборки.
 *
 * Требование ТЗ — публикация как `https://<user>.github.io/familyquiz/`,
 * поэтому **сборка** (`vite build`) по умолчанию идёт с `base: '/familyquiz/'`.
 * Переменная окружения `VITE_BASE` позволяет переопределить базовый путь
 * (например, `VITE_BASE=/quiz/` для репозитория с другим именем — workflow
 * деплоя вычисляет его автоматически из `github.event.repository.name`).
 *
 * В режиме разработки (`vite dev`) база — `/`, чтобы localhost:5173 открывался
 * без префикса.
 */
const isBuild = process.env.NODE_ENV === 'production' || process.argv.includes('build')

export default defineConfig({
  base: process.env.VITE_BASE ?? (isBuild ? '/familyquiz/' : '/'),
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2020',
  },
  server: { host: '0.0.0.0', port: 5173, strictPort: false, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 4173, strictPort: false, allowedHosts: true },
})

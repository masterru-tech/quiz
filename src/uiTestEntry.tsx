/** Точка входа для интерактивного теста в jsdom (см. tests/ui.test.mjs). */
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

export function mount(container: HTMLElement) {
  const root = createRoot(container)
  root.render(<App />)
  return root
}

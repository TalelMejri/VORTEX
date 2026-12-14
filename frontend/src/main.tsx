import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import '@/lib/i18n'
import { startLive } from '@/lib/live'
import '@/styles/index.css'

const render = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )

// Charts and 3D labels measure text once, so the local fonts are loaded before the first draw.
const sample = document.documentElement.lang === 'ar' ? 'تونس' : 'VORTEX'
const fonts = ["400 12px 'Inter Variable'", "800 12px 'Archivo Variable'", "400 12px 'IBM Plex Sans Arabic'", "600 12px 'Caveat'", "500 12px 'IBM Plex Mono'"].map((font) => document.fonts.load(font, sample))
void Promise.race([Promise.allSettled(fonts), new Promise((resolve) => setTimeout(resolve, 800))]).then(startLive)
  .then(render)

import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import '@fontsource-variable/sora'
import './styles.css'
import { INK, contrast, css, hex, lch, lin, roomAt, textOn } from './styles/palette'
import { useStore } from './store/useStore'
import './lib/meta'
import './lib/analytics'

if (import.meta.env.DEV) import('./data/check')

const root = document.documentElement.style
for (const [k, v] of Object.entries(css)) root.setProperty(k, v)
// UI chrome takes the room colour: the same OKLCH crossfade as the 3D lights, driven by scroll progress.
let prev = ''
const paint = (p: number) => {
  const { room, accent } = roomAt(p)
  const r = hex(room), a = hex(accent)
  if (r + a === prev) return
  prev = r + a
  const fg = textOn(room)
  const ok = contrast(lin(lch(fg)), lin(room)) >= 4.5
  root.setProperty('--room', r)
  root.setProperty('--room-ink', fg)
  root.setProperty('--room-fg', fg)
  root.setProperty('--dim', fg === INK ? '0.7' : '0.8') // hint, meter, ticker: Ink 70% on light rooms, Paper 80% on deep ones
  root.setProperty('--room-back', ok ? 'transparent' : fg === INK ? 'rgb(247 245 240 / 0.12)' : 'rgb(20 20 26 / 0.12)') // 12% backing when < 4.5:1
  root.setProperty('--accent', a)
  root.setProperty('--accent-ink', textOn(accent))
}
paint(0)
useStore.subscribe((s) => paint(s.progress))

// A deploy while the tab is open leaves it asking for chunks that are gone: reload once into the new build
// (the flag stops a loop if the chunk is missing for some other reason; the boundary below then shows a way out).
const reloadOnce = () => {
  if (sessionStorage.getItem('chunk-reload')) return false
  sessionStorage.setItem('chunk-reload', '1')
  location.reload()
  return true
}
addEventListener('vite:preloadError', (e) => reloadOnce() && e.preventDefault())
addEventListener('load', () => setTimeout(() => sessionStorage.removeItem('chunk-reload'), 10000))

class AppBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(e: Error) {
    if (/dynamically imported module|Importing a module script failed|error loading dynamically/i.test(e.message)) reloadOnce()
  }
  render() {
    return this.state.failed ? (
      <div className="crash" role="alert">
        <p>Something moved.</p>
        <button onClick={() => location.reload()}>Reload</button>
      </div>
    ) : this.props.children
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppBoundary>
      <App />
    </AppBoundary>
  </StrictMode>,
)

import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import '@fontsource-variable/archivo/standard.css' // weight + width axes
import './styles.css'
import { css, hex, roomAt, textOn } from './styles/palette'
import { useStore } from './store/useStore'
import './lib/meta'
import './lib/analytics'

if (import.meta.env.DEV) import('./data/check')

const root = document.documentElement.style
for (const [k, v] of Object.entries(css)) root.setProperty(k, v)
// The nav's active tab takes the room's pigment, crossfading with the walls.
let prev = ''
const paint = (p: number) => {
  const { room } = roomAt(p)
  const r = hex(room)
  if (r === prev) return
  prev = r
  root.setProperty('--room', r)
  root.setProperty('--room-ink', textOn(room))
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

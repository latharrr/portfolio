import { chrome, contact, stations } from '../data/content'
import { ticker } from '../data/projects'
import { useStore } from '../store/useStore'
import { backToTop, scrollToStation } from '../lib/lenis'
import { useClock } from './useClock'
import { canMotion } from '../lib/device'

const WORK = stations.findIndex((s) => s.id === 'work')

// Stored, and it overrides the OS setting (lib/device.ts). On: the static page, live.
// shortcut: off reloads, because the loader and the scene boot from scratch; a live re-entry path would need the boot sequence re-run.
export function toggleMotion() {
  const on = !useStore.getState().lite
  try {
    localStorage.setItem('reduce-motion', on ? '1' : '0')
  } catch {
    // private mode: the choice lasts this visit only
  }
  if (on) useStore.setState({ lite: true })
  else location.reload()
}

function Motion() {
  const lite = useStore((s) => s.lite)
  return canMotion && <button className="foot-motion" aria-pressed={lite} onClick={toggleMotion}>Reduce motion</button>
}

function Clock() {
  return <time className="clock">{chrome.place}_{useClock()}</time>
}

export function BottomBar() {
  const entered = useStore((s) => s.entered)
  const atStart = useStore((s) => s.progress < 0.02)
  const atEnd = useStore((s) => s.progress >= 0.97)
  const aerial = useStore((s) => s.aerial)
  const lite = useStore((s) => s.lite)
  return (
    <footer className="foot chrome-fade" data-on={entered || undefined} data-aerial={aerial || undefined}>
      <Clock />
      <p className="hint" data-on={atStart || undefined} aria-hidden>
        {chrome.hint} <span>↓</span>
      </p>
      {!lite && <div className="ticker">
        <div>
          <div className="ticker-track"><span>{ticker}&nbsp;</span><span aria-hidden>{ticker}&nbsp;</span></div>
        </div>
      </div>}
      <p className="foot-right">
        {chrome.year}
        <Motion />
        {atEnd
          ? <a href="#top" onClick={(e) => (e.preventDefault(), backToTop())}>{contact.top}</a>
          : <a href="#work" onClick={(e) => (e.preventDefault(), scrollToStation(WORK))}>{chrome.skip}</a>}
      </p>
    </footer>
  )
}

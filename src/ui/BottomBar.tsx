import { chrome, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { scrollToStation } from '../lib/lenis'
import { useClock } from './useClock'

const WORK = stations.findIndex((s) => s.id === 'work')

function Clock() {
  return <time className="clock">{chrome.place}_{useClock()}</time>
}

export function BottomBar() {
  const entered = useStore((s) => s.entered)
  const atStart = useStore((s) => s.progress < 0.02)
  return (
    <footer className="foot chrome-fade" data-on={entered || undefined}>
      <Clock />
      <p className="hint" data-on={atStart || undefined} aria-hidden>
        {chrome.hint} <span>↓</span>
      </p>
      <p className="foot-right">
        {chrome.year}
        <a href="#work" onClick={(e) => (e.preventDefault(), scrollToStation(WORK))}>{chrome.skip}</a>
      </p>
    </footer>
  )
}

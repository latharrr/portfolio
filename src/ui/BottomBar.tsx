import { chrome, contact, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { backToTop, scrollToStation } from '../lib/lenis'
import { useClock } from './useClock'

const WORK = stations.findIndex((s) => s.id === 'work')

function Clock() {
  return <time className="clock">{chrome.place}_{useClock()}</time>
}

export function BottomBar() {
  const entered = useStore((s) => s.entered)
  const atStart = useStore((s) => s.progress < 0.02)
  const atEnd = useStore((s) => s.progress >= 0.97)
  return (
    <footer className="foot chrome-fade" data-on={entered || undefined} data-end={atEnd || undefined}>
      <Clock />
      <p className="hint" data-on={atStart || undefined} aria-hidden>
        {chrome.hint} <span>↓</span>
      </p>
      {atEnd ? (
        <p className="foot-right">
          {contact.credit} ·<a href="#top" onClick={(e) => (e.preventDefault(), backToTop())}>{contact.top}</a>
        </p>
      ) : (
        <p className="foot-right">
          {chrome.year}
          <a href="#work" onClick={(e) => (e.preventDefault(), scrollToStation(WORK))}>{chrome.skip}</a>
        </p>
      )}
    </footer>
  )
}

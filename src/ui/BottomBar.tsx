import { chrome, contact, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { backToTop, scrollToStation } from '../lib/lenis'
import { canMotion, finePointer, isMobile, wantsRead } from '../lib/device'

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
  else if (wantsRead) location.assign(location.pathname) // drop ?view=read, or it would open the plain page again
  else location.reload()
}

function Motion() {
  const lite = useStore((s) => s.lite)
  return canMotion && <button className="foot-motion" aria-pressed={lite} onClick={toggleMotion}>Reduce motion</button>
}

export function BottomBar() {
  const entered = useStore((s) => s.entered)
  const atStart = useStore((s) => s.progress < 0.02)
  const atEnd = useStore((s) => s.progress >= 0.97)
  const past = useStore((s) => s.progress >= stations[WORK].start) // nothing left to skip to
  const aerial = useStore((s) => s.aerial)
  const rising = useStore((s) => s.rising)
  const caught = useStore((s) => s.caught)
  const lite = useStore((s) => s.lite)
  const quiet = useStore((s) => s.played && !s.sound && s.activeStation !== 4 && s.progress < 0.97) // WORK's pill has this spot
  return (
    <footer className="foot chrome-fade" data-on={entered || undefined} data-aerial={aerial || undefined}>
      <p className="hint" data-on={(atStart && !quiet) || undefined} aria-hidden>
        {finePointer ? chrome.hint : chrome.hintTouch} <span>↓</span>
      </p>
      {/* phones: the first screen looks complete, so this says there is more below; a tap starts the walk too */}
      {isMobile && !lite && atStart && <button className="swipe" onClick={() => scrollToStation(1)}><i aria-hidden />{chrome.swipe}</button>}
      {!lite && quiet && <button className="pill hear" onClick={() => useStore.getState().toggleSound()}>{chrome.hear}</button>}
      {!lite && atEnd && !rising && <p className="aim" aria-live="polite">{caught ? <><b key={caught}>{caught}</b> {chrome.caught}</> : chrome.aim}</p>}
      <p className="foot-right">
        <Motion />
        {past
          ? <a href="#top" onClick={(e) => (e.preventDefault(), backToTop())}>{contact.top}</a>
          : !(isMobile && !lite && atStart) && <a href="#work" onClick={(e) => (e.preventDefault(), scrollToStation(WORK))}>{chrome.skip}</a>}
      </p>
    </footer>
  )
}

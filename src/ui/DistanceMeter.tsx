import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { LINE_LENGTH_M, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { scrollToStation } from '../lib/lenis'
import { isMobile } from '../lib/device'

const TRACK = 240

// Right-edge meter (desktop) or a 2 px bar along the bottom (mobile), plus the 2 px progress line on top.
// Positions are written straight to the DOM from the ticker: scrolling never re-renders React.
export function DistanceMeter() {
  const active = useStore((s) => s.activeStation)
  const entered = useStore((s) => s.entered)
  const aerial = useStore((s) => s.aerial)
  const dot = useRef<HTMLDivElement>(null)
  const num = useRef<HTMLSpanElement>(null)
  const top = useRef<HTMLDivElement>(null)
  const fill = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let shown = useStore.getState().progress * LINE_LENGTH_M
    let last = -1
    const tick = (_t: number, dt: number) => {
      const p = useStore.getState().progress
      shown += (p * LINE_LENGTH_M - shown) * (1 - Math.exp(-dt / 90))
      const m = Math.round(shown)
      if (m !== last && num.current) num.current.textContent = String((last = m)).padStart(3, '0')
      if (dot.current) dot.current.style.transform = `translate3d(0, ${(p * TRACK).toFixed(2)}px, 0)`
      for (const el of [top.current, fill.current]) if (el) el.style.transform = `scaleX(${p.toFixed(4)})`
    }
    gsap.ticker.add(tick)
    return () => gsap.ticker.remove(tick)
  }, [])

  return (
    <div className="chrome-fade" data-on={entered || undefined} aria-hidden>
      <div className="progress" ref={top} />
      {isMobile ? (
        <div className="meter-h"><div ref={fill} /></div>
      ) : (
        <div className="meter" data-soft={active === 4 || undefined}>
          <div className="meter-track">
            {stations.map((s, i) => (
              <button key={s.id} className="meter-tick" style={{ top: s.start * TRACK }} data-label={s.label}
                tabIndex={-1} onClick={() => scrollToStation(i)} />
            ))}
            <div className="meter-dot" ref={dot}>
              <span className="meter-label"><span hidden={aerial}>{stations[active].label.toUpperCase()} · <span ref={num}>000</span> / {LINE_LENGTH_M} m</span>{aerial && 'END'}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

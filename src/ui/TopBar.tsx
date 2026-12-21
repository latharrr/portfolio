import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { chrome, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { lenis, scrollToStation } from '../lib/lenis'
import { isMobile } from '../lib/device'
import { prefersReducedMotion } from '../lib/useReducedMotion'
import '../lib/sound' // drone + UI one-shots follow the store
import { useScramble } from './Scramble'

const reduced = prefersReducedMotion()

// Label that scrambles for 250 ms each time `play` changes (hover, menu open). Screen readers get the plain label (sr-only).
function Scrambled({ text, play, ms = 250 }: { text: string; play: number; ms?: number }) {
  const out = useScramble(text, play && !reduced ? 'in' : 'static', ms, Math.min(25, ms / text.length / 1.5), play)
  return <><span className="sr-only">{' ' + text}</span><span className="scr" style={{ width: `calc(${text.length} * (1ch + 0.08em))` }} aria-hidden>{out}</span></>
}

function go(e: React.MouseEvent, i: number) {
  e.preventDefault()
  scrollToStation(i)
}

function NavItem({ i, active, el }: { i: number; active: boolean; el: (a: HTMLAnchorElement | null) => void }) {
  const s = stations[i]
  const [play, setPlay] = useState(0)
  return (
    <a ref={el} href={`#${s.id}`} aria-current={active ? 'location' : undefined}
      onPointerEnter={() => setPlay((n) => n + 1)} onClick={(e) => go(e, i)}>
      <span className="n">{s.n}</span>
      <Scrambled text={s.label} play={play} />
    </a>
  )
}

// White pill behind the active item: two round caps + a 100 px body stretched by scaleX, so the slide is transform-only
// (a 1 px body rounds to 2 device px at DPR 1.5 and overshoots the cap).
function useActivePill(active: number) {
  const links = useRef<(HTMLAnchorElement | null)[]>([])
  const parts = useRef<HTMLSpanElement[]>([])
  const placed = useRef(false)
  useLayoutEffect(() => {
    const place = (instant: boolean) => {
      const a = links.current[active]
      if (!a) return
      const [l, body, r] = parts.current
      const x = a.offsetLeft
      const w = a.offsetWidth
      const h = a.offsetHeight
      const v = { duration: instant || reduced ? 0 : 0.5, ease: 'expo.out', overwrite: true }
      gsap.to(l, { x, ...v })
      gsap.to(r, { x: x + w - h, ...v })
      gsap.to(body, { x: x + h / 2, scaleX: Math.max(w - h, 0) / 100, ...v })
    }
    if (isMobile) return
    place(!placed.current)
    placed.current = true
    // fonts landing or a resize change the item widths: snap without animating
    const ro = new ResizeObserver(() => place(true))
    ro.observe(links.current[0]!.parentElement!)
    return () => ro.disconnect()
  }, [active])
  return { links, parts }
}

// speaker: waves when on, a cross when off
const Speaker = ({ on }: { on: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M2 6v4h2.5L8 13V3L4.5 6z" fill="currentColor" />
    <path d={on ? 'M10.5 6a3 3 0 0 1 0 4M12.5 4a6 6 0 0 1 0 8' : 'M11 6.2l3.6 3.6M14.6 6.2L11 9.8'} />
  </svg>
)

function Mark() {
  return (
    <svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <path d="M3 1H1v10h2M15 1h2v10h-2M7 3v6M11 3v6" />
    </svg>
  )
}

function MobileMenu({ onClose }: { onClose: () => void }) {
  const first = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    lenis.stop()
    first.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => (lenis.start(), removeEventListener('keydown', onKey))
  }, [onClose])
  return (
    <div className="menu" id="menu" role="dialog" aria-modal="true" aria-label="Stations">
      <nav>
        {stations.map((s, i) => (
          <a key={s.id} ref={i ? undefined : first} href={`#${s.id}`}
            onClick={(e) => (lenis.start(), go(e, i), onClose())}>
            <span className="n">{s.n}</span>
            <Scrambled text={s.label} play={1} ms={500} />
          </a>
        ))}
      </nav>
    </div>
  )
}

// "Open to roles" walks to CONTACT; for someone already there it points at the email button instead.
function hire(e: React.MouseEvent) {
  go(e, stations.length - 1)
  const { activeStation, aerial, lite } = useStore.getState()
  if (!lite && activeStation !== stations.length - 1) return
  const el = document.querySelector<HTMLElement>(aerial ? '.end .cta' : '#contact .cta')
  el?.focus({ preventScroll: true })
  if (!reduced && !lite) el?.animate([{ scale: 1 }, { scale: 1.06 }, { scale: 1 }], { duration: 600, easing: 'ease-in-out' })
}

export function TopBar() {
  const active = useStore((s) => s.navTarget ?? s.activeStation)
  const sound = useStore((s) => s.sound)
  const entered = useStore((s) => s.entered)
  const toggleSound = useStore((s) => s.toggleSound)
  const [menu, setMenu] = useState(false)
  const close = useCallback(() => setMenu(false), [])
  const bar = useRef<HTMLElement>(null)
  const { links, parts } = useActivePill(active)

  // slide down after the loader hands off
  useLayoutEffect(() => {
    if (!entered || reduced) return
    const tw = gsap.from(bar.current!.children, { y: -20, opacity: 0, duration: 0.9, stagger: 0.03, ease: 'expo.out' })
    return () => void tw.revert()
  }, [entered])

  return (
    <header ref={bar} className="bar" style={{ visibility: entered ? undefined : 'hidden' }}>
      <a className="pill name" href="#home" onClick={(e) => go(e, 0)}>
        <Mark />
        {chrome.name}
      </a>
      {isMobile ? (
        <button className="pill" aria-expanded={menu} aria-controls="menu" onClick={() => setMenu((m) => !m)}>
          {menu ? chrome.close : chrome.menu}
        </button>
      ) : (
        <nav className="pill nav" aria-label="Stations">
          <span className="nav-pills" aria-hidden>
            {['l', 'b', 'r'].map((k, i) => (
              <span key={k} className={`nav-pill ${k}`} ref={(el) => void (el && (parts.current[i] = el))} />
            ))}
          </span>
          {stations.map((s, i) => (
            <NavItem key={s.id} i={i} active={i === active} el={(a) => void (links.current[i] = a)} />
          ))}
        </nav>
      )}
      {!isMobile && (
        <div className="bar-right">
          <button className="pill sound" aria-label={sound ? chrome.soundOn : chrome.soundOff} onClick={toggleSound} title={sound ? chrome.soundOn : chrome.soundOff}>
            <Speaker on={sound} />
          </button>
          <a className="pill status" href="#contact" onClick={hire} title={chrome.status}>
            <i className="dot" aria-hidden />
            <span className="roll"><span>{chrome.status}</span></span>
          </a>
        </div>
      )}
      {menu && <MobileMenu onClose={close} />}
    </header>
  )
}

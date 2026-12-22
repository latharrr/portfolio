import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { chrome, quick, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { lenis, scrollToStation } from '../lib/lenis'
import { canMotion, isMobile } from '../lib/device'
import { toggleMotion } from './BottomBar'
import { prefersReducedMotion } from '../lib/useReducedMotion'
import '../lib/sound' // music and taps follow the store

const reduced = prefersReducedMotion()

function go(e: React.MouseEvent, i: number) {
  e.preventDefault()
  scrollToStation(i)
}

function NavItem({ i, active, el }: { i: number; active: boolean; el: (a: HTMLAnchorElement | null) => void }) {
  const s = stations[i]
  return (
    <a ref={el} href={`#${s.id}`} aria-current={active ? 'location' : undefined} onClick={(e) => go(e, i)}>
      {s.label}
    </a>
  )
}

// The tab behind the active item slides and stretches to the next one.
function useActiveTab(active: number) {
  const links = useRef<(HTMLAnchorElement | null)[]>([])
  const tab = useRef<HTMLSpanElement>(null)
  const placed = useRef(false)
  useLayoutEffect(() => {
    if (isMobile) return
    const place = (instant: boolean) => {
      const a = links.current[active]
      if (a) gsap.to(tab.current, { x: a.offsetLeft, width: a.offsetWidth, duration: instant || reduced ? 0 : 0.5, ease: 'expo.out', overwrite: true })
    }
    place(!placed.current)
    placed.current = true
    // fonts landing or a resize change the item widths: snap without animating
    const ro = new ResizeObserver(() => place(true))
    ro.observe(links.current[0]!.parentElement!)
    return () => ro.disconnect()
  }, [active])
  return { links, tab }
}

// speaker: waves when on, a cross when off
const Speaker = ({ on }: { on: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M2 6v4h2.5L8 13V3L4.5 6z" fill="currentColor" />
    <path d={on ? 'M10.5 6a3 3 0 0 1 0 4M12.5 4a6 6 0 0 1 0 8' : 'M11 6.2l3.6 3.6M14.6 6.2L11 9.8'} />
  </svg>
)

// The plain page leads with the work, so its links follow that order.
const WALK = stations.map((_, i) => i), READ = [0, 4, 1, 2, 3, 5]

function MobileMenu({ onClose }: { onClose: () => void }) {
  const first = useRef<HTMLAnchorElement>(null)
  const lite = useStore((s) => s.lite)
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
        {(lite ? READ : WALK).map((i) => (
          <a key={i} ref={i ? undefined : first} href={`#${stations[i].id}`}
            onClick={(e) => (lenis.start(), go(e, i), onClose())}>
            {stations[i].label}
          </a>
        ))}
        <p className="menu-more">
          {canMotion && <button className="pill go" onClick={() => (lenis.start(), onClose(), toggleMotion())}>{lite ? quick.short : quick.open}</button>}
          <a className="pill" href="/resume" target="_blank" rel="noopener">Resume</a>
        </p>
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
  const lite = useStore((s) => s.lite)
  const entered = useStore((s) => s.entered)
  const toggleSound = useStore((s) => s.toggleSound)
  const [menu, setMenu] = useState(false)
  const close = useCallback(() => setMenu(false), [])
  const bar = useRef<HTMLElement>(null)
  const { links, tab } = useActiveTab(active)

  // slide down after the loader hands off
  useLayoutEffect(() => {
    if (!entered || reduced) return
    const tw = gsap.from(bar.current!.children, { y: -20, opacity: 0, duration: 0.9, stagger: 0.03, ease: 'expo.out' })
    return () => void tw.revert()
  }, [entered])

  return (
    <header ref={bar} className="bar" style={{ visibility: entered ? undefined : 'hidden' }}>
      <a className="pill name" href="#home" onClick={(e) => go(e, 0)}>
        {chrome.name}
      </a>
      {isMobile ? (
        <button className="pill" aria-expanded={menu} aria-controls="menu" onClick={() => setMenu((m) => !m)}>
          {menu ? chrome.close : chrome.menu}
        </button>
      ) : (
        <nav className="pill nav" aria-label="Stations">
          <span className="nav-tab" ref={tab} aria-hidden />
          {(lite ? READ : WALK).map((i) => (
            <NavItem key={i} i={i} active={i === active} el={(a) => void (links.current[i] = a)} />
          ))}
        </nav>
      )}
      {!isMobile && (
        <div className="bar-right">
          {!lite && <button className="pill sound" aria-label={sound ? chrome.soundOn : chrome.soundOff} onClick={toggleSound} title={sound ? chrome.soundOn : chrome.soundOff}>
            <Speaker on={sound} />
          </button>}
          {canMotion && <button className="pill read" onClick={toggleMotion}>{lite ? quick.short : quick.open}</button>}
          <a className="pill status" href="#contact" onClick={hire} title={chrome.status}>
            {chrome.status}
          </a>
        </div>
      )}
      {menu && <MobileMenu onClose={close} />}
    </header>
  )
}

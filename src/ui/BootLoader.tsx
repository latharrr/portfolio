import { useEffect, useRef, useState, type RefObject } from 'react'
import gsap from 'gsap'
import { boot } from '../data/content'
import { useStore } from '../store/useStore'
import { enterSite } from '../lib/lenis'
import { handoff, heroAnchor } from '../lib/handoff'
import { primeAudio } from '../lib/audio'
import { prefersReducedMotion } from '../lib/useReducedMotion'
import { useScramble } from './Scramble'
import { useClock } from './useClock'
import { track } from '@vercel/analytics'
import { ROOMS, hex } from '../styles/palette'

const SWATCH = ROOMS.map((r) => hex(r.room)) // the six rooms, in walking order: doubles as the palette preview

const TYPE_MS = 28
const LINE_MS = 180
const MIN_MS = 600
const SHORT_MS = 300 // return visit: ~400ms in all with the fade
const STALL_MS = 8000 // past this, a 3D asset that never settles (blocked, hung, slow link) no longer holds the visitor at the door
const HARD_MS = 12000 // past this the loader gives up on the 3D entirely: the plain page takes over (no frames needed) 
const TYPED_MS = boot.prompt.length * TYPE_MS

function seenThisSession() {
  try {
    return sessionStorage.getItem('booted') === '1'
  } catch {
    return false
  }
}
function markSeen() {
  try {
    sessionStorage.setItem('booted', '1')
  } catch {
    // storage blocked: every visit gets the full boot
  }
}

// One capture-phase keydown listener on document, registered at module load (before React mounts), so the very first
// Enter in a fresh tab reaches the loader whatever has focus; the mounted loader points it at its current handler.
let onBootKey: ((e: KeyboardEvent) => void) | null = null
document.addEventListener('keydown', (e) => onBootKey?.(e), { capture: true })

// Live local time, top-right: its own component so the 1 s tick doesn't re-render the loader.
function Clock() {
  return <p className="boot-clock">{boot.place} · <time>{useClock()}</time></p>
}

export function BootLoader({ stage, onDone }: { stage: RefObject<HTMLDivElement>; onDone: () => void }) {
  const [short] = useState(seenThisSession)
  const [reduced] = useState(prefersReducedMotion)
  const [el, setEl] = useState(0)
  const [pct, setPct] = useState(0)
  // a /work/:slug link keeps the Enter gate too: its Enter must enter, not land on the case's close button (route.ts opens the case after)
  const [skip, setSkip] = useState(short)
  const [leaving, setLeaving] = useState(false)
  const skipRef = useRef(short)
  const shownRef = useRef(0) // the same number the bar draws, for the hard deadline below
  const leavingRef = useRef(false)
  const root = useRef<HTMLDivElement>(null)
  const bg = useRef<HTMLDivElement>(null)
  const enterBtn = useRef<HTMLButtonElement>(null)

  // on exit the glyphs vanish over ~1 s, the length of the flight into the "?"
  const name = useScramble(boot.name, short || reduced ? 'static' : leaving ? 'out' : 'in', 900, leaving ? 55 : 25)
  const typed = skip ? boot.prompt.length : Math.min(boot.prompt.length, Math.floor(el / TYPE_MS))
  const lines = skip ? boot.log.length : el < TYPED_MS ? 0 : Math.min(boot.log.length, Math.floor((el - TYPED_MS) / LINE_MS) + 1)
  const ready = pct >= 100 && lines === boot.log.length

  // Bar follows real loading (drei useProgress via the store + canvas mounted), capped so it never beats the minimum time, lerped.
  useEffect(() => {
    const t0 = performance.now()
    let shown = 0
    let stalled = false
    const tick = () => {
      const now = performance.now() - t0
      const { sceneReady, loading, loadProgress } = useStore.getState()
      if (!stalled && now > STALL_MS && (!sceneReady || loading)) {
        stalled = true
        console.warn(`[boot] 3D still loading after ${STALL_MS / 1000} s: ${sceneReady ? 'entering without the missing assets' : 'no canvas, switching to the static page'}`)
        if (!sceneReady) useStore.setState({ lite: true }) // the scene never came up: App drops the loader for the plain page
      }
      const target = sceneReady && (!loading || stalled) ? 100 : Math.min(loadProgress, 99)
      const min = skipRef.current && !short ? 0 : short ? SHORT_MS : MIN_MS
      const cap = min ? Math.min(target, (now / min) * 100) : target
      shown += (cap - shown) * 0.18
      if (cap - shown < 0.5) shown = cap
      shownRef.current = shown
      setPct(shown)
      setEl(now)
    }
    gsap.ticker.add(tick)
    return () => gsap.ticker.remove(tick)
  }, [short])

  // Hard deadline, in the loader and not in the 3D: no frames, no WebGL, nothing to wait for. A throttled tab, a
  // driver that never finishes, a stalled asset that the 8 s guard cannot see: after HARD_MS of visible time the
  // loader stops waiting and the plain page (headline, WORK grid, contact) takes over. Background time does not
  // count, so a tab opened in the background and read later is not downgraded for it.
  useEffect(() => {
    let waited = 0
    let last = -1
    const id = setInterval(() => {
      if (leavingRef.current || shownRef.current >= 100) return
      if (document.hidden) return
      if (shownRef.current > last + 0.5) return void ((last = shownRef.current), (waited = 0)) // still moving: a slow link, not a hang
      waited += 500
      if (waited < HARD_MS) return
      console.warn(`[boot] still ${Math.round(shownRef.current)}% with no progress for ${HARD_MS / 1000} s: handing over the plain page`)
      useStore.setState({ lite: true })
    }, 500)
    return () => clearInterval(id)
  }, [])

  const dismiss = (gesture: boolean) => {
    if (leavingRef.current) return
    leavingRef.current = true
    setLeaving(true)
    if (gesture) primeAudio()
    markSeen()
    if (!short) track('enter_clicked') // a repeat visit in the same tab dismisses itself
    const fade = reduced || short
    const enter = () => useStore.setState({ entered: true })
    const tl = gsap.timeline({ onComplete: () => (enterSite(), onDone()) })
    if (fade) {
      handoff.intro = 1
      tl.set(stage.current, { scale: 1 })
      tl.to(root.current, { opacity: 0, duration: short ? 0.1 : 0.5, ease: 'expo.in' }, 0)
      tl.to(stage.current, { opacity: 1, duration: short ? 0.1 : 0.5 }, 0)
      tl.call(enter, [], 0)
    } else {
      // One shot: the name's letters fly onto the 3D "?" (FLIP to its screen box) while scrambling out,
      // the background wipes up, and the "?" dissolves in where they land.
      const cells = root.current!.querySelectorAll<HTMLElement>('.boot-name .cell')
      const centre = (el: Element) => {
        const r = el.getBoundingClientRect()
        return [r.left + r.width / 2, r.top + r.height / 2, r.height]
      }
      const s = heroAnchor.h ? heroAnchor.h / centre(cells[0])[2] : 1
      tl.to(root.current!.querySelectorAll('.boot-enter, .boot-hint, .boot-term, .boot-clock, .boot-swatch'), { opacity: 0, duration: 0.25 }, 0)
      tl.to(cells, { x: (_, el) => heroAnchor.x - centre(el)[0], y: (_, el) => heroAnchor.y - centre(el)[1], scale: s, duration: 0.6, ease: 'power3.out' }, 0.05)
      // front-loaded flight, gone by 0.5 s: the letters land and thin out over the paper, before the scene shows through as a dark pile on the "?"
      tl.to(cells, { opacity: 0, duration: 0.35, ease: 'power1.in' }, 0.15)
      tl.to(bg.current, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.7, ease: 'expo.inOut' }, 0.3)
      tl.to(stage.current, { opacity: 1, scale: 1, duration: 0.8, ease: 'expo.out' }, 0.4)
      tl.to(handoff, { intro: 1, duration: 0.9, ease: 'expo.out' }, 0.7)
      tl.call(enter, [], 0.8)
    }
  }

  const fastForward = () => {
    if (skipRef.current) return
    primeAudio() // this click/key is the gesture; dismissal comes later, outside it
    skipRef.current = true
    setSkip(true)
  }

  useEffect(() => {
    if (ready && skip) dismiss(false)
    else if (ready) (enterBtn.current?.focus({ preventScroll: true }), window.focus())
  }, [ready, skip]) // eslint-disable-line react-hooks/exhaustive-deps

  // The app behind the loader is inert until the loader unmounts, so the dialog is the only focusable region
  // (otherwise the hidden name link took focus and swallowed Enter). Focus ENTER on mount and pull it back if it strays.
  useEffect(() => {
    // only touch siblings not already aria-hidden, so cleanup can't strip a hidden state some component set itself
    const own = (n: Node): n is HTMLElement => n !== root.current && n instanceof HTMLElement && !n.hasAttribute('aria-hidden')
    const shell = [...root.current!.parentElement!.children].filter(own)
    const hide = (n: HTMLElement) => (n.inert = true, n.setAttribute('aria-hidden', 'true'))
    shell.forEach(hide)
    // the lazy Site chunk can mount after this ran: its header and stations join the shell too
    const mo = new MutationObserver((rs) => rs.forEach((r) => r.addedNodes.forEach((n) => own(n) && (shell.push(n), hide(n)))))
    mo.observe(root.current!.parentElement!, { childList: true })
    const pin = () => !leavingRef.current && document.activeElement !== enterBtn.current && enterBtn.current?.focus({ preventScroll: true })
    window.focus()
    pin()
    const onFocusOut = () => requestAnimationFrame(pin) // also catches a click on the backdrop blurring to <body>
    document.addEventListener('focusout', onFocusOut)
    return () => {
      document.removeEventListener('focusout', onFocusOut)
      mo.disconnect()
      for (const n of shell) (n.inert = false, n.removeAttribute('aria-hidden'))
    }
  }, [])

  onBootKey = (e: KeyboardEvent) => {
    if (leavingRef.current) return
    if (e.key === 'Escape' && !ready) fastForward()
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault() // handled here; no second activation from the focused button
      ready ? dismiss(true) : fastForward()
    }
  }
  useEffect(() => () => void (onBootKey = null), [])

  const filled = Math.floor(pct / 10)
  const bar = `[${'█'.repeat(filled)}${'░'.repeat(10 - filled)}] ${String(Math.round(pct)).padStart(3, '0')}%`

  return (
    <div
      ref={root}
      className="boot"
      role="dialog"
      aria-modal="true"
      aria-label="Loading portfolio"
      onClick={() => (ready ? dismiss(true) : fastForward())}
      // scrolling on the loader means "let me in", same as a click (not a gesture that can unlock audio)
      onWheel={() => (ready ? dismiss(false) : fastForward())}
      onTouchMove={() => (ready ? dismiss(false) : fastForward())}
    >
      <div ref={bg} className="boot-bg" />
      <Clock />
      <div className="boot-center">
        <p className="boot-name">
          <span className="sr-only">{boot.name}</span>
          {/* each cell keeps the real letter's width so fallback glyphs can't make the name jump */}
          <span aria-hidden>
            {[...boot.name].map((c, i) => (
              <span key={i} className="cell" data-c={c}>
                <i>{[...name][i]}</i>
              </span>
            ))}
          </span>
        </p>
        <span className="boot-swatch" aria-hidden>
          {SWATCH.map((c, i) => (
            <i key={c} style={{ background: c, transform: `scaleX(${Math.min(1, Math.max(0, ((pct - (i * 100) / 6) * 6) / 100))})` }} />
          ))}
        </span>
        <button
          ref={enterBtn}
          className="boot-enter"
          data-cursor="ENTER"
          style={ready && !skip ? undefined : { opacity: 0, pointerEvents: 'none' }}
          onClick={(e) => (e.stopPropagation(), ready ? dismiss(true) : fastForward())}
        >
          <span className="roll"><span>{boot.enter}</span></span>
        </button>
        <span className="boot-hint" style={{ visibility: ready && !skip ? 'visible' : 'hidden' }}>
          {boot.hint}
        </span>
      </div>
      <div className="boot-term">
        <p>
          {boot.prompt.slice(0, typed)}
          <span className="boot-caret" aria-hidden />
        </p>
        <div aria-live="polite">
          {boot.log.slice(0, lines).map((l) => (
            <p key={l}>
              <span className="ok">[ OK ]</span> {l}
            </p>
          ))}
        </div>
        <p className="boot-bar" role="progressbar" aria-label="Loading" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          {bar}
        </p>
      </div>
    </div>
  )
}

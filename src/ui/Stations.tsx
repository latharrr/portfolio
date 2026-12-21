import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { EMAIL, LINE_LENGTH_M, WORK_TITLE, about, contact, expFocus, experience, stack, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { backToTop, scrollToStation } from '../lib/lenis'
import { finePointer, isMobile } from '../lib/device'
import { CATEGORIES, catLine, complete, media, posterSmall } from '../data/projects'
import { openCase } from '../lib/route'
import { openList, workCount } from './WorkUI'
import { prefersReducedMotion } from '../lib/useReducedMotion'
import { useScramble } from './Scramble'

gsap.registerPlugin(SplitText)
const reduced = prefersReducedMotion()
const fmt = (n: number) => n.toLocaleString('en-US')
// Tabbing into a station that isn't on screen walks the camera there first.
const focusWalk = (i: number) => () => useStore.getState().activeStation !== i && scrollToStation(i)

// [data-reveal] boxes clip in from the top while [data-split] lines rise (stagger 0.03, expo.out 0.9 s; exit expo.in 0.5 s);
// they blur and fade as the station passes. Panels on desktop, one bottom sheet per station on mobile.
// 0.15 s default delay: the room colour settles first, then the content
function useReveal(root: RefObject<HTMLElement | null>, on: boolean, onFirst?: () => void, delay = 0.15) {
  const seen = useRef(false)
  useLayoutEffect(() => {
    const boxes = root.current!.querySelectorAll<HTMLElement>('[data-reveal]')
    if (!boxes.length) return // desktop reveals panels, mobile the sheet: the other wrapper has none
    gsap.killTweensOf(boxes)
    if (!on) return void gsap.to(boxes, { opacity: 0, filter: 'blur(12px)', duration: reduced ? 0 : 0.5, ease: 'expo.in' })
    if (!seen.current) (seen.current = true), onFirst?.()
    gsap.set(boxes, { opacity: 1, filter: 'none', clipPath: 'none' })
    if (reduced) return
    const split = SplitText.create(root.current!.querySelectorAll('[data-split]'), { type: 'lines', mask: 'lines', aria: 'none' })
    const tl = gsap.timeline({ delay })
    tl.fromTo(boxes, { clipPath: 'inset(0% 0% 100% 0% round 20px)' }, { clipPath: 'inset(0% 0% 0% 0% round 20px)', duration: 0.9, ease: 'expo.out' })
    if (split.lines.length) tl.from(split.lines, { yPercent: 110, stagger: 0.03, duration: 0.9, ease: 'expo.out', clearProps: 'transform' }, 0.1)
    tl.set(boxes, { clipPath: 'none' })
    return () => (tl.kill(), split.revert())
  }, [on])
}
// Desktop: each panel reveals on its own. Mobile: the sheet that holds them does.
const R = { 'data-reveal': '' }
const panelR = isMobile ? {} : R
const sheetR = isMobile ? R : {}

function Kicker({ i }: { i: number }) {
  return <p className="kicker" aria-hidden>{stations[i].n} — {stations[i].label}</p>
}

function About({ on }: { on: boolean }) {
  const root = useRef<HTMLElement>(null)
  const nums = useRef<HTMLElement[]>([])
  // Count up once, on the first visit.
  useReveal(root, on, () => {
    if (reduced) return
    nums.current.forEach((el, i) => {
      const o = { v: 0 }
      gsap.to(o, { v: about.stats[i].value, duration: 0.9, ease: 'expo.out', onUpdate: () => void (el.textContent = fmt(Math.round(o.v))) })
    })
  })
  return (
    <section id="about" ref={root} className="station" data-on={on || undefined} aria-labelledby="about-h" onFocus={focusWalk(1)}>
      <div className="sheet" {...sheetR}>
        <div className="panel r" {...panelR}>
          <Kicker i={1} />
          <h2 id="about-h">
            <span className="ln" data-split>{about.title[0]}</span>
            <span className="ln dim" data-split>{about.title[1]}</span>
          </h2>
          <p className="body" data-split>{about.body}</p>
          <ul className="stats">
            {about.stats.map((s, i) => (
              <li key={s.label}>
                <b><span ref={(el) => void (el && (nums.current[i] = el))}>{fmt(s.value)}</span>{s.plus && '+'}</b>
                <span>{s.label}</span>
              </li>
            ))}
          </ul>
          <p className="worked" data-split>{about.worked}</p>
        </div>
      </div>
    </section>
  )
}

// Chips are a tablist: arrows / Home / End move focus and select (roving tabindex); lenis.ts skips keys handled here.
function Stack({ on }: { on: boolean }) {
  const root = useRef<HTMLElement>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const tagRow = useRef<HTMLUListElement>(null)
  const chip = useStore((s) => s.chip)
  const lite = useStore((s) => s.lite)
  useEffect(() => void (tagRow.current && (tagRow.current.scrollLeft = 0)), [chip]) // phone: a new chip's tools start at the left
  const c = stack.chips[chip]
  const title = useScramble(c.label, reduced ? 'static' : 'in', 420, 18, chip)
  useReveal(root, on)
  // Walking through STACK steps the chips in order (five equal bands); a tap holds until the walk crosses a band.
  useEffect(() => {
    const n = stack.chips.length, a = stations[2].start, z = stations[3].start
    let last = -1
    return useStore.subscribe(({ progress: p }) => {
      if (p < a || p >= z) return void (last = -1)
      const i = Math.min(n - 1, Math.floor(((p - a) / (z - a)) * n))
      if (i !== last) (last = i), useStore.setState({ chip: i })
    })
  }, [])
  const onKey = (e: React.KeyboardEvent) => {
    const n = stack.chips.length
    const to = ({ ArrowRight: chip + 1, ArrowLeft: chip - 1, Home: 0, End: n - 1 } as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    const i = (to + n) % n
    useStore.setState({ chip: i })
    tabs.current[i]?.focus()
  }
  return (
    <section id="stack" ref={root} className="station" data-on={on || undefined} aria-labelledby="stack-h" onFocus={focusWalk(2)}>
      <div className="sheet" {...sheetR}>
        <div className="panel l" {...panelR}>
          <Kicker i={2} />
          <h2 id="stack-h"><span className="ln" data-split>{stack.title}</span></h2>
          <div className="chips" role="tablist" aria-label="What I ship" onKeyDown={onKey}>
            {stack.chips.map((k, i) => (
              <button key={k.id} ref={(el) => void (tabs.current[i] = el)} id={`chip-${k.id}`} className="chip" role="tab"
                aria-selected={i === chip} aria-controls="stack-panel" tabIndex={i === chip ? 0 : -1}
                onClick={() => useStore.setState({ chip: i })}>
                {k.label}
              </button>
            ))}
          </div>
        </div>
        <div className="panel r detail" id="stack-panel" role="tabpanel" aria-labelledby={`chip-${c.id}`} {...panelR}>
          <h3><span className="sr-only">{c.label}</span><span aria-hidden>{title}</span></h3>
          <p className="body swap" key={chip}>{c.body}</p>
          <ul ref={tagRow} className="tags" aria-label="Tools">
            {stack.tags.map((t) => (
              <li key={t.name} data-hot={t.chips.includes(c.id) || undefined}>
                {/* the landscape 3D view hides this list (its tags float in the scene), so it stays out of the tab order there */}
                <button tabIndex={isMobile || lite ? 0 : -1} onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect()
                  useStore.setState({ tip: { text: `used in: ${t.usedIn.join(' · ')}`, x: r.left + r.width / 2, y: r.top + r.height / 2 } })
                }}>
                  {t.name}<span className="vh"> — used in {t.usedIn.join(', ')}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="hint-line">{stack.hint}</p>
        </div>
      </div>
    </section>
  )
}

// Desktop: the 3D cards carry this; the list stays for screen readers. Mobile: a sheet showing the card in focus.
function Experience({ on }: { on: boolean }) {
  const root = useRef<HTMLElement>(null)
  const [cur, setCur] = useState(0)
  useReveal(root, on)
  useEffect(() => (isMobile ? useStore.subscribe((s) => setCur(expFocus(s.progress * LINE_LENGTH_M))) : undefined), [])
  return (
    <section id="experience" ref={root} className="station exp" data-on={on || undefined} aria-labelledby="exp-h" onFocus={focusWalk(3)}>
      <div className="sheet" {...sheetR}>
        <Kicker i={3} />
        <h2 id="exp-h" className="vh">Experience</h2>
        <ol>
          {experience.map((e, i) => (
            <li key={e.id} data-current={i === cur || undefined}>
              <h3>{e.org}</h3>
              <p className="meta">{[e.role, e.when, e.type, e.place].filter(Boolean).join(' · ')}</p>
              <p className="body">{e.body}</p>
              {e.link && <a href={e.link.href} target="_blank" rel="noreferrer">{e.link.label} ↗</a>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

// 05 WORK without the wall (lite page, and phones): a 2-column poster grid with the same filters; a poster opens the case.
// On a phone over the 3D line it is a full-screen sheet whose list the WORK stretch of scroll moves through.
const FILTERS = ['ALL', ...CATEGORIES] as const
function WorkGrid({ on }: { on: boolean }) {
  const list = useRef<HTMLUListElement>(null)
  const bar = useRef<HTMLElement>(null)
  const filter = useStore((s) => s.workFilter)
  const lite = useStore((s) => s.lite)
  useEffect(() => {
    if (lite) return void (list.current!.style.transform = '')
    const [a, b] = [stations[4].start + 0.01, stations[5].start - 0.02]
    return useStore.subscribe((s) => {
      const el = list.current!
      const k = Math.min(1, Math.max(0, (s.progress - a) / (b - a)))
      el.style.transform = `translateY(${-k * Math.max(0, el.scrollHeight - el.parentElement!.clientHeight)}px)`
      bar.current!.style.transform = `scaleX(${k})`
    })
  }, [lite])
  const shown = complete.filter((p) => filter === 'ALL' || (p.cats as string[]).includes(filter))
  return (
    <section id="work" className="station work-grid" data-on={on || undefined} aria-labelledby="work-h">
      <div className="wg-head">
        <Kicker i={4} />
        <h2 id="work-h">{WORK_TITLE}</h2>
        <p className="wg-count">{workCount} · <button className="link" tabIndex={on ? 0 : -1} onClick={openList}>Full list →</button></p>
        <div className="wg-filter" role="group" aria-label="Filter projects">
          {FILTERS.map((f) => (
            <button key={f} className="chip" aria-pressed={filter === f} tabIndex={on ? 0 : -1} onClick={() => useStore.setState({ workFilter: f })}>{f}</button>
          ))}
        </div>
      </div>
      <div className="wg-view">
        <ul ref={list} className="wg-list">
          {shown.map((p) => (
            <li key={p.slug}>
              <button className="poster" tabIndex={on ? 0 : -1} onClick={() => openCase(p.slug)}>
                <img
                  src={posterSmall(p.slug)}
                  srcSet={`${posterSmall(p.slug)} 640w, ${media(p.slug, 'poster.avif')} 1280w`}
                  sizes="(max-width: 767px) 46vw, 340px"
                  alt="" width={640} height={400} loading="lazy" decoding="async"
                />
                <span className="cap"><b>{p.name}</b><small>{catLine(p)}</small></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {!lite && <p className="wg-next" aria-hidden>Keep scrolling — contact <span>↓</span><i><b ref={bar} /></i></p>}
    </section>
  )
}

// 06 CONTACT: enters 0.7 s after the crate lid opens (ShippedCrate sets `shipped`). The email pill scrambles and
// leans toward the pointer on hover; a click opens mail and also copies the address, with a toast.
// While EMAIL is a placeholder the CTA reads "Email me →" and opens LinkedIn instead of mailing TODO.
const MAIL = !EMAIL.includes('TODO')
const CTA = MAIL ? { text: EMAIL, href: `mailto:${EMAIL}`, label: `Email ${EMAIL}` } : { text: 'Email me', href: contact.links[0].href, label: 'Email me via LinkedIn' }
function CopyEmail({ tab }: { tab?: number }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const id = setTimeout(() => setDone(false), 1500)
    return () => clearTimeout(id)
  }, [done])
  return (
    <button className="link copy" tabIndex={tab} aria-live="polite" onClick={() => void navigator.clipboard?.writeText(EMAIL).then(() => setDone(true), () => {})}>
      {done ? contact.copyDone : contact.copy}
    </button>
  )
}
function Contact({ on }: { on: boolean }) {
  const root = useRef<HTMLElement>(null)
  const cta = useRef<HTMLAnchorElement>(null)
  const [hover, setHover] = useState(0)
  const [copied, setCopied] = useState(false)
  const [over, setOver] = useState(false)
  useEffect(() => useStore.setState({ sealed: over || copied }), [over, copied])
  useEffect(() => () => useStore.setState({ sealed: false }), [])
  const text = useScramble(CTA.text, hover ? 'in' : 'static', 450, 16, hover)
  useReveal(root, on, undefined, 0.7)
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(id)
  }, [copied])
  const pull = (e: React.MouseEvent) => {
    if (!finePointer || reduced) return
    const r = cta.current!.getBoundingClientRect()
    gsap.to(cta.current, { x: (e.clientX - r.left - r.width / 2) * 0.22, y: (e.clientY - r.top - r.height / 2) * 0.3, duration: 0.4, ease: 'expo.out' })
  }
  const release = () => gsap.to(cta.current, { x: 0, y: 0, duration: 0.9, ease: 'expo.out' })
  const copy = () => MAIL && void navigator.clipboard?.writeText(EMAIL).then(() => setCopied(true), () => {})
  return (
    <section id="contact" ref={root} className="station contact" data-on={on || undefined} aria-labelledby="contact-h" onFocus={focusWalk(5)}>
      <div className="sheet" {...sheetR}>
        <div className="panel l" {...panelR}>
          <Kicker i={5} />
          <h2 id="contact-h">
            <span className="ln" data-split>{contact.title[0]}</span>
            <span className="ln dim" data-split>{contact.title[1]}</span>
          </h2>
          <a ref={cta} className="cta" href={CTA.href} data-cursor="SAY HI" aria-label={CTA.label} {...(!MAIL && { target: '_blank', rel: 'noopener noreferrer' })}
            onMouseEnter={() => (setHover((n) => n + 1), setOver(true))} onMouseMove={pull} onMouseLeave={() => (release(), setOver(false))} onClick={copy}
            onFocus={() => setOver(true)} onBlur={() => setOver(false)}>
            <span aria-hidden>{text}</span><span className="arr" aria-hidden>→</span>
          </a>
          {MAIL && <CopyEmail />}
          <ul className="links">
            {contact.links.map((l) => (
              <li key={l.label}><a href={l.href} target="_blank" rel="noopener noreferrer">{l.label} <span aria-hidden>↗</span></a></li>
            ))}
          </ul>
          <p className="note" data-split>{contact.note}<br />{contact.credit}</p>
        </div>
      </div>
      <p className="toast" role="status" data-on={copied || undefined}>{copied ? contact.copied : ''}</p>
    </section>
  )
}

// Follows the pointer over a 3D tag (set from the 3D chunk). Screen readers get the same text in the tag list.
// 3D tag tooltip: gone on scroll, chip change, leaving STACK or the window; placed beside the cursor clear of the open panels.
useStore.subscribe((s, prev) => {
  if (s.tip && (s.chip !== prev.chip || s.progress !== prev.progress)) useStore.setState({ tip: null, cursor: '' })
})
document.addEventListener('pointerdown', () => useStore.getState().tip && useStore.setState({ tip: null })) // tap elsewhere; a tap on a tag sets it again on click
document.documentElement.addEventListener('pointerleave', () => useStore.setState({ tip: null }))
const hits = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
function Tip() {
  const tip = useStore((s) => s.tip)
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !tip) return
    const panels = [...document.querySelectorAll('.station[data-on] .panel')].map((p) => p.getBoundingClientRect())
    const { width: w, height: h } = el.getBoundingClientRect()
    // beside, then above / below the cursor (then further out), kept on screen. The ring (r 28 px hot) and its label (34-53 px below, centred)
    // count as an obstacle too: the first spot clear of both wins, else the one covering least.
    const clamp = (v: number, max: number) => Math.min(Math.max(v, 8), max - 8)
    const spots = [[44, -h / 2], [-44 - w, -h / 2], [-w / 2, -40 - h], [-w / 2, 64], [-w / 2, -88 - h], [-w / 2, 112]].map(([dx, dy]) => new DOMRect(clamp(tip.x + dx, innerWidth - w), clamp(tip.y + dy, innerHeight - h), w, h))
    const blocks = [...panels, new DOMRect(tip.x - 40, tip.y - 30, 80, 88)]
    const cover = (r: DOMRect) => blocks.reduce((a, p) => a + (hits(r, p) ? (Math.min(r.right, p.right) - Math.max(r.left, p.left)) * (Math.min(r.bottom, p.bottom) - Math.max(r.top, p.top)) : 0), 0)
    const r = spots.find((r) => !cover(r)) ?? spots.reduce((best, r) => (cover(r) < cover(best) ? r : best))
    el.style.transform = `translate(${r.left}px, ${r.top}px)`
  }, [tip])
  return tip && <div ref={ref} className="tip" aria-hidden>{tip.text}</div>
}

export function Stations() {
  const a = useStore((s) => (s.entered ? s.activeStation : -1))
  const shipped = useStore((s) => s.shipped && !s.rising)
  const aerial = useStore((s) => s.aerial)
  const caseOpen = useStore((s) => !!s.caseSlug)
  const lite = useStore((s) => s.lite)
  return (
    <div className="stations" id="content" tabIndex={-1}>
      <About on={a === 1} />
      <Stack on={a === 2} />
      <Experience on={a === 3} />
      {(lite || isMobile) && <WorkGrid on={lite || (a === 4 && !caseOpen)} />}
      <Contact on={lite || shipped} />
      {!lite && (
        <div className="end" data-on={aerial || undefined} aria-hidden={!aerial}>
          <p className="end-line">{contact.end}</p>
          <div className="end-cta">
            <a className="cta" href={CTA.href} tabIndex={aerial ? 0 : -1}>{MAIL ? contact.mail : CTA.text}</a>
            {MAIL && <CopyEmail tab={aerial ? 0 : -1} />}
            <button className="pill start" tabIndex={aerial ? 0 : -1} onClick={backToTop}>{contact.start}</button>
          </div>
        </div>
      )}
      <Tip />
    </div>
  )
}

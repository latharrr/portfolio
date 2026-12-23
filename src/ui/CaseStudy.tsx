import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { CATEGORIES, SHIPPED_COUNT, archive, catLine, complete, filled, media, type Category } from '../data/projects'
import { isMobile } from '../lib/device'
import { closeCase, showCase } from '../lib/route'
import { useStore } from '../store/useStore'
import { sfx } from '../lib/sound'

const N = complete.length
const idx = (slug: string) => complete.findIndex((p) => p.slug === slug)

// The open project and its two neighbours, stacked: stepping swaps data-pos and the CSS cross-fades them. Mounting the
// neighbours means the next image is already loaded when it is asked for.
function Slider({ i }: { i: number }) {
  return (
    <>
      {[-1, 0, 1].map((d) => {
        const p = complete[(i + d + N) % N]
        return (
          <div key={p.slug} className="device" data-kind={p.device} data-pos={d || undefined}>
            <div className="screen">
              <img src={media(p.slug, '01.avif')} alt="" draggable={false}
                srcSet={p.device === 'laptop' ? `${media(p.slug, 'poster.avif')} 1280w, ${media(p.slug, '01.avif')} 2560w` : undefined}
                sizes="(max-width: 767px) 100vw, 940px" />
            </div>
          </div>
        )
      })}
    </>
  )
}

function List() {
  const img = useRef<HTMLImageElement>(null)
  const [hot, setHot] = useState<string | null>(null)
  useEffect(() => {
    const x = gsap.quickTo(img.current, 'x', { duration: 0.5, ease: 'expo.out' })
    const y = gsap.quickTo(img.current, 'y', { duration: 0.5, ease: 'expo.out' })
    let seen = false // the first move places it, later ones glide
    const move = ({ clientX: a, clientY }: PointerEvent) => {
      const b = Math.min(clientY, innerHeight - img.current!.offsetHeight - 40) // never off the bottom
      if (seen) x(a), y(b)
      else x(a, a), y(b, b)
      seen = true
    }
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [])
  const [cat, setCat] = useState<'ALL' | Category>('ALL')
  const open = (s: string) => (showCase(s), useStore.getState().setViewMode('slider'))
  return (
    <div className="case-list">
      <div className="list-filter" role="group" aria-label="Filter projects">
        {(['ALL', ...CATEGORIES] as const).map((c) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c === 'ALL' ? 'All' : c}</button>)}
      </div>
      <table>
        <thead>
          <tr><th>#</th><th>Name</th><th>Category</th><th>Year</th><th>Stack</th><th>Links</th></tr>
        </thead>
        {[complete, archive].map((rows, a) => (
          <tbody key={a}>
            {a > 0 && rows.some((q) => cat === 'ALL' || q.cats.includes(cat)) && <tr className="archive-h"><th colSpan={6}>Archive</th></tr>}
            {rows.map((q, i) => (cat === 'ALL' || q.cats.includes(cat)) && (
              <tr key={q.slug} style={{ '--i': i + a * N } as React.CSSProperties} onPointerMove={() => setHot(a ? null : q.slug)} onPointerLeave={() => setHot(null)}>
                <td>{i + 1 + a * N}</td>
                <td>{a ? q.name : <button onClick={() => open(q.slug)}>{q.name}</button>}</td>
                <td>{q.cats.join(', ')}</td>
                <td>{q.year}</td>
                <td>{q.stack.join(', ')}</td>
                <td>{q.links.length ? q.links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noreferrer">{l.label}</a>) : <span className="private">Private / internal</span>}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      <img ref={img} className="follow" data-on={hot || undefined} src={hot ? media(hot, 'poster.avif') : undefined} alt="" />
    </div>
  )
}

export default function CaseStudy() {
  const slug = useStore((s) => s.caseSlug)!
  const mode = useStore((s) => s.viewMode)
  const flip = useStore((s) => s.flip)
  const root = useRef<HTMLDivElement>(null)
  const [on, setOn] = useState(false)
  const i = idx(slug)
  const p = complete[i]
  const lock = useRef(0) // wheel: outlives the effect below, which re-runs on every step
  const step = (d: number) => (sfx('whoosh'), showCase(complete[(i + d + N) % N].slug))
  // Esc / ✕: fade out fully (0.15 s, styles.css), then close; only then does the camera fly back (Wall.tsx), so they never overlap
  const leave = () => {
    if (!root.current?.hasAttribute('data-on')) return
    setOn(false)
    useStore.setState({ covered: false })
    setTimeout(closeCase, 170)
  }

  useEffect(() => {
    const from = document.activeElement as HTMLElement | null // the poster that opened it (3D tiles leave body)
    requestAnimationFrame(() => setOn(true)) // next frame, so the fade-in transition runs
    root.current?.focus({ preventScroll: true }) // the dialog, not ✕: a stray Enter (deep link, loader) must not close it
    return () => {
      useStore.setState({ covered: false })
      if (from?.isConnected) from.focus({ preventScroll: true })
    }
  }, [])

  // wheel, drag, arrows, Esc; a wheel gesture (a trackpad flick and all its momentum) turns one page
  useEffect(() => {
    let x0: number | null = null
    const slider = () => useStore.getState().viewMode === 'slider'
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave()
      else if (e.key === 'Tab') {
        const f = root.current!.querySelectorAll<HTMLElement>('button, a[href], [tabindex="0"]')
        const [a, z] = [f[0], f[f.length - 1]]
        const at = document.activeElement
        const out = at === root.current || !root.current!.contains(at)
        if (out || at === (e.shiftKey ? a : z)) (e.preventDefault(), (e.shiftKey ? z : a).focus())
      }
      else if (slider() && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) step(e.key === 'ArrowRight' ? 1 : -1)
    }
    const wheel = (e: WheelEvent) => {
      const now = e.timeStamp // when it happened, not when a busy page got round to it: a stall must not split one flick in two
      if (isMobile || !slider()) return
      if (now < lock.current) return void (lock.current = Math.max(lock.current, now + 220)) // still the same gesture
      if (Math.abs(e.deltaY) + Math.abs(e.deltaX) < 24) return
      lock.current = now + 600
      step(Math.sign(e.deltaY || e.deltaX))
    }
    const down = (e: PointerEvent) => void ((e.target as Element).closest('.stage-case') && (x0 = e.clientX))
    const up = (e: PointerEvent) => {
      if (x0 !== null && slider() && Math.abs(e.clientX - x0) > 60) step(e.clientX < x0 ? 1 : -1)
      x0 = null
    }
    const el = root.current!
    addEventListener('keydown', key)
    el.addEventListener('wheel', wheel, { passive: true })
    el.addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    return () => {
      removeEventListener('keydown', key)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
    }
  }, [i])

  // empty or TODO fields are left out, heading and all
  const row = (h: string, s: string) => filled(s) && <><h3>{h}</h3><p>{s}</p></>
  return (
    <div
      ref={root}
      className="case"
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      aria-label={p.name}
      data-lenis-prevent
      data-on={on || undefined}
      data-flip={flip || undefined}
      data-mode={mode}
      onTransitionEnd={(e) => e.target === root.current && on && useStore.setState({ covered: true })}
    >
      <header className="case-top">
        <span className="case-n">{mode === 'list' ? `All ${SHIPPED_COUNT} projects` : 'Selected work'}</span>
        <div className="case-toggle" role="tablist" aria-label="View">
          {(['slider', 'list'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => useStore.getState().setViewMode(m)}>{m === 'slider' ? 'Case' : 'List'}</button>
          ))}
        </div>
        <button className="case-close" aria-label="Close case study" onClick={leave}>✕</button>
      </header>
      {mode === 'list' ? (
        <List />
      ) : (
        <>
          <div className="stage-case"><Slider i={i} /></div>
          <div className="case-title" key={slug}>
            <p className="case-tag">{catLine(p)}</p>
            <h2>{p.name}</h2>
          </div>
          <aside className="case-col" key={`c-${slug}`}>
            {row('Problem', p.problem)}
            {row('What I built', p.built)}
            {p.metric && <p className="metric"><b>{p.metric.value}</b><span>{p.metric.label}</span></p>}
            {row('Result', p.result)}
            {p.stack.length > 0 && <ul className="case-chips">{p.stack.map((s) => <li key={s}>{s}</li>)}</ul>}
            {p.links.length > 0 && (
              <p className="case-links"><a href={`/work/${p.slug}?view=read`} target="_blank">Full case study</a>{p.links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noreferrer">{l.label}</a>)}</p>
            )}
          </aside>
          <nav className="pager" aria-label="Projects">
            <button onClick={() => step(-1)}>Previous</button>
            <span aria-current="page">{i + 1} of {N}</span>
            <button onClick={() => step(1)}>Next</button>
          </nav>
        </>
      )}
    </div>
  )
}

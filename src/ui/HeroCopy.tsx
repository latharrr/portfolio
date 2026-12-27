import { useEffect, useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { EMAIL, hero } from '../data/content'
import { useStore } from '../store/useStore'
import { prefersReducedMotion } from '../lib/useReducedMotion'
import { scrollToStation } from '../lib/lenis'

gsap.registerPlugin(SplitText)
const fadeOut = (p: number) => 1 - Math.min(1, Math.max(0, (p - 0.02) / 0.04)) // gone by p 0.06

export function HeroCopy() {
  const root = useRef<HTMLDivElement>(null)
  const entered = useStore((s) => s.entered)

  // Reveal once the loader hands off: the name rises out of a mask letter by letter, then the lines under it.
  useLayoutEffect(() => {
    const el = root.current
    if (!entered || !el || prefersReducedMotion()) return
    const title = SplitText.create(el.querySelector('h1 span')!, { type: 'lines,chars', mask: 'lines', aria: 'none' }) // the sr-only copy is what gets read
    const sub = SplitText.create(el.querySelectorAll('.tagline, .sub'), { type: 'lines', mask: 'lines', aria: 'none' }) // lines keep real text; an aria-label on <p> is invalid
    const tl = gsap.timeline()
    tl.from(title.chars, { yPercent: 110, stagger: 0.03, duration: 0.9, ease: 'expo.out' })
    tl.from(sub.lines, { yPercent: 110, stagger: 0.05, duration: 0.9, ease: 'expo.out' }, 0.35)
    tl.from(el.querySelectorAll('.hero-cta'), { opacity: 0, duration: 0.6 }, 0.5)
    return () => (tl.revert(), title.revert(), sub.revert())
  }, [entered])

  useEffect(
    () =>
      useStore.subscribe((s) => {
        if (!root.current) return
        const o = fadeOut(s.progress)
        root.current.style.opacity = String(o)
        root.current.toggleAttribute('data-gone', o === 0)
      }),
    [],
  )

  return (
    // Never visibility:hidden: the h1 is the largest thing on a phone, so hiding it until the loader hands off made
    // the 3D's boot time the LCP. The boot screen is opaque and sits over it, so it is painted, not seen.
    <div ref={root} className="hero-copy">
      <h1><b className="sr-only">Deepanshu Lathar</b><span aria-hidden>Deepanshu<br />Lathar</span></h1>
      <p className="tagline">{hero.title}</p>
      <p className="sub">{hero.sub}</p>
      <div className="hero-cta">
        <a className="pill go" href="#work" onClick={(e) => (e.preventDefault(), scrollToStation(4))}>{hero.work}</a>
        <a className="pill" href="/resume" target="_blank" rel="noopener">{hero.resume}</a>
        <a className="pill" href={`mailto:${EMAIL}`}>{hero.mail}</a>
      </div>
    </div>
  )
}

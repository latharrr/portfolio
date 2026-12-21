import { useEffect, useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { EMAIL, ROLE, hero } from '../data/content'
import { useStore } from '../store/useStore'
import { prefersReducedMotion } from '../lib/useReducedMotion'
import { canMotion } from '../lib/device'
import { scrollToStation } from '../lib/lenis'
import { toggleMotion } from './BottomBar'

gsap.registerPlugin(SplitText)
const fadeOut = (p: number) => 1 - Math.min(1, Math.max(0, (p - 0.02) / 0.04)) // gone by p 0.06

export function HeroCopy() {
  const root = useRef<HTMLDivElement>(null)
  const entered = useStore((s) => s.entered)
  const lite = useStore((s) => s.lite)

  // Reveal once the loader hands off: title chars rise out of a line mask, then the sub line.
  useLayoutEffect(() => {
    const el = root.current
    if (!entered || !el || prefersReducedMotion()) return
    const title = SplitText.create(el.querySelector('.tagline span')!, { type: 'lines,chars', mask: 'lines', aria: 'none' }) // the sr-only copy is what gets read
    const sub = SplitText.create(el.querySelector('.sub')!, { type: 'lines', mask: 'lines', aria: 'none' }) // lines keep real text; an aria-label on <p> is invalid
    const tl = gsap.timeline()
    tl.from(title.chars, { yPercent: 110, stagger: 0.03, duration: 0.9, ease: 'expo.out' })
    tl.from(sub.lines, { yPercent: 110, duration: 0.9, ease: 'expo.out' }, 0.35)
    tl.from(el.querySelectorAll('h1, .hero-cta'), { opacity: 0, duration: 0.6 }, 0.5)
    return () => (tl.revert(), title.revert(), sub.revert())
  }, [entered])

  useEffect(
    () =>
      useStore.subscribe((s) => {
        if (!root.current) return
        const o = s.lite ? 1 : fadeOut(s.progress) // the plain page scrolls it away instead
        root.current.style.opacity = String(o)
        root.current.toggleAttribute('data-gone', o === 0)
      }),
    [],
  )

  return (
    <div ref={root} className="hero-copy" style={{ visibility: entered ? 'visible' : 'hidden' }}>
      <h1>Deepanshu Lathar <span>— {ROLE}</span></h1>
      <p className="tagline"><b className="sr-only">{hero.title}</b><span aria-hidden>{hero.title}</span></p>
      <p className="sub">{hero.sub}</p>
      <div className="hero-cta">
        <a className="pill go" href="#work" onClick={(e) => (e.preventDefault(), scrollToStation(4))}>{hero.work}</a>
        <a className="pill" href={`mailto:${EMAIL}`}>{hero.mail}</a>
      </div>
      {lite && canMotion && (
        <button className="play-3d" onClick={toggleMotion}>
          Play the 3D version →
        </button>
      )}
    </div>
  )
}

import { useEffect, useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { hero } from '../data/content'
import { useStore } from '../store/useStore'
import { prefersReducedMotion } from '../lib/useReducedMotion'
import { canMotion } from '../lib/device'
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
    const title = SplitText.create(el.querySelector('h1')!, { type: 'lines,chars', mask: 'lines' })
    const sub = SplitText.create(el.querySelector('p')!, { type: 'lines', mask: 'lines', aria: 'none' }) // lines keep real text; an aria-label on <p> is invalid
    const tl = gsap.timeline()
    tl.from(title.chars, { yPercent: 110, stagger: 0.03, duration: 0.9, ease: 'expo.out' })
    tl.from(sub.lines, { yPercent: 110, duration: 0.9, ease: 'expo.out' }, 0.35)
    return () => (tl.kill(), title.revert(), sub.revert())
  }, [entered])

  useEffect(
    () =>
      useStore.subscribe((s) => {
        if (root.current) root.current.style.opacity = String(fadeOut(s.progress))
      }),
    [],
  )

  return (
    <div ref={root} className="hero-copy" style={{ visibility: entered ? 'visible' : 'hidden' }}>
      <h1>{hero.title}</h1>
      <p>{hero.sub}</p>
      {lite && canMotion && (
        <button className="play-3d" onClick={toggleMotion}>
          Play the 3D version →
        </button>
      )}
    </div>
  )
}

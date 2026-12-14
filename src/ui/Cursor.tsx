import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { finePointer, isMobile } from '../lib/device'
import { prefersReducedMotion } from '../lib/useReducedMotion'
import { useStore } from '../store/useStore'

export const cursorOn = finePointer && !isMobile && !prefersReducedMotion()

// 8 px dot on the pointer, 36 px ring easing after it; over links/buttons the ring grows and shows data-cursor.
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState('')
  const forced = useStore((s) => s.cursor) // set by the 3D wall, which has no DOM element to carry data-cursor
  useEffect(() => {
    ring.current!.classList.toggle('hot', !!forced)
    ring.current!.classList.toggle('tile', !!forced) // over a 3D print: white ring
  }, [forced])
  useEffect(() => {
    document.documentElement.classList.add('has-cursor')
    const to = { x: -100, y: -100 }
    const at = { ...to }
    let hit: Element | null = null
    const setHit = (el: Element | null) => {
      hit = el
      ring.current!.classList.toggle('hot', !!el)
      setLabel(el?.getAttribute('data-cursor') ?? '')
    }
    const move = (e: PointerEvent) => {
      to.x = e.clientX
      to.y = e.clientY
      dot.current!.style.transform = `translate3d(${to.x}px, ${to.y}px, 0)`
      setHit((e.target as Element).closest?.('a, button, [data-cursor]') ?? null)
    }
    const tick = () => {
      if (hit && !hit.isConnected) setHit(null) // element unmounted under a still pointer (loader's ENTER): no stale label
      at.x += (to.x - at.x) * 0.15
      at.y += (to.y - at.y) * 0.15
      ring.current!.style.transform = `translate3d(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px, 0)`
    }
    addEventListener('pointermove', move)
    gsap.ticker.add(tick)
    return () => {
      document.documentElement.classList.remove('has-cursor')
      removeEventListener('pointermove', move)
      gsap.ticker.remove(tick)
    }
  }, [])
  return (
    <div className="cursor" aria-hidden>
      <div className="cursor-ring" ref={ring}><i /><span>{forced || label}</span></div>
      <div className="cursor-dot" ref={dot}><i /></div>
    </div>
  )
}

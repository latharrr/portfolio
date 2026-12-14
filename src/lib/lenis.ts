import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { WORK_LAND, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { isMobile, lite } from './device'
import { enterDeep } from './route'

gsap.registerPlugin(ScrollTrigger)
history.scrollRestoration = 'manual' // the walk always starts at the entrance

// Created stopped: the 900vh spacer isn't rendered yet, so limit is 0 until enterSite() re-measures.
// With WebGL, Lenis runs raw (lerp 1): the walk spring below is the one smoothing layer. The no-WebGL page keeps the 0.1 glide.
export const lenis = new Lenis({ lerp: lite ? 0.1 : 1 })
lenis.stop()
lenis.on('scroll', () => ScrollTrigger.update())

// The walk: a critically damped spring (Unity SmoothDamp) from scroll progress to the position everything shows.
// Its velocity is continuous, so a wheel notch bends the camera's speed curve instead of kinking it.
const SMOOTH = 0.4 // s
export const walk = { p: 0, v: 0 }
function spring(to: number, dt: number) {
  const w = 2 / SMOOTH
  const x = w * dt
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  const c = walk.p - to
  const k = (walk.v + w * c) * dt
  walk.v = (walk.v - w * k) * e
  walk.p = to + (c + k) * e
  if (Math.abs(walk.p - to) < 1e-6 && Math.abs(walk.v) < 1e-5) (walk.p = to), (walk.v = 0)
}

// Scroll fraction ↔ walk p. WORK (p 0.55–0.82) takes 1/0.75 of its share of the scroll, so the wall passes at 0.75× speed;
// SCROLL_VH grew by the same 1.09× so every other section keeps its old feel.
const [WA, WB] = [stations[4].start, stations[5].start]
const SLOW = 1 / 0.75
const SPAN = WA + (WB - WA) * SLOW + (1 - WB)
export const toP = (s: number) => {
  const x = s * SPAN
  return x < WA ? x : x < WA + (WB - WA) * SLOW ? WA + (x - WA) / SLOW : x - (WB - WA) * (SLOW - 1)
}
export const toS = (p: number) => (p < WA ? p : p < WB ? WA + (p - WA) * SLOW : p + (WB - WA) * (SLOW - 1)) / SPAN
console.assert([0, 0.3, 0.6, 0.9, 1].every((p) => Math.abs(toP(toS(p)) - p) < 1e-9), 'toP/toS must invert')

// One clock, one rAF owner: each GSAP tick steps Lenis, the walk spring, then the R3F render (Experience sets loop.render).
// Seconds throughout; dt is clamped to 1/30 s so a long frame or a hidden tab can't fling the springs.
export const loop = { t: 0, paused: false, render: (_t: number) => {} }
export function step(dt: number) {
  loop.t += Math.min(dt, 1 / 30)
  lenis.raf(loop.t * 1000)
  spring(lenis.limit ? toP(lenis.progress) : 0, Math.min(dt, 1 / 30))
  const st = useStore.getState()
  if (walk.p !== st.progress) st.setProgress(walk.p)
  loop.render(loop.t)
}
const tick = (_t: number, dtMs: number) => void (loop.paused || step(dtMs / 1000))
gsap.ticker.add(tick)
gsap.ticker.lagSmoothing(0)

const fromHash = stations.findIndex((s) => '#' + s.id === location.hash)
export function enterSite() {
  lenis.resize()
  ScrollTrigger.refresh()
  lenis.start()
  if (!enterDeep() && fromHash > 0) scrollToStation(fromHash)
}

const expoInOut = gsap.parseEase('expo.inOut')
// +1 px past the line so float rounding can't leave progress a hair short of the station.
// WORK lands in front of the project block, CONTACT at the very end where the crate opens.
export const scrollToStation = (i: number) =>
  document.documentElement.classList.contains('no-webgl')
    ? lenis.scrollTo(i ? '#' + stations[i].id : 0, { duration: 1.2 })
    : lenis.scrollTo(i ? Math.ceil(toS(i === 4 ? (isMobile ? stations[4].start : WORK_LAND) : i === 5 ? 1 : stations[i].start) * lenis.limit) + 1 : 0, { duration: 1.8, easing: expoInOut })
// Footer "Back to top": the camera flies the whole line back in 2.5 s.
export const backToTop = () => lenis.scrollTo(0, { duration: document.documentElement.classList.contains('no-webgl') ? 1.2 : 2.5, easing: expoInOut })

// Keyboard walk: arrows/space/page keys step 8% of the line, Home/End jump, 1–6 go to a station.
function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented || !useStore.getState().entered || useStore.getState().caseSlug || e.metaKey || e.ctrlKey || e.altKey) return
  const t = e.target as HTMLElement
  if (t.closest('input, textarea, select, [contenteditable]')) return
  if (e.key === ' ' && t.closest('button')) return
  const step = 0.08 * lenis.limit
  const by = { ArrowDown: step, PageDown: step, ArrowUp: -step, PageUp: -step, ' ': e.shiftKey ? -step : step }[e.key]
  if (by !== undefined) lenis.scrollTo(lenis.targetScroll + by, { duration: 0.9 })
  else if (e.key === 'Home') scrollToStation(0)
  else if (e.key === 'End') lenis.scrollTo(lenis.limit, { duration: 1.8, easing: expoInOut })
  else if (/^[1-6]$/.test(e.key)) scrollToStation(+e.key - 1)
  else return
  e.preventDefault()
}
addEventListener('keydown', onKey)

// URL hash follows the station (#work); enterSite() walks to a linked one once the loader is gone.
const unsub = useStore.subscribe((s, prev) => {
  if (s.entered && !s.caseSlug && s.activeStation !== prev.activeStation)
    history.replaceState(null, '', s.activeStation ? '#' + stations[s.activeStation].id : location.pathname + location.search)
})

import.meta.hot?.dispose(() => {
  gsap.ticker.remove(tick)
  removeEventListener('keydown', onKey)
  unsub()
  lenis.destroy()
})

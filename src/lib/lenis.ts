import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import gsap from 'gsap'
import { LINE_LENGTH_M, WORK_LAND, WORK_PITCH, stations } from '../data/content'
import { useStore } from '../store/useStore'
import { isMobile, lite } from './device'
import { enterDeep } from './route'

history.scrollRestoration = 'manual' // the walk always starts at the entrance

// Created stopped: the 900vh spacer isn't rendered yet, so limit is 0 until enterSite() re-measures.
// With WebGL, Lenis runs raw (lerp 1): the walk spring below is the one smoothing layer. The no-WebGL page keeps the 0.1 glide.
export const lenis = new Lenis({ lerp: lite ? 0.1 : 1, virtualScroll: (d) => (clampWheel(d), true) })
lenis.stop()

// The walk: a critically damped spring (Unity SmoothDamp) from scroll progress to the position everything shows.
// Its velocity is continuous, so a wheel notch bends the camera's speed curve instead of kinking it.
const SMOOTH = 0.25 // s: half of a wheel notch in 0.2 s. At 0.55 the walk trailed the hand by half a second and read as lag
// r: the aerial ending, 0..1 over the scroll tail past the end of the line (CameraRig cranes up over the whole corridor). p stays 1 there.
export const walk = { p: 0, v: 0, r: 0 }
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

// Scroll fraction ↔ walk p. WORK takes a bigger share of the scroll: 0.75× speed at a 12 m easel pitch, slower
// as fewer projects stand wider apart. SCROLL_VH grows to match, so every other section keeps its feel (about 3.1 vh a metre at 1×).
const [WA, WB] = [stations[4].start, stations[5].start]
// Phones show WORK as one grid sheet, not the walk past the easels: about one screen of scroll is enough there.
const SLOW = isMobile ? 0.35 : Math.max(1 / 0.75, WORK_PITCH / 9)
const TAIL = 0.14 // ≈ one screen of scroll past the crate for the aerial ending
const SPAN = WA + (WB - WA) * SLOW + (1 - WB) + TAIL
export const SCROLL_VH = Math.round(LINE_LENGTH_M * 3.1 * SPAN)
export const toP = (s: number) => {
  const x = s * SPAN
  return x < WA ? x : x < WA + (WB - WA) * SLOW ? WA + (x - WA) / SLOW : Math.min(1, x - (WB - WA) * (SLOW - 1))
}
const toR = (s: number) => Math.min(1, Math.max(0, (s * SPAN - (SPAN - TAIL)) / TAIL))
export const toS = (p: number) => (p < WA ? p : p < WB ? WA + (p - WA) * SLOW : p + (WB - WA) * (SLOW - 1)) / SPAN
console.assert([0, 0.3, 0.6, 0.9, 1].every((p) => Math.abs(toP(toS(p)) - p) < 1e-9), 'toP/toS must invert')

// One clock, one rAF owner: each GSAP tick steps Lenis, the walk spring, then the R3F render (Experience sets loop.render).
// Seconds throughout; dt is clamped to 1/30 s so a long frame or a hidden tab can't fling the springs.
export const loop = { t: 0, paused: false, render: (_t: number) => {} }
// One wheel notch moves at most 2% of the line, so a fast mouse can't skip a station's content; trackpad deltas are far smaller.
let lastInput = 0
let snapped = true
let dir = 0 // the last input's direction: 1 down the line, -1 back up
// A nav jump is already an eased tween: the camera follows it directly (the spring would add ~1 s of tail).
let jumping = false
const endJump = () => {
  jumping = false
  if (useStore.getState().navTarget !== null) useStore.setState({ navTarget: null })
}
function clampWheel(d: { deltaY: number; event: Event }) {
  lastInput = performance.now()
  snapped = false
  dir = Math.sign(d.deltaY) || dir
  endJump()
  if (d.event.type !== 'wheel' || !lenis.limit) return
  const p = toP(lenis.targetScroll / lenis.limit)
  const max = (toS(Math.min(1, p + 0.02)) - toS(p)) * lenis.limit || 0.02 * lenis.limit
  d.deltaY = Math.max(-max, Math.min(max, d.deltaY))
}
// Soft snap: 400 ms after the last input, a rest within 1.5% short of a station start eases onto it. Only one still ahead:
// a wheel notch can be under 1.5%, so snapping back to the station just left pinned the page there (WORK never came back).
function snap() {
  if (snapped || !lenis.limit || lenis.isScrolling || useStore.getState().lite || performance.now() - lastInput < 400) return
  snapped = true
  if (useStore.getState().caseSlug) return
  const p = toP(lenis.targetScroll / lenis.limit)
  const s = stations.find((st) => (st.start - p) * dir > 0.001 && (st.start - p) * dir < 0.015)
  if (s) lenis.scrollTo(Math.ceil(toS(s.start) * lenis.limit) + (s.start ? 1 : 0), { duration: 0.6 })
}

// The static page has its own section heights: the active station is the last section whose top passed a third of the screen.
// Its order differs from the walk's (work comes first), so compare positions, not indexes.
const liteStation = () => {
  const tops = stations.map((s, i) => (i ? document.getElementById(s.id)?.getBoundingClientRect().top ?? Infinity : -1e6))
  return tops.reduce((b, y, i) => (y < innerHeight / 3 && y > tops[b] ? i : b), 0)
}

export function step(dt: number) {
  loop.t += Math.min(dt, 1 / 30)
  lenis.raf(loop.t * 1000)
  const to = lenis.limit ? toP(lenis.progress) : 0
  if (jumping && dt > 0) (walk.v = (to - walk.p) / Math.min(dt, 1 / 30)), (walk.p = to)
  else spring(to, Math.min(dt, 1 / 30))
  const r = lenis.limit ? toR(lenis.progress) : 0
  walk.r = Math.abs(r - walk.r) < 1e-4 ? r : walk.r + (r - walk.r) * (1 - Math.exp(-4 * Math.min(dt, 1 / 30)))
  const st = useStore.getState()
  const up = st.lite ? 0 : walk.r // the static page has no crane shot: its END line would print over the contact card
  if (up > 0.15 !== st.rising || up > 0.85 !== st.aerial) useStore.setState({ rising: up > 0.15, aerial: up > 0.85 })
  if (walk.p !== st.progress) st.lite ? useStore.setState({ progress: walk.p, activeStation: liteStation() }) : st.setProgress(walk.p)
  loop.render(loop.t)
}
// Time comes from the display's own frame clock. GSAP's is Date.now() at callback time: whole milliseconds plus however late
// the callback ran, so at a constant speed every frame moved a slightly wrong distance (4% on average, seen as judder).
const frameTime = () => Number(document.timeline.currentTime ?? performance.now())
let last = frameTime()
const tick = () => {
  const now = frameTime(), dt = (now - last) / 1000
  last = now
  if (!loop.paused) step(dt), snap()
}
gsap.ticker.add(tick)
gsap.ticker.lagSmoothing(0)

const fromHash = stations.findIndex((s) => '#' + s.id === location.hash)
export function enterSite() {
  lenis.resize()
  lenis.start()
  if (enterDeep()) return
  if (fromHash > 0) return scrollToStation(fromHash)
  // no hash: always the entrance, even if the browser restored the last scroll on reload
  lenis.scrollTo(0, { immediate: true, force: true })
  walk.p = walk.v = 0
}

const expoInOut = gsap.parseEase('expo.inOut')
// +1 px past the line so float rounding can't leave progress a hair short of the station.
// WORK lands in front of the project block, CONTACT at the very end where the crate opens.
// 1.2 s for a neighbour, up to 1.8 s for half the line or more.
export function scrollToStation(i: number) {
  if (document.documentElement.classList.contains('no-webgl')) return lenis.scrollTo(i ? '#' + stations[i].id : 0, { duration: 1.2, offset: -96 }) // clear of the fixed top bar
  const to = i ? Math.ceil(toS(i === 4 ? (isMobile ? stations[4].start : WORK_LAND) : i === 5 ? 1 : stations[i].start) * lenis.limit) + 1 : 0
  const far = Math.abs(toP(to / lenis.limit) - walk.p)
  if (far < 0.002) return
  jumping = true
  useStore.setState({ navTarget: i })
  lenis.scrollTo(to, { duration: 1.2 + 0.6 * Math.min(1, far / 0.5), easing: expoInOut, onComplete: () => ((walk.v = 0), endJump()) }) // landed: no speed left for the spring to overshoot with
}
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
  lastInput = performance.now()
  snapped = false
  if (by !== undefined) (dir = Math.sign(by)), endJump(), lenis.scrollTo(lenis.targetScroll + by, { duration: 0.9 })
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

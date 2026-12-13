import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { stations } from '../data/content'
import { useStore } from '../store/useStore'

gsap.registerPlugin(ScrollTrigger)
history.scrollRestoration = 'manual' // the walk always starts at the entrance

// Created stopped: the 900vh spacer isn't rendered yet, so limit is 0 until enterSite() re-measures.
export const lenis = new Lenis()
lenis.stop()
lenis.on('scroll', (l: Lenis) => {
  ScrollTrigger.update()
  useStore.getState().setProgress(l.limit ? l.progress : 0)
})

// One clock: the GSAP ticker drives Lenis here; Experience adds the R3F render after it.
const tick = (t: number) => lenis.raf(t * 1000)
gsap.ticker.add(tick)
gsap.ticker.lagSmoothing(0)

const fromHash = stations.findIndex((s) => '#' + s.id === location.hash)
export function enterSite() {
  lenis.resize()
  ScrollTrigger.refresh()
  lenis.start()
  if (fromHash > 0) scrollToStation(fromHash)
}

const expoInOut = gsap.parseEase('expo.inOut')
// +1 px past the line so float rounding can't leave progress a hair short of the station
export const scrollToStation = (i: number) =>
  document.documentElement.classList.contains('no-webgl')
    ? lenis.scrollTo(i ? '#' + stations[i].id : 0, { duration: 1.2 })
    : lenis.scrollTo(i ? Math.ceil(stations[i].start * lenis.limit) + 1 : 0, { duration: 1.8, easing: expoInOut })

// Keyboard walk: arrows/space/page keys step 8% of the line, Home/End jump, 1–6 go to a station.
function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented || !useStore.getState().entered || e.metaKey || e.ctrlKey || e.altKey) return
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
  if (s.entered && s.activeStation !== prev.activeStation)
    history.replaceState(null, '', s.activeStation ? '#' + stations[s.activeStation].id : location.pathname + location.search)
})

import.meta.hot?.dispose(() => {
  gsap.ticker.remove(tick)
  removeEventListener('keydown', onKey)
  unsub()
  lenis.destroy()
})

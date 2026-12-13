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

export function enterSite() {
  lenis.resize()
  ScrollTrigger.refresh()
  lenis.start()
}

export const scrollToStation = (i: number) =>
  lenis.scrollTo(stations[i].start * lenis.limit, { duration: 1.6 })

import.meta.hot?.dispose(() => {
  gsap.ticker.remove(tick)
  lenis.destroy()
})

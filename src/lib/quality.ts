import { useStore } from '../store/useStore'
import { finePointer, renderer, startLight } from './device'

// detect-gpu's own benchmark lists, served from this site instead of its CDN; only the visitor's GPU family is fetched
const lists = import.meta.glob<{ default: unknown[] }>('/node_modules/detect-gpu/dist/benchmarks/d-*.json')

// HIGH: a desktop with a strong GPU. Everything else, and any failure here, stays on today's settings. ?quality=low forces that.
export async function detectQuality() {
  if (startLight || !finePointer || new URLSearchParams(location.search).get('quality') === 'low') return
  const nav = navigator as Navigator & { deviceMemory?: number; brave?: unknown }
  if ((nav.deviceMemory ?? 8) < 4 || (!nav.brave && nav.hardwareConcurrency < 4)) return // Brave randomises the core count
  // the lists stop before the newer Apple chips (M5 comes back as an unknown), and every M-series is fast enough
  let high = /apple m\d/i.test(renderer)
  if (!high) {
    const { getGPUTier } = await import('detect-gpu')
    const loadBenchmarks = async (file: string) => ((await lists[`/node_modules/detect-gpu/dist/benchmarks/${file}`]()).default.slice(1) as never) // [0] is the list's version
    high = (await getGPUTier({ override: { renderer, isMobile: false, loadBenchmarks } })).tier >= 2
  }
  if (high) useStore.setState({ high })
}

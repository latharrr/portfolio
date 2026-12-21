import { useStore } from '../store/useStore'
import { finePointer, renderer, startLight } from './device'

const lists = import.meta.glob<{ default: unknown[] }>('/node_modules/detect-gpu/dist/benchmarks/d-*.json')

// Sharper tier (dpr 2, 2048 board prints) for any desktop that can carry it. The GPU name is not required: Brave reports
// "Brave" and Safari "Apple GPU", so only a GPU detect-gpu has benchmarked as weak (tier 0–1) is held back. The
// PerformanceMonitor in Experience.tsx still drops to the standard tier for the session if fps sinks.
export async function detectQuality() {
  const q = new URLSearchParams(location.search).get('quality')
  if (q === 'high') return useStore.setState({ high: true })
  if (q === 'low' || startLight || !finePointer) return
  const nav = navigator as Navigator & { deviceMemory?: number; brave?: unknown }
  const ua = navigator.userAgent
  if (/Mobi|Android|iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)) return // iPadOS says Macintosh
  if (!nav.brave && ((nav.deviceMemory ?? 8) < 4 || nav.hardwareConcurrency < 4)) return // Brave randomises both, down to 2
  const { getGPUTier } = await import('detect-gpu')
  const loadBenchmarks = async (file: string) => ((await lists[`/node_modules/detect-gpu/dist/benchmarks/${file}`]()).default.slice(1) as never)
  const t = await getGPUTier({ override: { renderer, isMobile: false, loadBenchmarks } })
  if (t.type === 'BLOCKLISTED' || (t.type === 'BENCHMARK' && t.tier < 2)) return
  useStore.setState({ high: true })
}

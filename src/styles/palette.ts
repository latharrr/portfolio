import { LINE_LENGTH_M, stations } from '../data/content'

// 8.6 "Light Rooms": the one source of truth for colour. Geometry is matte Paper; each room's colour comes from light.
// Rooms are written in OKLCH, converted to sRGB here, and crossfade in OKLCH (an RGB mix greys out between complements).
export type LCH = [number, number, number] // L 0–1, chroma, hue in degrees
export type RGB = [number, number, number] // linear sRGB 0–1

const D = Math.PI / 180
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const sm = (x: number) => ((x = clamp01(x)), x * x * (3 - 2 * x))

// OKLab ↔ linear sRGB (Björn Ottosson's matrices)
function labToLin(L: number, a: number, b: number): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}
const fits = (c: RGB) => c.every((v) => v > -1e-4 && v < 1 + 1e-4)
// Gamut mapping: keep L and h, lower C until the colour fits in sRGB (bisection).
export function lin([L, C, h]: LCH): RGB {
  const at = (c: number) => labToLin(Math.min(L, 1), c * Math.cos(h * D), c * Math.sin(h * D))
  let c = at(C)
  if (!fits(c)) {
    let lo = 0, hi = C
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2
      if (fits(at(mid))) lo = mid
      else hi = mid
    }
    c = at(lo)
  }
  return c.map(clamp01) as RGB
}
const enc = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
const dec = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
export const hex = (c: LCH) => '#' + lin(c).map((v) => Math.round(enc(v) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()
export function lch(h: string): LCH {
  const [r, g, b] = [1, 3, 5].map((i) => dec(parseInt(h.slice(i, i + 2), 16) / 255))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) / D + 360) % 360]
}
// Interpolate in OKLCH along the short way round the hue wheel; a near-grey end borrows the other end's hue.
export function mix(a: LCH, b: LCH, k: number): LCH {
  const ha = a[1] < 0.03 ? b[2] : a[2], hb = b[1] < 0.03 ? a[2] : b[2]
  const dh = ((hb - ha + 540) % 360) - 180
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (ha + dh * k + 360) % 360]
}
// WCAG 2 contrast ratio of two linear-sRGB colours
const lum = (c: RGB) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
export const contrast = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

// ---------- neutrals ----------
export const PAPER = '#F7F5F0'
export const INK = '#14141A'
export const MIST = '#EDEBE6'
const PAPER_L = lch(PAPER), INK_L = lch(INK)
// Ink or Paper on a background: whichever has the higher WCAG ratio
export const textOn = (bg: LCH) => (contrast(lin(INK_L), lin(bg)) >= contrast(lin(PAPER_L), lin(bg)) ? INK : PAPER)

// Every colour of the 3D world goes through this: HSL saturation × SAT, hue and lightness untouched (in HSL that is a pull
// toward the mid-grey of the same lightness). The cream UI panels are neutrals above and never pass here.
const SAT = 0.82
export const soft = (c: LCH): LCH => {
  const v = lin(c).map(enc), g = (Math.max(...v) + Math.min(...v)) / 2
  return lch('#' + v.map((x) => Math.round((g + (x - g) * SAT) * 255).toString(16).padStart(2, '0')).join(''))
}

// ---------- rooms: same lightness/chroma family, the hue walks the wheel along the path ----------
export const COBALT = soft([0.55, 0.25, 264])
export const SUN = soft([0.88, 0.17, 95])
const SUN_LIGHT = soft([0.82, 0.19, 90]) // 8.7: WORK's lights, deeper than the Sun swatch
const OCHRE = soft([0.45, 0.12, 75]) // WORK's DEEP: warm ochre-brown walls
const EMBER = soft([0.36, 0.1, 45]) // SHIPPED's DEEP: warm brown-orange
export const TANGERINE = soft([0.7, 0.2, 45])
export const MAGENTA = soft([0.63, 0.26, 355])
export const VIOLET = soft([0.55, 0.25, 295])
export const CORAL = soft([0.72, 0.18, 35])
export const GOLD = soft([0.82, 0.16, 75])
export const LIME = soft(lch('#C6FF3D'))
export const PEACH = soft(lch('#FFB38A'))

// Indexed like data/content.ts stations. key = the colour of the 3D key light (the accent, except WORK's Ink accent,
// which as a light would be darkness: there the key is Paper). ev = exposure in stops (WORK's yellow would clip).
type Room = { name: string; room: LCH; to?: LCH; accent: LCH; key?: LCH; ev?: number; deep?: LCH }
export const ROOMS: Room[] = [
  { name: 'Cobalt', room: COBALT, accent: SUN },
  { name: 'Tangerine', room: TANGERINE, accent: COBALT },
  { name: 'Magenta', room: MAGENTA, accent: LIME },
  { name: 'Violet', room: VIOLET, accent: PEACH },
  { name: 'Sun', room: SUN_LIGHT, accent: INK_L, key: SUN_LIGHT, ev: -0.6, deep: OCHRE },
  { name: 'Coral→Gold', room: CORAL, to: GOLD, accent: COBALT, deep: EMBER },
]

const S = stations.map((s) => s.start)
export const FADE = 10 / LINE_LENGTH_M // crossfade: 10 m centred on each station's doorway arch
const own = (i: number, t: number) => {
  const r = ROOMS[i]
  return r.to ? mix(r.room, r.to, sm((t - S[i]) / (1 - S[i]))) : r.room // SHIPPED walks coral → gold to the end
}
const nextOf = (i: number, t: number) => (i < ROOMS.length - 1 ? own(i + 1, t) : (ROOMS[i].to ?? ROOMS[i].room))
export const darker = (c: LCH): LCH => [c[0] * 0.8, c[1], c[2]]

export type RoomState = { room: LCH; accent: LCH; key: LCH; next: LCH; ev: number; i: number; k: number }
let last = NaN, memo: RoomState
// Room state at line fraction t: a 10 m OKLCH crossfade around each station start.
export function roomAt(t: number): RoomState {
  if (t === last) return memo
  let i = 0
  while (i < S.length - 1 && t >= S[i + 1] - FADE / 2) i++
  const k = i ? sm((t - S[i] + FADE / 2) / FADE) : 1
  const j = Math.max(0, i - 1), a = ROOMS[j], b = ROOMS[i]
  last = t
  return (memo = {
    room: mix(own(j, t), own(i, t), k),
    accent: mix(a.accent, b.accent, k),
    key: mix(a.key ?? a.accent, b.key ?? b.accent, k),
    next: mix(nextOf(j, t), nextOf(i, t), k),
    ev: (a.ev ?? 0) + ((b.ev ?? 0) - (a.ev ?? 0)) * k,
    i,
    k,
  })
}
// The colour a doorway arch (or any fixed point) owns: its station's room, half/half exactly on a station start.
export const roomOwn = (u: number) => own(Math.max(0, S.findLastIndex((s) => u >= s)), u)
// 8.7 values: DEEP = the room hue at L 0.34 (fins, columns, floor runner), LIGHT = near-white tinted toward a hue (the opening ahead).
export const deepOwn = (u: number): LCH => {
  const i = Math.max(0, S.findLastIndex((s) => u >= s)), r = ROOMS[i]
  return r.deep ?? [0.34, Math.min(r.room[1], 0.16 * SAT), r.room[2]]
}
export const lightOf = (c: LCH): LCH => [0.95, Math.min(c[1], 0.05), c[2]]

// Neutral type colours for canvas-drawn text (cards, captions) and the CSS fallbacks.
export const T = { paper: PAPER, ink: INK, mist: MIST, secondary: '#55565E', mono: '#6B6C73', fogNear: 25, fogFar: 140 } as const
export const css: Record<string, string> = {
  '--bg': PAPER,
  '--fg': INK,
  '--ink': INK,
  '--paper': PAPER,
  '--secondary': T.secondary,
  '--mono-ink': T.mono,
}

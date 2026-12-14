// 8.5 "Daylight Gallery": the one source of truth for colour. main.tsx copies `css` onto :root as custom properties;
// the 3D scene imports the same values. Stations differ by light, never by hue.
export const T = {
  skyHorizon: '#DDE2E8',
  skyZenith: '#F6F7F8',
  fog: '#E9ECEF',
  fogNear: 25,
  fogFar: 140,
  floor: '#D9DCE0',
  arch: '#F2F1EE',
  strip: '#FFB86B', // the only emissive besides the finale
  navy: '#0B1530',
  ink: '#111317',
  secondary: '#5B6270',
  mono: '#6B7280',
  accent: '#FFB86B',
  paper: '#F6F7F8',
  dust: '#8A847C',
} as const

// Per-station daylight, indexed like data/content.ts stations. el/az in degrees (az 0 = from the line's start, +x side).
export type Mood = { el: number; az: number; i: number; color: string; hemi: number }
export const moods: Mood[] = [
  { el: 14, az: 60, i: 2.2, color: '#FFE6CC', hemi: 0.8 }, // HOME: morning low sun
  { el: 55, az: 30, i: 1.3, color: '#F4F6FA', hemi: 1.15 }, // ABOUT: soft overcast
  { el: 62, az: -20, i: 1.9, color: '#EEF3FF', hemi: 1.0 }, // STACK: cool skylight
  { el: 11, az: -70, i: 2.4, color: '#FFEBD2', hemi: 0.75 }, // EXPERIENCE: long shadows
  { el: 70, az: 10, i: 2.2, color: '#FFF4E5', hemi: 1.05 }, // WORK: bright gallery light
  { el: 7, az: 80, i: 2.6, color: '#FFC98F', hemi: 0.7 }, // SHIPPED: golden hour
]

export const css: Record<string, string> = {
  '--bg': T.paper,
  '--fg': T.ink,
  '--ink': T.ink,
  '--secondary': T.secondary,
  '--mono-ink': T.mono,
  '--accent': T.accent,
  '--navy': T.navy,
  '--paper': T.paper,
}

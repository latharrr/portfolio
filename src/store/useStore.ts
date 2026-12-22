import { create } from 'zustand'
import { stack, stations } from '../data/content'
import { lite } from '../lib/device'

export const stationAt = (p: number) => Math.max(0, stations.findLastIndex((s) => p >= s.start)) // a spring can dip a hair below 0

type State = {
  progress: number
  sceneReady: boolean
  entered: boolean // boot loader gone: hero copy reveals
  loadProgress: number // drei useProgress, mirrored by the 3D chunk
  loading: boolean
  activeStation: number
  navTarget: number | null // a nav jump's destination: the bar marks it while the camera is still flying
  sound: boolean
  viewMode: 'slider' | 'list'
  chip: number // STACK filter, shared by the HTML chips and the 3D tags
  tip: { text: string; x: number; y: number } | null // 3D tag hover tooltip
  cursor: string // forced cursor-ring label (3D tile hover: VIEW)
  caseSlug: string | null // open case study (lib/route.ts)
  flip: boolean // the case opened from a wall tile: the overlay waits for the WebGL FLIP
  high: boolean // sharper render tier (lib/quality.ts): starts false, may go true once at startup, drops back for good
  covered: boolean // case overlay fully opaque: the 3D frame is skipped
  lite: boolean // the static 2D page (lib/device.ts); the footer toggle can switch it on live
  shipped: boolean // finale: the crate lid is open (p ≥ 0.97); the contact card follows it
  rising: boolean // the aerial ending has begun: the contact card steps aside
  aerial: boolean // the crane is up over the whole corridor: "Back to start" shows
  played: boolean // a ball has been thrown (Play.tsx)
  caught: number // thrown balls that landed in the crate
  sealed: boolean // the email pill is hovered/focused or just copied: the lid shuts and SHIPPED is stamped on it
  setProgress: (p: number) => void
  toggleSound: () => void
  setViewMode: (m: State['viewMode']) => void
}

export const useStore = create<State>((set) => ({
  progress: 0,
  sceneReady: false,
  entered: false,
  loadProgress: 0,
  loading: false,
  activeStation: 0,
  navTarget: null,
  sound: (() => {
    try {
      return localStorage.getItem('sound') === '1'
    } catch {
      return false
    }
  })(),
  viewMode: 'slider',
  chip: stack.defaultChip,
  tip: null,
  cursor: '',
  caseSlug: null,
  flip: false,
  high: false,
  covered: false,
  lite,
  shipped: false,
  sealed: false,
  played: false,
  caught: 0,
  rising: false,
  aerial: false,
  setProgress: (progress) => set({ progress, activeStation: stationAt(progress) }),
  toggleSound: () =>
    set((s) => {
      try {
        localStorage.setItem('sound', s.sound ? '0' : '1')
      } catch {
        // private mode: the choice lasts this visit only
      }
      return { sound: !s.sound }
    }),
  setViewMode: (viewMode) => set({ viewMode }),
}))

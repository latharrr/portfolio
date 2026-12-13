import { create } from 'zustand'
import { stack, stations } from '../data/content'

export const stationAt = (p: number) => stations.findLastIndex((s) => p >= s.start)

type State = {
  progress: number
  sceneReady: boolean
  entered: boolean // boot loader gone: hero copy reveals
  loadProgress: number // drei useProgress, mirrored by the 3D chunk
  loading: boolean
  activeStation: number
  sound: boolean
  viewMode: 'slider' | 'list'
  chip: number // STACK filter, shared by the HTML chips and the 3D tags
  tip: { text: string; x: number; y: number } | null // 3D tag hover tooltip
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
  sound: false,
  viewMode: 'slider',
  chip: stack.defaultChip,
  tip: null,
  setProgress: (progress) => set({ progress, activeStation: stationAt(progress) }),
  toggleSound: () => set((s) => ({ sound: !s.sound })),
  setViewMode: (viewMode) => set({ viewMode }),
}))

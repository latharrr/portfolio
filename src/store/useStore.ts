import { create } from 'zustand'
import { stations } from '../data/content'

export const stationAt = (p: number) => stations.findLastIndex((s) => p >= s.start)

type State = {
  progress: number
  activeStation: number
  sound: boolean
  viewMode: 'slider' | 'list'
  setProgress: (p: number) => void
  toggleSound: () => void
  setViewMode: (m: State['viewMode']) => void
}

export const useStore = create<State>((set) => ({
  progress: 0,
  activeStation: 0,
  sound: false,
  viewMode: 'slider',
  setProgress: (progress) => set({ progress, activeStation: stationAt(progress) }),
  toggleSound: () => set((s) => ({ sound: !s.sound })),
  setViewMode: (viewMode) => set({ viewMode }),
}))

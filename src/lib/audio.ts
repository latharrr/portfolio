import { useStore } from '../store/useStore'

let ctx: AudioContext | undefined
export const audioCtx = () => ctx

// Unlock audio inside a user gesture so sound can start instantly later. Nothing plays: sound is off by default.
export function primeAudio() {
  try {
    ctx ??= new AudioContext()
    const c = ctx
    // the resume settles later: if sound is still off by then, park the context again (ENTER never starts sound)
    void c.resume().then(() => void (!(useStore.getState().entered && useStore.getState().sound) && c.suspend()))
  } catch {
    // no Web Audio: the site stays silent
  }
}

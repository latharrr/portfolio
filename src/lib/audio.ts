let ctx: AudioContext | undefined
export const audioCtx = () => ctx

// Unlock audio inside a user gesture so sound can start instantly later. Nothing plays: sound is off by default.
export function primeAudio() {
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
  } catch {
    // no Web Audio: the site stays silent
  }
}

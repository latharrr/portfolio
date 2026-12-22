import gsap from 'gsap'
import { useStore } from '../store/useStore'
import { audioCtx, primeAudio } from './audio'
import { walk } from './lenis'

// Off by default; nothing is fetched until the visitor turns sound on, after ENTER. The music is one 40 s loop in three stems
// (tools/make-music.py: A major, 96 BPM) that play in step and are remixed room by room. Everything else is a small mallet or
// a wood tap tuned to the same scale, so whatever the visitor plays fits the tune. Muted = the AudioContext is suspended.
type Kind = 'tick' | 'click' | 'whoosh' | 'open'
type Engine = { play: (k: Kind) => void; note: (i: number, vel: number) => void; frame: () => void; fade: (to: number) => void }

const debug = location.search.includes('debug')
const log = (...a: unknown[]) => debug && console.info('[sound]', ...a)
const STEMS = ['keys', 'groove', 'tune'], LOOP = 40, PRE = 0.1 // as in make-music.py
const MIX = [[1, 0.6, 0.9], [1, 0.85, 0.6], [1, 1, 0.8], [1, 1, 0.6], [0.8, 0.8, 0.45], [1, 0.35, 1]] // HOME … CONTACT
const SCALE = [0, 2, 4, 7, 9, 12] // A major pentatonic, semitones above A
let engine: Engine | undefined
let on = false
let lastTick = 0

function build(ctx: AudioContext) {
  const gain = (v: number, to: AudioNode) => {
    const g = new GainNode(ctx, { gain: v })
    g.connect(to)
    return g
  }
  const meter = new AnalyserNode(ctx, { fftSize: 2048 })
  const limit = new DynamicsCompressorNode(ctx, { threshold: -12, ratio: 8, attack: 0.003, release: 0.2 })
  limit.connect(meter).connect(ctx.destination)
  const master = gain(0, limit)

  // music
  const door = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 18000, Q: 0.3 }) // a case study closes a door on it
  door.connect(gain(0.42, master))
  const stems = STEMS.map(() => gain(0, door))
  Promise.all(STEMS.map(async (n) => ctx.decodeAudioData(await (await fetch(`/media/music/${n}.m4a`)).arrayBuffer())))
    .then((bufs) => {
      const at = ctx.currentTime + 0.05
      bufs.forEach((buffer, i) => {
        const src = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: PRE, loopEnd: PRE + LOOP })
        src.connect(stems[i])
        src.start(at, PRE)
      })
      log('music')
    })
    .catch((e) => log('no music', e)) // the taps still work

  // effects: two buffers made here, played at other speeds for other pitches
  const fx = gain(0.5, master)
  const echo = new DelayNode(ctx, { delayTime: 0.31 }), send = gain(0.3, echo)
  echo.connect(gain(0.35, echo)), echo.connect(fx)
  const make = (secs: number, f: (t: number) => number) => {
    const b = new AudioBuffer({ length: secs * ctx.sampleRate, sampleRate: ctx.sampleRate }), d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = f(i / ctx.sampleRate) * Math.min(1, i / 60) * Math.min(1, (d.length - i) / 400)
    return b
  }
  const sin = (f: number, t: number) => Math.sin(2 * Math.PI * f * t)
  const mallet = make(1.4, (t) => sin(440, t) * Math.exp(-4.5 * t) + 0.28 * sin(880, t) * Math.exp(-8 * t) + 0.3 * sin(2376, t) * Math.exp(-28 * t))
  const wood = make(0.12, (t) => sin(880, t) * Math.exp(-55 * t) + 0.5 * sin(2130, t) * Math.exp(-90 * t))
  const hiss = make(1.2, () => Math.random() * 2 - 1)
  const hit = (buffer: AudioBuffer, semis: number, vol: number, wait = 0, wet = true) => {
    const src = new AudioBufferSourceNode(ctx, { buffer, playbackRate: 2 ** (semis / 12) }), g = gain(vol, fx)
    wet && g.connect(send)
    src.connect(g)
    src.start(ctx.currentTime + wait)
  }

  let next = 0
  engine = {
    play(k) {
      if (k === 'tick') hit(wood, SCALE[(Math.random() * 5) | 0], 0.16, 0, false)
      if (k === 'click') hit(wood, -5, 0.4, 0, false), hit(mallet, 12, 0.16, 0.02)
      if (k === 'open') [0, 4, 7, 12, 16, 19].forEach((n, i) => hit(mallet, n, 0.34, i * 0.075))
      if (k === 'whoosh') {
        const t = ctx.currentTime, src = new AudioBufferSourceNode(ctx, { buffer: hiss }), g = gain(0, fx)
        const bp = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 500, Q: 1.2 })
        bp.frequency.setValueAtTime(500, t), bp.frequency.exponentialRampToValueAtTime(3600, t + 0.5)
        g.gain.setValueAtTime(0, t), g.gain.linearRampToValueAtTime(0.22, t + 0.18), g.gain.linearRampToValueAtTime(0, t + 0.6)
        src.connect(bp).connect(g)
        src.start(t, 0, 0.7)
      }
    },
    note(i, vel) {
      const k = i % 10 // up five, over the octave, and back down: neighbours always step, never leap
      hit(mallet, SCALE[k < 5 ? k : 10 - k], 0.14 + 0.5 * vel)
    },
    frame() {
      const now = performance.now()
      if (now < next) return
      next = now + 100 // the mix glides; 10 updates a second is plenty
      const s = useStore.getState(), t = ctx.currentTime, run = Math.min(0.4, Math.abs(walk.v) * 4) // the beat picks up with the pace
      stems.forEach((g, i) => g.gain.setTargetAtTime(MIX[s.activeStation][i] + (i === 1 ? run : 0), t, 0.6))
      door.frequency.setTargetAtTime(s.caseSlug ? 750 : 18000, t, 0.25)
      if (debug && now % 1000 < 100) {
        const d = new Float32Array(meter.fftSize)
        meter.getFloatTimeDomainData(d)
        log('dBFS', (20 * Math.log10(Math.max(1e-6, ...d.map(Math.abs)))).toFixed(1), 'ctx', ctx.state)
      }
    },
    fade: (to) => void master.gain.setTargetAtTime(to, ctx.currentTime, to ? 0.5 : 0.06),
  }
}

async function apply(want: boolean) {
  on = want
  if (want && !audioCtx() && navigator.userActivation?.isActive) primeAudio() // the loader opened by itself: this click is the first gesture
  const ctx = audioCtx()
  if (!ctx) {
    // repeat visit skipped the ENTER click: a remembered "on" waits for the visitor's first gesture
    if (want) for (const t of ['pointerdown', 'keydown']) addEventListener(t, unlock, { once: true, capture: true })
    return
  }
  if (!want) {
    if (engine && ctx.state === 'running') engine.fade(0), await new Promise((r) => setTimeout(r, 300))
    if (!on && ctx.state === 'running') await ctx.suspend()
    log('muted, ctx', ctx.state)
    return
  }
  if (!engine) build(ctx)
  if (!document.hidden) await ctx.resume()
  if (on) engine!.fade(1)
  log('on, ctx', ctx.state)
}

function unlock() {
  ;['pointerdown', 'keydown'].forEach((t) => removeEventListener(t, unlock, { capture: true }))
  primeAudio()
  if (on) void apply(true)
}

export function sfx(k: Kind) {
  if (!on || !engine) return
  if (k === 'tick') {
    const now = performance.now()
    if (now - lastTick < 80) return // ≤ 1 hover tick per 80 ms
    lastTick = now
  }
  engine.play(k)
}

let lastNote = 0
export function note(i: number, vel: number) {
  const now = performance.now()
  if (!on || !engine || now - lastNote < 28) return // a fast sweep is a run, not one smeared chord
  lastNote = now
  engine.note(i, vel)
}

gsap.ticker.add(() => void (on && engine?.frame()))

// sound only ever starts after ENTER (entered) and with the pill on
useStore.subscribe((s, prev) => {
  const want = s.entered && s.sound
  if (want !== (prev.entered && prev.sound) || (s.entered && !prev.entered)) void apply(want) // at ENTER a muted ctx is suspended
})
document.addEventListener('visibilitychange', () => {
  const ctx = audioCtx()
  if (!ctx || !on) return
  void (document.hidden ? ctx.suspend() : ctx.resume())
})
// UI one-shots, delegated: hover tick on nav/pills, click on any button or link
document.addEventListener('pointerover', (e) => {
  const t = (e.target as Element).closest?.('.nav a, .pill, .chip')
  if (t && !t.contains(e.relatedTarget as Node)) sfx('tick')
})
document.addEventListener('click', (e) => (e.target as Element).closest?.('button, a') && sfx('click'), true)

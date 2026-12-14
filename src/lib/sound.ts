import gsap from 'gsap'
import { useStore } from '../store/useStore'
import { audioCtx, primeAudio } from './audio'
import { walk } from './lenis'

// 8.2 sound. Off by default; Tone.js is loaded only the first time the visitor turns sound on, after ENTER.
// Everything is synthesized: a warm drone (2 detuned sines + pink noise through one lowpass whose cutoff follows
// walk speed and the station) and four UI one-shots. Muted = the AudioContext is suspended, so nothing reaches the output.
type Kind = 'tick' | 'click' | 'whoosh' | 'open'
type Engine = { play: (k: Kind) => void; station: (i: number) => void; frame: () => void }

const debug = location.search.includes('debug')
const log = (...a: unknown[]) => debug && console.info('[sound]', ...a)
const CUTOFF = [180, 260, 340, 420, 900, 560] // HOME darkest … WORK brightest, per station
let engine: Engine | undefined
let loading: Promise<void> | undefined
let on = false
let lastTick = 0

async function build() {
  const Tone = await import('tone')
  Tone.setContext(audioCtx()!)
  const out = new Tone.Volume(-24).toDestination() // master −24 dB
  const meter = new Tone.Meter({ normalRange: false, smoothing: 0.8 })
  Tone.getDestination().connect(meter)
  const lp = new Tone.Filter(CUTOFF[0], 'lowpass', -24).connect(out)
  const a = new Tone.Oscillator(55, 'sine').connect(lp)
  const b = new Tone.Oscillator(55 * 1.007, 'sine').connect(lp) // ~0.4 Hz beat
  const n = new Tone.Noise('pink').connect(lp)
  a.volume.value = b.volume.value = -6
  n.volume.value = -20
  ;[a, b, n].forEach((s) => s.start())

  const ui = new Tone.Volume(-14).connect(out) // one-shots sit above the drone, still well under 0 dBFS
  const tick = new Tone.Synth({ oscillator: { type: 'sine' }, envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.02 } }).connect(ui)
  const click = new Tone.MembraneSynth({ pitchDecay: 0.01, octaves: 3, envelope: { attack: 0.001, decay: 0.08, sustain: 0 } }).connect(ui)
  const bp = new Tone.Filter(500, 'bandpass', -12).connect(ui)
  const air = new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.35, decay: 0.5, sustain: 0, release: 0.2 } }).connect(bp)
  const thud = new Tone.MembraneSynth({ pitchDecay: 0.08, octaves: 4, envelope: { attack: 0.002, decay: 0.5, sustain: 0 } }).connect(ui)
  const verb = new Tone.FeedbackDelay(0.18, 0.45).connect(ui)
  const shimmer = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.01, decay: 0.6, sustain: 0, release: 0.4 } }).connect(verb)
  shimmer.volume.value = -10

  let base = CUTOFF[0]
  let next = 0
  engine = {
    play(k) {
      const t = Tone.now()
      if (k === 'tick') tick.triggerAttackRelease(2400, 0.03, t, 0.25)
      if (k === 'click') click.triggerAttackRelease(180, 0.06, t, 0.5)
      if (k === 'whoosh') (air.triggerAttackRelease(0.9, t), bp.frequency.setValueAtTime(400, t), bp.frequency.exponentialRampToValueAtTime(3200, t + 0.9))
      if (k === 'open') (thud.triggerAttackRelease(55, 0.4, t, 0.9), ['E6', 'B6', 'E7', 'G#7'].forEach((m, i) => shimmer.triggerAttackRelease(m, 0.3, t + 0.12 + i * 0.07, 0.3)))
    },
    station(i) {
      base = CUTOFF[i] ?? base
    },
    frame() {
      const now = performance.now()
      if (now < next) return
      next = now + 100 // the cutoff glides; 10 updates a second is plenty
      lp.frequency.setTargetAtTime(base + Math.min(Math.abs(walk.v) * 12000, 1400), Tone.now(), 0.25)
      if (debug && now % 1000 < 100) log('meter dBFS', Number(meter.getValue()).toFixed(1), 'ctx', Tone.getContext().state)
    },
  }
  engine.station(useStore.getState().activeStation)
}

async function apply(want: boolean) {
  on = want
  const ctx = audioCtx()
  if (!ctx) {
    // repeat visit skipped the ENTER click: a remembered "on" waits for the visitor's first gesture
    if (want) for (const t of ['pointerdown', 'keydown']) addEventListener(t, unlock, { once: true, capture: true })
    return
  }
  if (!want) {
    if (ctx.state === 'running') await ctx.suspend()
    log('muted, ctx', ctx.state)
    return
  }
  loading ??= build().catch((e) => void log('failed', e))
  await loading
  if (on && !document.hidden) await ctx.resume()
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

gsap.ticker.add(() => void (on && engine?.frame()))

// sound only ever starts after ENTER (entered) and with the pill on
useStore.subscribe((s, prev) => {
  const want = s.entered && s.sound
  if (want !== (prev.entered && prev.sound) || (s.entered && !prev.entered)) void apply(want) // at ENTER a muted ctx is suspended
  if (s.activeStation !== prev.activeStation) engine?.station(s.activeStation)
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

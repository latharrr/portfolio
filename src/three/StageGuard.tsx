import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useStore } from '../store/useStore'

// Fail safe for the stage. A machine can report WebGL and still draw nothing: a lost context, a driver that
// silently stops, a phone that runs out of GPU memory. The visitor must never be left looking at a blank canvas.
// Nothing here changes the design: it flips the same `lite` flag the no-WebGL path already uses, so the headline,
// the WORK grid and the contact card take over with no 3D at all.
const BLANK_LIMIT = 4 // consecutive blank reads (about 2 s at one read per half second) before we fall back
const SETTLE_MS = 3000 // ignore the first frames: shaders compile and assets land there

export function StageGuard() {
  const gl = useThree((s) => s.gl)
  const ctx = gl.getContext() as WebGL2RenderingContext
  const blank = useRef(0)
  const first = useRef(0)
  const next = useRef(0)
  const buf = useRef<Uint8Array | null>(null)

  useEffect(() => {
    const canvas = gl.domElement
    const lost = () => useStore.setState({ lite: true })
    canvas.addEventListener('webglcontextlost', lost, false)
    return () => canvas.removeEventListener('webglcontextlost', lost)
  }, [gl])

  useFrame(() => {
    const now = performance.now()
    if (!first.current) first.current = now
    if (now - next.current < 500) return
    next.current = now
    if (now - first.current < SETTLE_MS) return

    const c = gl.domElement
    const w = c.width
    const h = c.height
    if (!w || !h) return // nothing to sample yet
    if (!buf.current) buf.current = new Uint8Array(4)
    const px = buf.current

    // six points spread across the canvas: a real frame differs between them, a void does not
    const pts: [number, number][] = [
      [0.5, 0.5],
      [0.2, 0.25],
      [0.8, 0.25],
      [0.2, 0.75],
      [0.8, 0.75],
      [0.5, 0.1],
    ]
    let lo = 255
    let hi = 0
    try {
      for (const [fx, fy] of pts) {
        ctx.readPixels(Math.floor(w * fx), Math.floor(h * fy), 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px)
        const l = (px[0] + px[1] + px[2]) / 3
        if (l < lo) lo = l
        if (l > hi) hi = l
      }
    } catch {
      useStore.setState({ lite: true }) // a renderer that cannot even read back is not drawing for us
      return
    }
    // flat across the whole canvas, and flat at pure paper or pure black: the stage painted a void
    const voidish = hi - lo <= 2 && (lo > 240 || hi < 12)
    blank.current = voidish ? blank.current + 1 : 0
    if (blank.current >= BLANK_LIMIT) useStore.setState({ lite: true })
  })
  return null
}

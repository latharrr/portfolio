import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import { LINE_LENGTH_M, expFocus } from '../data/content'
import { lenis, loop, step } from '../lib/lenis'
import { useStore } from '../store/useStore'
import { look, probes, rig } from './CameraRig'
import { arches, dims, frame } from './Corridor'
import { CH, CW } from './Stations3D'

// ?debug=motion only (lazy chunk). Logs the last 300 frames after each render; window.__motion.dump() downloads them.
// Tracked on screen: the first arch ≥ 6 m ahead (its top centre), tag 0, and the top-right corner of the card in focus.
const N = 300
type XY = [number, number] | null
export type Row = {
  dt: number; scroll: number; raw: number; vel: number; p: number; t: number
  cam: number[]; rot: number[]; look: number[]
  arch: [number, number, number] | null; tag: XY; card: [number, number, number] | null
  hero: [number, number] | null // the "?"'s yaw/pitch (deg) against its rest pose; guard: |yaw| ≤ 8, |pitch| ≤ 6
}
const archTops = arches.map((a) => frame(a.u).p.setY(dims(a.u).h))
const v = new THREE.Vector3()
const e = new THREE.Euler()
const qa = new THREE.Quaternion()
const qb = new THREE.Quaternion()
const DEG = 180 / Math.PI
function heroRot(): [number, number] | null {
  const h = probes.hero
  if (!h?.root.current?.visible) return null
  h.root.current.getWorldQuaternion(qb).invert()
  e.setFromQuaternion(qb.multiply(h.q.current.getWorldQuaternion(qa)), 'YXZ')
  return [+(e.y * DEG).toFixed(3), +(e.x * DEG).toFixed(3)]
}
// Screen boxes [x0, y0, x1, y1] of the tags drawn this frame (pill corners projected), to check for overlaps.
const corner = new THREE.Vector3()
function tagBoxes(cam: THREE.Camera, size: { width: number; height: number }) {
  return (probes.tags ?? []).filter((g) => g.parent?.visible && ((g.children[0] as THREE.Mesh).material as THREE.Material).opacity > 0.002).map((g) => {
    const mesh = g.children[0] as THREE.Mesh
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    const bb = mesh.geometry.boundingBox!
    const xs: number[] = [], ys: number[] = []
    for (const [x, y] of [[bb.min.x, bb.min.y], [bb.max.x, bb.min.y], [bb.min.x, bb.max.y], [bb.max.x, bb.max.y]]) {
      mesh.localToWorld(corner.set(x, y, 0)).project(cam)
      xs.push(((corner.x + 1) / 2) * size.width)
      ys.push(((1 - corner.y) / 2) * size.height)
    }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((n) => +n.toFixed(1))
  })
}
const r3 = (a: THREE.Vector3 | THREE.Euler) => [+a.x.toFixed(5), +a.y.toFixed(5), +a.z.toFixed(5)]

export default function MotionProbe() {
  const get = useThree((s) => s.get)
  useEffect(() => {
    const buf: Row[] = []
    let last = get().clock.elapsedTime
    const g = document.createElement('canvas')
    g.width = 300
    g.height = 90
    g.style.cssText = 'position:fixed;left:12px;bottom:56px;z-index:99;background:rgba(0,0,0,.6);pointer-events:none'
    document.body.append(g)
    const ctx = g.getContext('2d')!

    const screen = (w: THREE.Vector3, cam: THREE.Camera, size: { width: number; height: number }): XY => {
      v.copy(w).project(cam)
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return null
      return [+(((v.x + 1) / 2) * size.width).toFixed(2), +(((1 - v.y) / 2) * size.height).toFixed(2)]
    }

    // runs on the GSAP ticker after Experience's render callback: sees the frame exactly as drawn
    let seen = -1
    const log = () => {
      if (loop.t === seen) return // paused: only frames that were stepped
      seen = loop.t
      const { camera, clock, size } = get()
      const m = rig.t * LINE_LENGTH_M
      const ai = archTops.findIndex((_, i) => arches[i].u * LINE_LENGTH_M - m >= 6)
      const a = ai < 0 ? null : screen(archTops[ai], camera, size)
      const tag = probes.tags?.[0]
      const tg = tag && tag.parent?.visible ? screen(tag.getWorldPosition(v), camera, size) : null
      const ci = expFocus(m)
      const card = probes.cards?.[ci]
      const cd = card && card.parent?.visible ? screen(card.localToWorld(v.set(CW / 2, CH / 2, 0)), camera, size) : null
      buf.push({
        dt: +(clock.elapsedTime - last).toFixed(5),
        scroll: +lenis.scroll.toFixed(2),
        raw: +(lenis.limit ? lenis.progress : 0).toFixed(6),
        vel: +lenis.velocity.toFixed(3),
        p: +useStore.getState().progress.toFixed(6),
        t: +rig.t.toFixed(6),
        cam: r3(camera.position),
        rot: r3(e.setFromQuaternion(camera.quaternion)),
        look: r3(look),
        arch: a && [ai, ...a],
        tag: tg,
        card: cd && [ci, ...cd],
        hero: heroRot(),
      })
      last = clock.elapsedTime
      if (buf.length > N) buf.shift()
      draw()
    }

    // camera step per frame (mm): should be a smooth curve, never a saw-tooth
    const draw = () => {
      const steps = buf.slice(1).map((r, i) => Math.hypot(...r.cam.map((c, k) => c - buf[i].cam[k])) * 1000)
      const max = Math.max(1, ...steps)
      ctx.clearRect(0, 0, 300, 90)
      ctx.strokeStyle = '#7cff4f'
      ctx.beginPath()
      steps.forEach((s, i) => ctx.lineTo(i, 85 - (s / max) * 70))
      ctx.stroke()
      ctx.fillStyle = '#e8e8e8'
      ctx.font = '10px monospace'
      ctx.fillText(`camera step / frame, max ${max.toFixed(1)} mm`, 6, 12)
      const h = buf.filter((r) => r.hero).map((r) => r.hero!)
      if (h.length) {
        const y = Math.max(...h.map((r) => Math.abs(r[0]))), x = Math.max(...h.map((r) => Math.abs(r[1])))
        ctx.fillStyle = y > 8 || x > 6 ? '#ff5a5a' : '#e8e8e8'
        ctx.fillText(`hero max yaw ${y.toFixed(1)}° pitch ${x.toFixed(1)}°`, 6, 24)
      }
    }

    gsap.ticker.add(log)
    const w = window as unknown as { __motion: object }
    w.__motion = {
      rows: () => buf.slice(),
      tagBoxes: () => tagBoxes(get().camera, get().size),
      reset: () => void (buf.length = 0),
      // frame-stepped capture: pause the real clock, then step(1/60) and screenshot, frame by frame
      pause: (on: boolean) => void (loop.paused = on),
      step: (dt = 1 / 60) => step(dt),
      dump: () => {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([JSON.stringify(buf)], { type: 'application/json' }))
        a.download = `motion-${Date.now()}.json`
        a.click()
      },
    }
    return () => {
      gsap.ticker.remove(log)
      g.remove()
    }
  }, [get])
  return null
}

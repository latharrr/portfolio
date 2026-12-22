import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LINE_LENGTH_M as L } from '../data/content'
import { walk } from '../lib/lenis'
import { LACQUER, hex } from '../styles/palette'
import { lineAt, rig } from './CameraRig'

// The red line: Pal.tsx draws it as he leads the way, from the "?" to the crate. `guide` is where he should be on it.
export const guide = { m: 10, u: 0, t: 0 } // metres along the line; the hop into the crate, 0..1; the walk position both were read at
const AHEAD_M = 10
const ss = THREE.MathUtils.smoothstep
const HOP = [248.2, L + 3.8] // metres: take-off, and the crate's centre (CameraRig CRATE)
export const strokeM = (t: number) => AHEAD_M + 0.8 * Math.min(t * L, 12.5) // where the "?" stands: it drifts ahead, then stays behind

const RED = hex(LACQUER)
export const lacquer = new THREE.MeshPhysicalMaterial({ color: RED, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.9 })
const STEP = 0.05 // m: the line grows in steps too small to see
const ribbon = (HW: number) => {
  const pos: number[] = [], nor: number[] = [], idx: number[] = []
  const p = new THREE.Vector3(), t = new THREE.Vector3()
  for (let m = 0, i = 0; m <= HOP[0]; m += STEP, i++) {
    lineAt(m / L, p, t).setY(0)
    t.setY(0).normalize()
    for (const b of [1, -1]) pos.push(p.x - t.z * HW * b, 0, p.z + t.x * HW * b), nor.push(0, 1, 0)
    if (i) idx.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1)
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setIndex(idx)
}
const lineGeo = ribbon(0.035)
const farGeo = ribbon(0.55) // from the crane 7 cm is less than a pixel: the aerial ending draws the line broad
const lineMat = new THREE.MeshStandardMaterial({ color: RED, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 })
const farMat = new THREE.MeshBasicMaterial({ color: RED, transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8 })

export function Line() {
  const far = useRef<THREE.Mesh>(null!)
  const s = useMemo(() => ({ t: rig.t, lead: 0 }), [])
  useFrame(({ scene }, dt) => {
    if (lacquer.envMap !== scene.environment) (lacquer.envMap = scene.environment), (lacquer.needsUpdate = true)
    const t = rig.t
    // he runs on a little on a long scroll; slow to react, so single wheel notches don't make him lurch; exact again by the hop
    const v = dt > 0 ? ((t - s.t) * L) / dt : 0
    s.t = guide.t = t
    s.lead = THREE.MathUtils.damp(s.lead, THREE.MathUtils.clamp(v * 0.05, 0, 1.2), 1.2, dt)
    const m = (guide.m = Math.min(HOP[1], t * L + AHEAD_M + 2.4 * ss(t, 0.88, 0.96) + s.lead * ss(t, 0, 0.02) * (1 - ss(t, 0.89, 0.93))))
    guide.u = THREE.MathUtils.clamp((m - HOP[0]) / (HOP[1] - HOP[0]), 0, 1)
    // the line: from under the "?" to his feet
    const a = Math.floor(strokeM(t) / STEP), z = Math.floor(Math.min(m, HOP[0]) / STEP)
    lineGeo.setDrawRange(a * 6, Math.max(0, z - a) * 6)
    farGeo.setDrawRange(a * 6, Math.max(0, z - a) * 6)
    farMat.opacity = ss(walk.r, 0.15, 0.6)
    far.current.visible = farMat.opacity > 0
  })
  return (
    <>
      <mesh geometry={lineGeo} material={lineMat} position-y={0.012} receiveShadow frustumCulled={false} />
      <mesh ref={far} geometry={farGeo} material={farMat} position-y={0.06} renderOrder={5} frustumCulled={false} />
    </>
  )
}

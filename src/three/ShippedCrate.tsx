import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import archivo from '@fontsource/archivo/files/archivo-latin-800-normal.woff?url'
import gsap from 'gsap'
import { SHIPPED_COUNT } from '../data/projects'
import { isMobile } from '../lib/device'
import { walk } from '../lib/lenis'
import { CRATE, CRATE_SIZE as S, CRATE_YAW, rig } from './CameraRig'
import { useStore } from '../store/useStore'
import { sfx } from '../lib/sound'
import { prefersReducedMotion } from '../lib/useReducedMotion'
import { INK, T } from '../styles/palette'
import { board, wood } from './wood'

// Finale: a nailed pine crate, lid back, packed with wood wool. Pal hops in (Pal.tsx) and CONTACT opens. While the email
// is hovered or copied (`sealed`), and for the aerial ending, the lid slams shut and a SHIPPED stamp lands on it.
const OPEN_AT = 0.97
const H = S * 0.84 // body height
export const crate = { seal: 0 } // 0 open → 1 lid shut
const OPEN = THREE.MathUtils.degToRad(108) // past upright: the lid leans back behind the crate, clear of his head

const [TH, B, POST] = [0.034, 5, 0.12] // board thickness, boards a side, post width
const IN = S / 2 - TH // the boards' outer face; posts and rails stand proud of it
const bodyGeo = mergeGeometries([0, 1, 2, 3].flatMap((q) => {
  const w = q % 2 ? 2 * IN - 2 * TH : 2 * IN, bh = H / B
  return [
    ...Array.from({ length: B }, (_, i) => board(w, bh - 0.012, TH, 0, bh * (i + 0.5), IN - TH / 2)),
    ...[-1, 1].map((s) => board(POST, H, TH, s * (S / 2 - POST / 2 - (q % 2 ? TH : 0)), H / 2, S / 2 - TH / 2)),
    ...[POST / 2, H - POST / 2].map((y) => board(S - 2 * POST - 2 * TH, POST, TH, 0, y, S / 2 - TH / 2)),
  ].map((g) => g.rotateY((q * Math.PI) / 2))
}))
const LID = S * 1.03
const lidGeo = mergeGeometries([
  ...Array.from({ length: 6 }, (_, i) => board(LID, 0.045, LID / 6 - 0.01, 0, 0.0625, (i - 2.5) * (LID / 6))),
  ...[-0.42, 0.42].map((x) => board(0.13, 0.04, LID - 0.24, x * S, 0.02, 0)), // battens underneath: they show while it stands open
])

// nail heads down every post, two to a board
const nails = [0, 1, 2, 3].flatMap((q) => Array.from({ length: B * 4 }, (_, i) => {
  const side = i % 4 < 2 ? -1 : 1, x = side * (S / 2 - POST / 2 - (q % 2 ? TH : 0)) + (i % 2 ? 0.026 : -0.026)
  return new THREE.Matrix4().makeRotationY((q * Math.PI) / 2).multiply(new THREE.Matrix4().makeTranslation(x, (H / B) * (Math.floor(i / 4) + 0.5) + (i % 2 ? 0.03 : -0.03), S / 2 + 0.001)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
}))
const nailMat = new THREE.MeshStandardMaterial({ color: '#4A4642', roughness: 0.5, metalness: 0.4 })
// wood wool: curls of shaving, heaped a little toward the walls so he sits in a nest
const wool = Array.from({ length: isMobile ? 260 : 520 }, () => {
  const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.6, k = 0.7 + Math.random() * 0.8
  const c = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) // spread over the square, not a disc
  return new THREE.Matrix4().compose(
    new THREE.Vector3((Math.cos(a) * r) / c, H - 0.3 + r * 0.32 + Math.random() * 0.07, (Math.sin(a) * r) / c),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5, Math.random() * 6)),
    new THREE.Vector3(k, k, k),
  )
})
const woolGeo = new THREE.TorusGeometry(0.085, isMobile ? 0.01 : 0.007, isMobile ? 3 : 4, isMobile ? 9 : 14, 4.4)
const woolMat = new THREE.MeshStandardMaterial({ color: '#E8CF9C', roughness: 0.9 })
const fill = (ms: THREE.Matrix4[]) => (m: THREE.InstancedMesh | null) => {
  if (m) ms.forEach((x, i) => m.setMatrixAt(i, x)), (m.instanceMatrix.needsUpdate = true)
}

const stencil = new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.82, depthWrite: false })
const upGeo = (() => {
  const s = new THREE.Shape().moveTo(0, 0.17).lineTo(0.13, 0.02).lineTo(0.05, 0.02).lineTo(0.05, -0.17).lineTo(-0.05, -0.17).lineTo(-0.05, 0.02).lineTo(-0.13, 0.02)
  return new THREE.ShapeGeometry(s)
})()
const ink = new THREE.MeshBasicMaterial({ color: T.signal, transparent: true, opacity: 0, depthWrite: false })
const stampFrame = (() => {
  const [w, h, t] = [1.08, 0.36, 0.035]
  const s = new THREE.Shape().moveTo(-w / 2, -h / 2).lineTo(w / 2, -h / 2).lineTo(w / 2, h / 2).lineTo(-w / 2, h / 2)
  s.holes.push(new THREE.Path().moveTo(-w / 2 + t, -h / 2 + t).lineTo(-w / 2 + t, h / 2 - t).lineTo(w / 2 - t, h / 2 - t).lineTo(w / 2 - t, -h / 2 + t))
  return new THREE.ShapeGeometry(s)
})()
const reduced = prefersReducedMotion()

export function ShippedCrate() {
  const hinge = useRef<THREE.Group>(null!)
  const stamp = useRef<THREE.Group>(null!)
  const open = useRef(false)
  const shut = useRef(false)
  const seal = useMemo(() => gsap.timeline({ paused: true }), [])
  useEffect(() => {
    // the lid slams (accelerating in), then the stamp drops onto it and the ink takes
    seal.to(crate, { seal: 1, duration: 0.34, ease: 'power3.in' }, 0)
      .fromTo(stamp.current.scale, { x: 1.7, y: 1.7, z: 1.7 }, { x: 1, y: 1, z: 1, duration: 0.2, ease: 'power4.in' }, 0.4)
      .fromTo(ink, { opacity: 0 }, { opacity: 0.92, duration: 0.2, ease: 'power2.in' }, 0.4)
      .call(() => void (shut.current && sfx('click')), undefined, 0.6)
    return () => void (seal.revert(), useStore.setState({ shipped: false }))
  }, [seal])
  useFrame(() => {
    const here = rig.t >= OPEN_AT
    if (here !== open.current) {
      useStore.setState({ shipped: (open.current = here) })
      if (here) sfx('open')
    }
    const want = here && (useStore.getState().sealed || walk.r > 0.04)
    if (want !== shut.current) (shut.current = want), seal.timeScale(reduced ? 100 : want ? 1 : 1.4)[want ? 'play' : 'reverse']()
    hinge.current.rotation.x = OPEN * (1 - crate.seal)
  })
  return (
    <group position={[CRATE.x, 0.01, CRATE.z]} rotation={[0, CRATE_YAW, 0]}>
      <mesh geometry={bodyGeo} material={wood} castShadow receiveShadow />
      <instancedMesh ref={fill(nails)} args={[undefined, undefined, nails.length]} material={nailMat}>
        <cylinderGeometry args={[0.009, 0.009, 0.008, 10]} />
      </instancedMesh>
      <mesh position-y={H - 0.36} rotation-x={-Math.PI / 2} receiveShadow>{/* under the wood wool, so no gap shows the floor */}
        <planeGeometry args={[S - 0.1, S - 0.1]} />
        <meshStandardMaterial color="#A98A5C" roughness={1} />
      </mesh>
      <instancedMesh ref={fill(wool)} args={[woolGeo, woolMat, wool.length]} receiveShadow castShadow={!isMobile} />
      {/* stencils on the two faces the camera sees (−z and +x in crate space) */}
      <group position={[0, H / 2, -IN - 0.004]} rotation-y={Math.PI}>
        <Text font={archivo} fontSize={0.38} letterSpacing={-0.02} position-y={0.12} material={stencil}>{`No.${SHIPPED_COUNT}`}</Text>
        <Text font={archivo} fontSize={0.09} letterSpacing={0.02} position-y={-0.17} material={stencil}>DEEPANSHU LATHAR</Text>
      </group>
      <group position={[IN + 0.004, H / 2, 0]} rotation-y={Math.PI / 2}>
        {[-0.17, 0.17].map((x) => <mesh key={x} geometry={upGeo} material={stencil} position={[x, 0.12, 0]} />)}
        <Text font={archivo} fontSize={0.13} letterSpacing={0.02} position-y={-0.2} material={stencil}>THIS WAY UP</Text>
      </group>
      {/* the lid turns on the far top edge (+z, away from the camera's corner) */}
      <group ref={hinge} position={[0, H, S / 2 + 0.02]}>
        <group position-z={-LID / 2}>
          <mesh geometry={lidGeo} material={wood} castShadow receiveShadow />
          <group ref={stamp} position-y={0.092} rotation={[-Math.PI / 2, 0, (3 * Math.PI) / 4 - 0.12]}>{/* reads toward the camera, a few degrees off true like a hand stamp */}
            <mesh geometry={stampFrame} material={ink} />
            <Text font={archivo} fontSize={0.22} letterSpacing={0.02} material={ink} anchorX="center" anchorY="middle">SHIPPED</Text>
          </group>
        </group>
      </group>
    </group>
  )
}

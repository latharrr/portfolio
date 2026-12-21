import { useMemo } from 'react'
import { MeshReflectorMaterial, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { PAPER, deepOwn, lin, soft } from '../styles/palette'
import { useFrame } from '@react-three/fiber'
import { LINE_LENGTH_M } from '../data/content'
import { CRATE, lineAt, rig } from './CameraRig'

// 1 km square: past the opened fog of the aerial ending (CameraRig), so its edge never shows. Whole 6 m tiles from the
// same corner phase as before (x ±3, z 25 − 6k), so no seam moves.
const W = 1002
const L = 1002
const NEAR_EDGE = 25 + 6 * 60
const TILE_M = 6

// One 6 m tile: white with a 1 cm seam on two edges, multiplied into the floor colour.
function seams() {
  const n = 1024
  const c = Object.assign(document.createElement('canvas'), { width: n, height: n })
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, n, n)
  g.fillStyle = '#b4b7bc'
  const px = Math.max(1, Math.round((0.01 / TILE_M) * n))
  g.fillRect(0, 0, n, px)
  g.fillRect(0, 0, px, n)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(W / TILE_M, L / TILE_M)
  t.anisotropy = 8
  return t
}

// Inlaid runner: one solid 0.6 m DEEP strip along the smoothed line at 35%, no joints (a dashed line read as road
// marking). It only shows from under the camera to 10 m ahead, so it marks the next steps and never draws a ribbon across the frame.
const STEP = 0.5, HW = 0.3, AHEAD_M = 10
function runner() {
  const pos: number[] = [], col: number[] = [], am: number[] = [], idx: number[] = []
  const p = new THREE.Vector3(), t = new THREE.Vector3(), c = new THREE.Color()
  for (let m = 0, i = 0; m <= LINE_LENGTH_M - 4; m += STEP, i++) {
    lineAt(m / LINE_LENGTH_M, p, t)
    t.setY(0).normalize()
    c.setRGB(...lin(deepOwn(m / LINE_LENGTH_M)))
    for (const b of [1, -1]) {
      pos.push(p.x - t.z * HW * b, 0, p.z + t.x * HW * b)
      col.push(c.r, c.g, c.b)
      am.push(m)
    }
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aM', new THREE.Float32BufferAttribute(am, 1))
  g.setIndex(idx)
  return g
}
const runnerMat = new THREE.ShaderMaterial({
  transparent: true,
  side: THREE.DoubleSide, // strip winding-proof
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  uniforms: { uCam: { value: 0 } },
  vertexShader: /* glsl */ `
    attribute vec3 color; attribute float aM; varying vec3 vC; varying float vM;
    void main() { vC = color; vM = aM; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform float uCam; varying vec3 vC; varying float vM;
    void main() {
      float d = vM - uCam;
      gl_FragColor = vec4(vC, 0.35 * smoothstep(-3.0, 0.0, d) * (1.0 - smoothstep(${(AHEAD_M - 4).toFixed(1)}, ${AHEAD_M.toFixed(1)}, d)));
      #include <colorspace_fragment>
    }`,
})
// unlit: under the orange light a lit DEEP pad goes red, and the low sun's long crate shadow turns it black; the crate brings its own contact shadow
const padMat = new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -2 })
padMat.color.setRGB(...lin(soft([0.56, 0.12, 48]))) // shortcut: unlit EMBER (L 0.36) grades to black under AgX, so the pad is lifted to read as warm brown

// Matte paper-white concrete: it takes the room's light, with a low blurred sheen so colour pools softly, tile seams, the concrete normal/roughness maps. Takes the sun's shadows.
export function Floor({ low }: { low: boolean }) {
  const [normal, rough] = useTexture(['/textures/concrete-normal.webp', '/textures/concrete-rough.webp'], (ts) =>
    (ts as THREE.Texture[]).forEach((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(W / TILE_M, L / TILE_M)
    }),
  )
  rough.colorSpace = normal.colorSpace = THREE.NoColorSpace
  const map = useMemo(seams, [])
  const run = useMemo(runner, [])
  useFrame(() => void (runnerMat.uniforms.uCam.value = rig.t * LINE_LENGTH_M))
  return (
    <>
    <mesh geometry={run} material={runnerMat} position-y={0.03} /> {/* over the WORK hall's yellow floor (y 0.02) too */}
    <mesh material={padMat} position={[CRATE.x, 0.004, CRATE.z]} rotation-x={-Math.PI / 2}>
      <circleGeometry args={[5, 64]} />
    </mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, NEAR_EDGE - L / 2]} receiveShadow>
      <planeGeometry args={[W, L]} />
      {low ? (
        <meshStandardMaterial color={PAPER} map={map} roughness={0.85} metalness={0.05} normalMap={normal} roughnessMap={rough} />
      ) : (
        <MeshReflectorMaterial
          resolution={1024}
          blur={[600, 200]}
          mixBlur={1}
          // drei multiplies albedo by (1 − mirror + reflection × mixStrength): 6 whites out a light floor; 0.4 lets coloured light pool softly
          mixStrength={0.4}
          roughness={0.85}
          metalness={0.05}
          color={PAPER}
          map={map}
          normalMap={normal}
          normalScale={new THREE.Vector2(0.35, 0.35)}
          roughnessMap={rough}
          mirror={0.3}
        />
      )}
    </mesh>
    </>
  )
}

import * as THREE from 'three'
import { RoundedBox } from '@react-three/drei'
import { CRATE, CRATE_SIZE as S, CRATE_YAW, END_DIR } from './CameraRig'

// Temporary finale (polished in step 7): dark metal crate, green seams, lid ajar with warm light spilling out.
const BODY_H = S * 0.84
const GAP = 0.14 // lid lift: the warm light escapes through this
const BACK = CRATE.clone().addScaledVector(END_DIR, 1.8).setY(S + 1.6)
const metal = new THREE.MeshStandardMaterial({ color: '#14171f', roughness: 0.4, metalness: 0.85, envMapIntensity: 1.4 })
const seam = new THREE.MeshBasicMaterial({ color: new THREE.Color('#7cff4f').multiplyScalar(2.2), toneMapped: false })
const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb86b').multiplyScalar(3), toneMapped: false })

// Light shaft rising out of the gap: bright at the lid, gone 1.6 m up, soft where seen edge-on.
const spill = new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color('#ffb86b') } },
  vertexShader: /* glsl */ `
    varying float vA;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      float facing = abs(dot(normalize(mat3(modelMatrix) * normal), normalize(cameraPosition - wp.xyz)));
      vA = facing * facing * pow(1.0 - uv.y, 2.0);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; varying float vA;
    void main() { gl_FragColor = vec4(uColor * vA * 0.21, 1.0); }`,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
})

const bands = [0.12, BODY_H / 2, BODY_H - 0.06] // seam heights on the body

export function ShippedCrate() {
  return (
    <group position={[CRATE.x, 0, CRATE.z]} rotation={[0, CRATE_YAW, 0]}>
      <RoundedBox args={[S, BODY_H, S]} radius={0.05} smoothness={3} position-y={BODY_H / 2} material={metal} />
      {bands.map((y) => (
        <mesh key={y} position-y={y} material={seam}>
          <boxGeometry args={[S + 0.012, 0.018, S + 0.012]} />
        </mesh>
      ))}
      {/* glowing core seen through the gap */}
      <mesh position-y={BODY_H + GAP / 2} material={warm}>
        <boxGeometry args={[S - 0.08, GAP, S - 0.08]} />
      </mesh>
      {/* lid: lifted and nudged off-square, one corner higher */}
      <group position-y={BODY_H + GAP} rotation={[0.035, 0.08, -0.05]}>
        <RoundedBox args={[S * 1.03, 0.16, S * 1.03]} radius={0.04} smoothness={3} position-y={0.08} material={metal} />
        <mesh position-y={0.012} material={seam}>
          <boxGeometry args={[S * 1.03 + 0.012, 0.016, S * 1.03 + 0.012]} />
        </mesh>
      </group>
      <mesh position-y={BODY_H + GAP / 2 + 0.8} material={spill}>
        <cylinderGeometry args={[S * 0.85, S * 0.62, 1.6, 32, 1, true]} />
      </mesh>
      <pointLight position-y={BODY_H + 0.5} color="#ffb86b" intensity={4.2} distance={6} />
      <pointLight position={BACK.clone().sub(CRATE).setY(S + 1.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), -CRATE_YAW)} color="#ffb86b" intensity={40} distance={10} />
    </group>
  )
}

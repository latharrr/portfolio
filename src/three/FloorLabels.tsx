import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import fontUrl from '@fontsource/sora/files/sora-latin-800-normal.woff?url'
import { LINE_LENGTH_M, stations } from '../data/content'
import { LABEL_START_M, LABEL_STEP_M, rig } from './CameraRig'
import type * as THREE from 'three'
import { frame } from './Corridor'

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// one letter every 4 m, runway-style: first letter nearest, each upright and pointing forward
const letters = stations.slice(1).flatMap((st) =>
  [...st.floor].map((ch, i) => {
    const s = st.start * LINE_LENGTH_M + LABEL_START_M + i * LABEL_STEP_M
    const { p, yaw } = frame(s / LINE_LENGTH_M)
    return { key: `${st.id}${i}`, ch, s, p, rot: yaw + Math.PI, glow: st.color }
  }),
)

// Giant station names painted on the floor: 22% opacity, rising to 60% letter by letter as the camera arrives,
// with a soft halo in the zone's colour.
export function FloorLabels() {
  const mats = useRef<THREE.MeshBasicMaterial[]>([])
  useFrame(() => {
    const cam = rig.t * LINE_LENGTH_M
    letters.forEach((l, i) => {
      // troika's derived material inherits from this base material, so opacity flows through
      const m = mats.current[i]
      // blending is in linear light: ^2.2 makes 22%/60% read as 22%/60% on screen
      if (m) m.opacity = (0.22 + 0.38 * smooth(l.s - 16, l.s - 8, cam)) ** 2.2
    })
  })
  return letters.map((l, i) => (
    <Text
      key={l.key}
      font={fontUrl}
      fontSize={4.5}
      anchorX="center"
      anchorY="middle"
      color="#e8e8e8"
      outlineBlur="18%"
      outlineColor={l.glow}
      outlineOpacity={0.5}
      position={[l.p.x, 0.02, l.p.z]}
      rotation={[-Math.PI / 2, 0, l.rot]}
    >
      {l.ch}
      <meshBasicMaterial ref={(el) => void (el && (mats.current[i] = el))} transparent opacity={0.036} depthWrite={false} toneMapped={false} />
    </Text>
  ))
}

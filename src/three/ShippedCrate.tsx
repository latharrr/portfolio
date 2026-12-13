import { Edges } from '@react-three/drei'
import { CRATE, CRATE_SIZE, CRATE_YAW, END_DIR } from './CameraRig'

// Greybox finale: crate at a 3/4 angle, warm backlight behind and above it (rim on its top edges and the floor).
const BACK = CRATE.clone().addScaledVector(END_DIR, 1.8).setY(CRATE_SIZE + 1.6)

export function ShippedCrate() {
  return (
    <>
      <mesh position={CRATE} rotation={[0, CRATE_YAW, 0]}>
        <boxGeometry args={[CRATE_SIZE, CRATE_SIZE, CRATE_SIZE]} />
        <meshStandardMaterial color="#5b3bff" roughness={0.5} />
        <Edges color="#7cff4f" />
      </mesh>
      <pointLight position={BACK} color="#ffb86b" intensity={40} distance={10} />
    </>
  )
}

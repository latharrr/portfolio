import { Bloom, ChromaticAberration, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, ToneMappingMode, type BloomEffect } from 'postprocessing'
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { rig } from './CameraRig'

const CA = new THREE.Vector2(0.0006, 0.0006)

// Film look. Canvas is `flat`, so ACES here is the only tone mapping. `low` drops bloom when fps sinks.
export function Effects({ low }: { low: boolean }) {
  const bloom = useRef<BloomEffect>(null)
  // the crate's lid glow blooms less: threshold climbs 0.6 → 0.8 over the last ~20 m
  useFrame(() => {
    if (bloom.current) bloom.current.luminanceMaterial.threshold = THREE.MathUtils.lerp(0.6, 0.8, THREE.MathUtils.smoothstep(rig.t, 0.93, 0.99))
  })
  return (
    <EffectComposer multisampling={low ? 0 : 4}>
      {low ? <></> : <Bloom ref={bloom as never} luminanceThreshold={0.6} intensity={1.1} mipmapBlur />}
      <ChromaticAberration offset={CA} radialModulation={false} modulationOffset={0} />
      <Noise opacity={0.06} premultiply blendFunction={BlendFunction.SCREEN} />
      <Vignette darkness={0.6} offset={0.3} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}

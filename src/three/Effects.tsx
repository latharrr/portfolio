import { Bloom, ChromaticAberration, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'

const CA = new THREE.Vector2(0.0006, 0.0006)

// Film look. Canvas is `flat`, so ACES here is the only tone mapping. `low` drops bloom when fps sinks.
export function Effects({ low }: { low: boolean }) {
  return (
    <EffectComposer multisampling={low ? 0 : 4}>
      {low ? <></> : <Bloom luminanceThreshold={0.6} intensity={1.1} mipmapBlur />}
      <ChromaticAberration offset={CA} radialModulation={false} modulationOffset={0} />
      <Noise opacity={0.06} premultiply blendFunction={BlendFunction.SCREEN} />
      <Vignette darkness={0.6} offset={0.3} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}

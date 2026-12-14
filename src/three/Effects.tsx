import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { isMobile } from '../lib/device'

// Daylight post: AO, a whisper of bloom that only the warm strips pass, a soft vignette, AgX. No grain, no fringing.
// Canvas is `flat`, so AgX here is the only tone mapping. `low` (fps < 45) drops bloom and AO quality.
// MSAA ×4 plus SMAA on the tone-mapped image: thin strips and text edges stop crawling while the camera moves.
export function Effects({ low }: { low: boolean }) {
  return (
    <EffectComposer multisampling={low ? 0 : 4}>
      {/* contact shadows in every corner: this is what makes it read rendered, not flat */}
      <N8AO aoRadius={1.2} intensity={2.5} distanceFalloff={1} quality={low || isMobile ? 'performance' : 'medium'} halfRes={low || isMobile} />
      {low ? <></> : <Bloom luminanceThreshold={0.95} intensity={0.25} mipmapBlur />}
      <Vignette darkness={0.2} offset={0.3} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <SMAA />
    </EffectComposer>
  )
}

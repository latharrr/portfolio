import { useMemo, useRef, type Ref } from 'react'
import { useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, SMAA, Vignette } from '@react-three/postprocessing'
import { BloomEffect, Effect } from 'postprocessing'
import { Color, MathUtils, Uniform } from 'three'
import { walk } from '../lib/lenis'
import { roomAt } from '../styles/palette'
import { rig } from './CameraRig'

// AgX with Blender's "Punchy" look, plus a per-room exposure (WORK's yellow sits 0.3 stops down so it never clips).
// Same maths as three's AgXToneMapping (its matrices and sigmoid come from the included chunk), look after the sigmoid.
export const PRINT_DIM = 0.84 // WORK's prints are drawn this dark so white screens stay under the bloom threshold; Grade undoes it
class Grade extends Effect {
  constructor() {
    super(
      'Grade',
      /* glsl */ `
      #include <tonemapping_pars_fragment>
      uniform float uExposure;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        const mat3 inset = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
        const mat3 outset = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
        vec3 c = inset * (LINEAR_SRGB_TO_LINEAR_REC2020 * (inputColor.rgb * uExposure));
        c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.499999, 0.0, 1.0);
        c = agxDefaultContrastApprox(c);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); // Punchy: power 1.35, saturation 1.4
        c = pow(max(vec3(0.0), c), vec3(1.35)); // both max(): pow of a negative is NaN, a solid black patch on dark saturated colours
        c = max(vec3(0.0), l + 1.4 * (c - l));
        c = LINEAR_REC2020_TO_LINEAR_SRGB * pow(max(vec3(0.0), outset * c), vec3(2.2));
        // AgX greys paper (0.84 in → ~#C0 out): lift near-neutral highlights so cards, posters and tags read white, colours untouched
        float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c *= 1.0 + 0.7 * smoothstep(0.3, 0.5, lum) * (1.0 - smoothstep(0.04, 0.1, chroma / max(lum, 1e-3)));
        // WORK's prints write alpha 0 (Wall.tsx): show the screenshot itself, before AO tint, bloom, vignette and grade
        vec4 raw = texture2D(inputBuffer, uv);
        outputColor = vec4(mix(raw.rgb / PRINT_DIM, clamp(c, 0.0, 1.0), clamp(raw.a, 0.0, 1.0)), 1.0);
      }`,
      { defines: new Map([['PRINT_DIM', String(PRINT_DIM)]]), uniforms: new Map([['uExposure', new Uniform(1)]]) },
    )
  }
}

// Light Rooms post: AO, bloom only on the light panels (threshold 0.85), a soft vignette, AgX Punchy. No grain or fringing.
// Canvas is `flat`, so Grade is the only tone mapping. `low` (Experience's light tiers) keeps only vignette, grade and SMAA.
// MSAA ×2 plus SMAA on the tone-mapped image: thin strips and text edges stop crawling while the camera moves.
export function Effects({ low }: { low: boolean }) {
  const grade = useMemo(() => new Grade(), [])
  const bloom = useRef<BloomEffect | null>(null)
  useFrame(() => {
    grade.uniforms.get('uExposure')!.value = EXPOSURE * 2 ** roomAt(rig.t).ev
    // Aerial ending: only the arch neon is over the threshold up there, so this lifts the rooms' colour bands and nothing else
    if (bloom.current) bloom.current.intensity = 0.5 + 0.3 * MathUtils.smoothstep(walk.r, 0.05, 0.5)
  })
  return (
    <EffectComposer multisampling={low ? 0 : 2}>
      {/* contact shadows in every corner: this is what makes it read rendered, not flat. The dearest pass: half the frame at full res */}
      {low ? <></> : <N8AO aoRadius={0.5} intensity={1} distanceFalloff={1} color={AO_FLOOR} quality="medium" halfRes />}
      {low ? <></> : <Bloom ref={bloom as unknown as Ref<typeof BloomEffect>} luminanceThreshold={0.85} intensity={0.5} mipmapBlur />}
      <Vignette darkness={0.2} offset={0.3} />
      <primitive object={grade} />
      <SMAA />
    </EffectComposer>
  )
}
const EXPOSURE = 1.6
// AO multiplies by this colour at full occlusion (it was black): a grazing slat gap darkens to ~35% of its own colour, never to 0
const AO_FLOOR = new Color('#a0a0a0')

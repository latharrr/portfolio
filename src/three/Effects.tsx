import { useMemo } from 'react'
import { EffectComposer, SMAA, Vignette } from '@react-three/postprocessing'
import { Effect } from 'postprocessing'
import { Uniform } from 'three'

// AgX with Blender's "Punchy" look.
// Same maths as three's AgXToneMapping (its matrices and sigmoid come from the included chunk), look after the sigmoid.
export const PRINT_DIM = 0.84 // WORK's prints are drawn this dark so a white screen never clips; Grade undoes it
const EXPOSURE = 1.75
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
        // AgX greys paper (0.84 in → ~#C0 out): lift near-neutral highlights so plaster and paper read white, saturated colours untouched; both ramps are wide, or the sky bands
        float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c *= 1.0 + 0.5 * smoothstep(0.1, 0.75, lum) * (1.0 - smoothstep(0.04, 0.45, chroma / max(lum, 1e-3)));
        // WORK's prints write alpha 0 (Wall.tsx): show the screenshot itself, before vignette and grade
        vec4 raw = texture2D(inputBuffer, uv);
        outputColor = vec4(mix(raw.rgb / PRINT_DIM, clamp(c, 0.0, 1.0), clamp(raw.a, 0.0, 1.0)), 1.0);
      }`,
      { defines: new Map([['PRINT_DIM', String(PRINT_DIM)]]), uniforms: new Map([['uExposure', new Uniform(EXPOSURE)]]) },
    )
  }
}

// Post: a soft vignette and the grade. Canvas is `flat`, so Grade is the only tone mapping. No ambient occlusion: at retina size it
// took two thirds of the frame (up to 11 of 17 ms on an M5) for a shade nobody misses. `low` (Experience's light tiers) drops the
// MSAA; `bare` (the lightest) the edge smoothing too. MSAA ×2 plus SMAA on the graded image: thin edges stop crawling while the camera moves.
export function Effects({ low, bare }: { low: boolean; bare: boolean }) {
  const grade = useMemo(() => new Grade(), [])
  return (
    <EffectComposer multisampling={low ? 0 : 2}>
      <Vignette darkness={0.16} offset={0.3} />
      <primitive object={grade} />
      {bare ? <></> : <SMAA />}
    </EffectComposer>
  )
}

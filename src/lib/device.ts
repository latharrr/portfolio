// shortcut: read once at load; a phone rotating past 768 px keeps its first layout. Upgrade to a listener if that matters.
export const isMobile = matchMedia('(max-width: 767px)').matches
export const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches
// shortcut: low tier = software/old-mobile renderer string or ≤ 2 cores, no GPU benchmark; upgrade to detect-gpu if real devices misclassify.
const LOW_GPU = /swiftshader|llvmpipe|software|mali-[34]|adreno \(tm\) [2-4]\d\d|powervr sgx/i
const gpu = (() => {
  try {
    const g = document.createElement('canvas').getContext('webgl2')
    if (!g) return 'none'
    const r = String(g.getParameter(g.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? g.RENDERER))
    return LOW_GPU.test(r) || navigator.hardwareConcurrency <= 2 ? 'low' : 'ok'
  } catch {
    return 'none'
  }
})()
// Lite: no WebGL2, a low-tier GPU or reduced motion. Skip the 3D chunk and the loader; the stations, a WORK poster grid
// and the contact card become a plain page (html.no-webgl in styles.css).
export const lite = gpu !== 'ok' || matchMedia('(prefers-reduced-motion: reduce)').matches

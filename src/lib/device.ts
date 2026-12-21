// Read once at load; the 3D scene and several components are built for one layout. A phone rotating past 768 px keeps
// its first layout, but a desktop window (or DevTools device mode) crossing it reloads, or CSS and JS disagree.
const narrow = matchMedia('(max-width: 767px)')
export const isMobile = narrow.matches
export const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches
if (finePointer) narrow.addEventListener('change', () => location.reload())
// shortcut: low tier = software/old-mobile renderer string, no GPU benchmark; upgrade to detect-gpu if real devices misclassify.
// No core count: Brave randomises navigator.hardwareConcurrency (down to 2), which sent fast machines to the static page.
const LOW_GPU = /swiftshader|llvmpipe|software|mali-[34]|adreno \(tm\) [2-4]\d\d|powervr sgx/i
export let renderer = ''
const gpu = (() => {
  try {
    const g = document.createElement('canvas').getContext('webgl2')
    if (!g) return 'none'
    renderer = String(g.getParameter(g.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? g.RENDERER))
    return LOW_GPU.test(renderer) ? 'low' : 'ok'
  } catch {
    return 'none'
  }
})()
// Phones and Intel integrated graphics start on the light render tier (Experience.tsx) instead of lagging until it is measured.
export const startLight = isMobile || /intel(?!.*\barc\b)/i.test(renderer)
// Lite: no WebGL2, a low-tier GPU or reduced motion. Skip the 3D chunk and the loader; the stations, a WORK poster grid
// and the contact card become a plain page (html.no-webgl in styles.css). The footer's Reduce motion toggle stores
// '1' / '0', which overrides the OS setting; useStore.lite is the live value, this is only the one at load.
export const canMotion = gpu === 'ok'
const stored = (() => {
  try {
    return localStorage.getItem('reduce-motion')
  } catch {
    return null
  }
})()
export const lite = !canMotion || (stored ? stored === '1' : matchMedia('(prefers-reduced-motion: reduce)').matches)

import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import * as THREE from 'three'
import { SHIPPED_COUNT, archive, catLine, complete, filled, media, type Project } from '../data/projects'
import { isMobile } from '../lib/device'
import { closeCase, showCase } from '../lib/route'
import { useStore } from '../store/useStore'
import { sfx } from '../lib/sound'

const N = complete.length
const idx = (slug: string) => complete.findIndex((p) => p.slug === slug)
const pad = (n: number) => String(n).padStart(3, '0')
const still = (p: Project) => media(p.slug, p.device === 'phone' ? '01.avif' : 'poster.avif')

// uDisp: soft value noise drawn in a canvas (a coarse random grid upscaled with smoothing, plus one finer octave)
function noise() {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 })
  const g = c.getContext('2d')!
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  for (const [n, a] of [[8, 1], [32, 0.35]] as const) {
    const s = Object.assign(document.createElement('canvas'), { width: n, height: n })
    const sg = s.getContext('2d')!
    const img = sg.createImageData(n, n)
    for (let i = 0; i < n * n; i++) img.data.set([255 * Math.random(), 0, 0, 255].map(Math.round), i * 4)
    sg.putImageData(img, 0, 0)
    g.globalAlpha = a
    g.drawImage(s, 0, 0, 256, 256)
  }
  return new THREE.CanvasTexture(c)
}

const frag = /* glsl */ `
  uniform sampler2D uTex0; uniform sampler2D uTex1; uniform sampler2D uDisp;
  uniform float uProgress; uniform float uStrength;
  uniform vec4 uC0; uniform vec4 uC1; // cover fit per texture: uv scale.xy, offset.zw
  varying vec2 vUv;
  void main() {
    float d = texture2D(uDisp, vUv).r;
    d = mix(d, d * (sin(vUv.y * 10.0 + uProgress * 6.28) * 0.5 + 0.5), 0.5);
    vec2 a = (vUv + d * uStrength * uProgress) * uC0.xy + uC0.zw;
    vec2 b = (vUv - d * uStrength * (1.0 - uProgress)) * uC1.xy + uC1.zw;
    gl_FragColor = mix(texture2D(uTex0, a), texture2D(uTex1, b), smoothstep(0.0, 1.0, uProgress));
    #include <colorspace_fragment>
  }`

// cover-fit a texture of aspect ta into a canvas of aspect ca
const cover = (v: THREE.Vector4, ta: number, ca: number) => {
  const sx = ca > ta ? 1 : ca / ta
  const sy = ca > ta ? ta / ca : 1
  return v.set(sx, sy, 0.5 - sx / 2, 0.5 - sy / 2)
}

function Slider({ slug }: { slug: string }) {
  const screen = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const p = complete[idx(slug)]

  useEffect(() => {
    const host = screen.current!
    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    host.prepend(renderer.domElement)
    const disp = noise()
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTex0: { value: null }, uTex1: { value: null }, uDisp: { value: disp },
        uProgress: { value: 0 }, uStrength: { value: 0.35 },
        uC0: { value: new THREE.Vector4(1, 1, 0, 0) }, uC1: { value: new THREE.Vector4(1, 1, 0, 0) },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: frag,
    })
    const scene = new THREE.Scene().add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat))
    const cam = new THREE.Camera()
    const u = mat.uniforms
    const loader = new THREE.TextureLoader()
    const cache = new Map<string, Promise<THREE.Texture>>()
    const tex = (s: string) => {
      if (!cache.has(s))
        cache.set(s, loader.loadAsync(still(complete[idx(s)])).then((t) => ((t.colorSpace = THREE.SRGBColorSpace), (t.anisotropy = renderer.capabilities.getMaxAnisotropy()), t)))
      return cache.get(s)!
    }
    const aspect = (t: THREE.Texture | null) => (t ? (t.image as HTMLImageElement).width / (t.image as HTMLImageElement).height : 1)
    let dirty = true
    let shown = ''
    let want = ''
    let tw: gsap.core.Tween | null = null
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = host
      if (!w || !h) return
      renderer.setSize(w, h, false)
      cover(u.uC0.value, aspect(u.uTex0.value), w / h)
      cover(u.uC1.value, aspect(u.uTex1.value), w / h)
      dirty = true
    }
    const ro = new ResizeObserver(fit)
    ro.observe(host)
    const render = () => dirty && u.uTex0.value && (renderer.render(scene, cam), (dirty = false))
    gsap.ticker.add(render)

    const vid = video.current!
    // removing src alone keeps the old loop playing, and its next 'playing' event would show it over the new slide
    const stop = () => (delete vid.dataset.on, vid.pause(), vid.removeAttribute('src'), vid.load())
    const idle = (s: string) => {
      const q = complete[idx(s)]
      if (q.device !== 'laptop' || q.stillOnly) return
      vid.src = media(s, 'loop.mp4')
      vid.play().catch(() => {})
    }
    // go to the slug in the store: first one cuts in, every later one runs the displacement transition (0.6 s, expo.out)
    const go = async (s: string) => {
      want = s
      const t = await tex(s)
      if (want !== s || shown === s || tw) return
      stop()
      if (!shown) {
        u.uTex0.value = t
        shown = s
        fit()
        return idle(s)
      }
      u.uTex1.value = t
      fit()
      sfx('whoosh')
      tw = gsap.fromTo(u.uProgress, { value: 0 }, {
        value: 1, duration: 0.6, ease: 'expo.out',
        onUpdate: () => void (dirty = true),
        onComplete: () => {
          // both slots hold the new art at rest, drawn at once: no frame of the old texture or its displacement survives
          u.uTex0.value = u.uTex1.value = t
          u.uC0.value.copy(u.uC1.value)
          u.uProgress.value = 0
          shown = s
          tw = null
          renderer.render(scene, cam)
          dirty = false
          if (want !== s) go(want) // the reader skipped ahead during the transition
          else idle(s)
        },
      })
    }
    const unsub = useStore.subscribe((st) => st.caseSlug && st.caseSlug !== want && go(st.caseSlug))
    go(useStore.getState().caseSlug!)
    if (location.search.includes('debug')) (window as unknown as { __case?: unknown }).__case = { u, tween: () => tw, render: () => ((dirty = true), render()) }
    return () => {
      unsub()
      ro.disconnect()
      gsap.ticker.remove(render)
      tw?.kill()
      stop()
      cache.forEach((t) => t.then((x) => x.dispose()))
      disp.dispose()
      mat.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }, [])

  return (
    <div className="device" data-kind={p.device}>
      <div className="screen" ref={screen}>
        <video ref={video} muted loop playsInline onPlaying={(e) => (e.currentTarget.dataset.on = '1')} onError={(e) => e.currentTarget.removeAttribute('src')} />
      </div>
    </div>
  )
}

function List() {
  const img = useRef<HTMLImageElement>(null)
  const [hot, setHot] = useState<string | null>(null)
  useEffect(() => {
    const x = gsap.quickTo(img.current, 'x', { duration: 0.5, ease: 'expo.out' })
    const y = gsap.quickTo(img.current, 'y', { duration: 0.5, ease: 'expo.out' })
    const move = (e: PointerEvent) => (x(e.clientX), y(e.clientY))
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [])
  const open = (s: string) => (showCase(s), useStore.getState().setViewMode('slider'))
  return (
    <div className="case-list">
      <table>
        <thead>
          <tr><th>#</th><th>Name</th><th>Category</th><th>Year</th><th>Stack</th><th>Links</th></tr>
        </thead>
        {[complete, archive].map((rows, a) => (
          <tbody key={a}>
            {a > 0 && rows.length > 0 && <tr className="archive-h"><th colSpan={6}>ARCHIVE</th></tr>}
            {rows.map((q, i) => (
              <tr key={q.slug} style={{ '--i': i + a * N } as React.CSSProperties} onPointerEnter={() => setHot(q.slug)} onPointerLeave={() => setHot(null)}>
                <td>{pad(i + 1 + a * N)}</td>
                <td>{a ? q.name : <button onClick={() => open(q.slug)}>{q.name}</button>}</td>
                <td>{q.cats.join(' · ')}</td>
                <td>{q.year}</td>
                <td>{q.stack.join(', ')}</td>
                <td>{q.links.length ? q.links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noreferrer">{l.label} ↗</a>) : <span className="private">Private / internal</span>}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      <img ref={img} className="follow" data-on={hot || undefined} src={hot ? media(hot, 'poster.avif') : undefined} alt="" />
    </div>
  )
}

export default function CaseStudy() {
  const slug = useStore((s) => s.caseSlug)!
  const mode = useStore((s) => s.viewMode)
  const flip = useStore((s) => s.flip)
  const root = useRef<HTMLDivElement>(null)
  const [on, setOn] = useState(false)
  const i = idx(slug)
  const p = complete[i]
  const step = (d: number) => showCase(complete[(i + d + N) % N].slug)
  // Esc / ✕: fade out fully (0.15 s, styles.css), then close; only then does the camera fly back (Wall.tsx), so they never overlap
  const leave = () => {
    if (!root.current?.hasAttribute('data-on')) return
    setOn(false)
    useStore.setState({ covered: false })
    setTimeout(closeCase, 170)
  }

  useEffect(() => {
    const from = document.activeElement as HTMLElement | null // the poster that opened it (3D tiles leave body)
    requestAnimationFrame(() => setOn(true)) // next frame, so the fade-in transition runs
    root.current?.focus({ preventScroll: true }) // the dialog, not ✕: a stray Enter (deep link, loader) must not close it
    return () => {
      useStore.setState({ covered: false })
      if (from?.isConnected) from.focus({ preventScroll: true })
    }
  }, [])

  // wheel, drag, arrows, Esc; a wheel gesture turns one page then locks until the transition is done
  useEffect(() => {
    let lock = 0
    let x0: number | null = null
    const slider = () => useStore.getState().viewMode === 'slider'
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave()
      else if (e.key === 'Tab') {
        const f = root.current!.querySelectorAll<HTMLElement>('button, a[href], [tabindex="0"]')
        const [a, z] = [f[0], f[f.length - 1]]
        const at = document.activeElement
        const out = at === root.current || !root.current!.contains(at)
        if (out || at === (e.shiftKey ? a : z)) (e.preventDefault(), (e.shiftKey ? z : a).focus())
      }
      else if (slider() && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) step(e.key === 'ArrowRight' ? 1 : -1)
    }
    const wheel = (e: WheelEvent) => {
      if (isMobile || !slider() || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 24 || performance.now() < lock) return
      lock = performance.now() + 1200
      step(Math.sign(e.deltaY || e.deltaX))
    }
    const down = (e: PointerEvent) => void ((e.target as Element).closest('.stage-case') && (x0 = e.clientX))
    const up = (e: PointerEvent) => {
      if (x0 !== null && slider() && Math.abs(e.clientX - x0) > 60) step(e.clientX < x0 ? 1 : -1)
      x0 = null
    }
    const el = root.current!
    addEventListener('keydown', key)
    el.addEventListener('wheel', wheel, { passive: true })
    el.addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    return () => {
      removeEventListener('keydown', key)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
    }
  }, [i])

  // empty or TODO fields are left out, heading and all
  const row = (h: string, s: string) => filled(s) && <><h3>{h}</h3><p>{s}</p></>
  return (
    <div
      ref={root}
      className="case"
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      aria-label={p.name}
      data-lenis-prevent
      data-on={on || undefined}
      data-flip={flip || undefined}
      data-mode={mode}
      onTransitionEnd={(e) => e.target === root.current && on && useStore.setState({ covered: true })}
    >
      <header className="case-top">
        <span className="case-n">05 / WORK — {mode === 'list' ? `${SHIPPED_COUNT} projects` : `${pad(i + 1)}/${pad(N)}`}</span>
        <div className="case-toggle" role="tablist" aria-label="View">
          {(['slider', 'list'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => useStore.getState().setViewMode(m)}>{m.toUpperCase()}</button>
          ))}
        </div>
        <button className="case-close" aria-label="Close case study" onClick={leave}>✕</button>
      </header>
      {mode === 'list' ? (
        <List />
      ) : (
        <>
          <div className="stage-case">{useStore.getState().lite ? <img key={slug} className="device-img fade" src={still(p)} alt="" /> : <Slider slug={slug} />}</div>
          <div className="case-title" key={slug}>
            <p className="case-tag">{catLine(p)}</p>
            <h2>{p.name}</h2>
          </div>
          <aside className="case-col" key={`c-${slug}`}>
            {row('PROBLEM', p.problem)}
            {row('WHAT I BUILT', p.built)}
            {p.metric && <p className="metric"><b>{p.metric.value}</b><span>{p.metric.label}</span></p>}
            {row('RESULT', p.result)}
            {p.stack.length > 0 && <ul className="case-chips">{p.stack.map((s) => <li key={s}>{s}</li>)}</ul>}
            {p.links.length > 0 && (
              <p className="case-links">{p.links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noreferrer">{l.label} ↗</a>)}</p>
            )}
          </aside>
          <nav className="pager" aria-label="Projects">
            <button onClick={() => step(-1)}>← Prev</button>
            <span aria-current="page">{pad(i + 1)} / {pad(N)}</span>
            <button onClick={() => step(1)}>Next →</button>
          </nav>
        </>
      )}
    </div>
  )
}

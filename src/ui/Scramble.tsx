import { useEffect, useState } from 'react'

const GLYPHS = '▓▒░/\\<>[]_#'
const glyph = () => GLYPHS[(Math.random() * GLYPHS.length) | 0]
const scrambled = (t: string) => t.replace(/\S/g, glyph)

// 'in': every char cycles glyphs each 40ms and locks left to right (stagger apart, last one at `duration`).
// 'out': chars flicker to glyphs and vanish left to right. 'static': plain text.
// `replay`: change it to run the same mode again (hover scrambles).
export function useScramble(text: string, mode: 'in' | 'out' | 'static', duration = 900, stagger = 25, replay = 0) {
  const [out, setOut] = useState(() => (mode === 'in' ? scrambled(text) : text))
  useEffect(() => {
    if (mode === 'static') return setOut(text)
    const t0 = performance.now()
    const lockBase = duration - (text.length - 1) * stagger
    const id = setInterval(() => {
      const el = performance.now() - t0
      let done = true
      const s = [...text]
        .map((c, i) => {
          if (c === ' ') return c
          if (mode === 'in') {
            if (el >= lockBase + i * stagger) return c
            done = false
            return glyph()
          }
          const at = i * stagger
          if (el >= at + 160) return ' '
          done = false
          return el < at ? c : glyph()
        })
        .join('')
      setOut(s)
      if (done) clearInterval(id)
    }, 40)
    return () => clearInterval(id)
  }, [text, mode, duration, stagger, replay])
  return out
}

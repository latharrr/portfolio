// Shared by the boot loader (main chunk) and the 3D chunk, so the loader never imports three.
// heroAnchor: the "?" on screen (centre px, height px), written every frame by Hero.tsx.
// handoff.intro: 0 -> 1 dissolves the "?" in; tweened by the loader as the name lands on it.
export const heroAnchor = { x: innerWidth / 2, y: innerHeight / 2, h: 0 }
export const handoff = { intro: 0 }

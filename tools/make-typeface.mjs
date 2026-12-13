// Sora 800 -> three.js typeface JSON for Text3D, kept to the glyphs we use. Run: node tools/make-typeface.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { TTFLoader } from 'three/examples/jsm/loaders/TTFLoader.js'

const GLYPHS = '?'
const buf = readFileSync('node_modules/@fontsource/sora/files/sora-latin-800-normal.woff')
const json = new TTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
json.glyphs = Object.fromEntries([...GLYPHS].map((c) => [c, json.glyphs[c]]))
console.assert(json.glyphs['?']?.o, 'missing ? outline')
writeFileSync('public/fonts/sora-800-q.typeface.json', JSON.stringify(json))
console.log('glyphs', Object.keys(json.glyphs), 'resolution', json.resolution)

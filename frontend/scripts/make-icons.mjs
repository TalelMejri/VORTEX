// Renders the PWA PNG icons from the SVG mark.
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const mark = readFileSync(resolve(root, 'public/brand/vortex-mark-dark.svg'), 'utf8')
const inner = mark.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')

/** A dark tile with the mark centred; `pad` keeps it inside the maskable safe zone. */
const tile = (pad, radius) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="#0C111C"/><g transform="translate(${pad} ${pad}) scale(${(512 - pad * 2) / 48})">${inner}</g></svg>`,
  )

mkdirSync(resolve(root, 'public/icons'), { recursive: true })
const out = (name) => resolve(root, 'public/icons', name)
await sharp(tile(80, 96)).resize(192, 192).png().toFile(out('icon-192.png'))
await sharp(tile(80, 96)).resize(512, 512).png().toFile(out('icon-512.png'))
await sharp(tile(112, 0)).resize(512, 512).png().toFile(out('maskable-512.png'))
await sharp(tile(72, 0)).resize(180, 180).png().toFile(out('apple-touch-icon.png'))
console.log('icons written to public/icons')

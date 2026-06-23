// Generates all PWA / Apple / badge icons from an inline SVG.
// Run with: npm run icons
import sharp from 'sharp'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = resolve(root, 'public/icons')

const flame = (size, pad = 0) => {
  const s = size
  const inner = s - pad * 2
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#16161f"/>
      <stop offset="1" stop-color="#0a0a0f"/>
    </linearGradient>
    <linearGradient id="flame" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffc400"/>
      <stop offset="0.5" stop-color="#ff5722"/>
      <stop offset="1" stop-color="#e0341a"/>
    </linearGradient>
  </defs>
  <rect width="${s}" height="${s}" rx="${s * 0.22}" fill="url(#bg)"/>
  <g transform="translate(${pad},${pad}) scale(${inner / 48})">
    <path transform="translate(8,6) scale(0.67)"
      d="M24 8c3.5 4 2 7.5-.5 10.5C20.5 22 19 25.5 21 29c-3-1-5-4.5-4.5-8C12 24 11 30 14 34.5 17 39 22 40 24 40c6 0 10-4.2 10-10.5 0-5-3-8.5-5.5-12C26 15 27 11 24 8Z"
      fill="url(#flame)"/>
    <circle cx="38" cy="15" r="3.4" fill="#5cf0ff"/>
  </g>
</svg>`
}

const badge = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${size / 2}" fill="#ff5722"/>
  <g transform="translate(${size * 0.2},${size * 0.16}) scale(${(size * 0.6) / 48})">
    <path d="M24 8c3.5 4 2 7.5-.5 10.5C20.5 22 19 25.5 21 29c-3-1-5-4.5-4.5-8C12 24 11 30 14 34.5 17 39 22 40 24 40c6 0 10-4.2 10-10.5 0-5-3-8.5-5.5-12C26 15 27 11 24 8Z" fill="#fff"/>
  </g>
</svg>`

async function png(svg, size, name) {
  const buf = await sharp(Buffer.from(svg)).resize(size, size).png().toBuffer()
  await writeFile(resolve(outDir, name), buf)
  console.log('  ✓', name)
}

await mkdir(outDir, { recursive: true })
console.log('Generating icons →', outDir)
await png(flame(192), 192, 'icon-192.png')
await png(flame(512), 512, 'icon-512.png')
await png(flame(512, 64), 512, 'icon-512-maskable.png') // safe-zone padding
await png(flame(180), 180, 'apple-touch-icon.png')
await png(badge(72), 72, 'badge-72.png')
console.log('Done.')

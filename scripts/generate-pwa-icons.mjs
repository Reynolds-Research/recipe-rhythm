#!/usr/bin/env node
// Generates the app icons for both looks (src/lib/looks.js) using sharp.
//   For My Wife (heart): public/icons/{pwa-192x192,pwa-512x512,pwa-512x512-maskable,apple-touch-icon}.png
//   Recipe Rhythm (bowl): public/icons/recipe-rhythm-{192x192,512x512,512x512-maskable,apple-touch-icon}.png
// plus the iPhone app's icon and launch picture (ios/App/App/Assets.xcassets), still the
// heart: the bowl goes in with the next TestFlight build.
//
// Usage: npm run icons
//   sharp is installed as a devDependency; if somehow missing the script will
//   install it on the fly before continuing.

import { execSync } from 'child_process'
import { mkdir, writeFile, readFile } from 'fs/promises'
import { existsSync } from 'fs'
import { fileURLToPath } from 'url'
import path from 'path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir   = path.join(__dirname, '..')
const iconsDir  = path.join(rootDir, 'public/icons')

// Load sharp, installing it as a devDependency if it isn't present.
async function loadSharp() {
  try {
    return (await import('sharp')).default
  } catch {
    console.log('sharp not found — installing as devDependency...')
    execSync('npm install --save-dev sharp', { cwd: rootDir, stdio: 'inherit' })
    return (await import('sharp')).default
  }
}

const HEART =
  '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78' +
  'l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>'

// Same drawing as Simmer in src/components/Logo.jsx, a little smaller so the bowl's
// wide rim keeps some air around it.
const SIMMER =
  '<g transform="translate(1.8 1.5) scale(0.85)">' +
  '<rect x="5.6" y="6.6" width="2.4" height="4.4" rx="1.2"/><rect x="9.2" y="3" width="2.4" height="8" rx="1.2"/>' +
  '<rect x="12.8" y="5" width="2.4" height="6" rx="1.2"/><rect x="16.4" y="7.6" width="2.4" height="3.4" rx="1.2"/>' +
  '<path d="M2.6 12.8h18.8a.9.9 0 0 1 .9.95A9.3 9.3 0 0 1 13 22h-2a9.3 9.3 0 0 1-9.3-8.25.9.9 0 0 1 .9-.95Z"/></g>'

// Build a standalone SVG string with a colored background at the target size.
// For maskable icons we increase the padding (safe zone) so the mark stays
// well within the inner 80% that all launchers guarantee to show.
function buildSvg(size, maskable = false, mark = HEART) {
  const BRAND = '#D74520'
  const paddingFraction = maskable ? 0.18 : 0.10
  const padding  = Math.round(size * paddingFraction)
  const inner    = size - padding * 2
  const scale    = inner / 24          // lucide heart viewBox is 24×24
  const rx       = maskable ? 0 : Math.round(size * 0.20)  // no radius on maskable

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <rect width="${size}" height="${size}" rx="${rx}" fill="${BRAND}"/>
  <g transform="translate(${padding},${padding}) scale(${scale})">
    <g fill="white">${mark}</g>
  </g>
</svg>`
}

async function run() {
  const sharp = await loadSharp()

  await mkdir(iconsDir, { recursive: true })

  const icons = [
    { name: 'pwa-192x192.png',          size: 192, maskable: false },
    { name: 'pwa-512x512.png',          size: 512, maskable: false },
    { name: 'pwa-512x512-maskable.png', size: 512, maskable: true  },
    { name: 'apple-touch-icon.png',     size: 180, maskable: false },
    { name: 'recipe-rhythm-192x192.png',          size: 192, maskable: false, mark: SIMMER },
    { name: 'recipe-rhythm-512x512.png',          size: 512, maskable: false, mark: SIMMER },
    { name: 'recipe-rhythm-512x512-maskable.png', size: 512, maskable: true,  mark: SIMMER },
    { name: 'recipe-rhythm-apple-touch-icon.png', size: 180, maskable: false, mark: SIMMER },
  ]

  for (const { name, size, maskable, mark } of icons) {
    const svg = buildSvg(size, maskable, mark)
    const outPath = path.join(iconsDir, name)
    await sharp(Buffer.from(svg)).png().toFile(outPath)
    console.log(`  ✓  ${name}  (${size}×${size}${maskable ? ', maskable' : ''})`)
  }

  // iPhone app. Apple rounds the corners itself and refuses icons with transparency.
  const assets = path.join(rootDir, 'ios/App/App/Assets.xcassets')
  await sharp(Buffer.from(buildSvg(1024, true))).flatten({ background: '#D74520' }).removeAlpha()
    .png().toFile(path.join(assets, 'AppIcon.appiconset/AppIcon-512@2x.png'))
  const mark = await sharp(Buffer.from(buildSvg(480))).png().toBuffer()
  const splash = await sharp({ create: { width: 2732, height: 2732, channels: 3, background: '#FAF9F6' } })
    .composite([{ input: mark, gravity: 'center' }]).png().toBuffer()
  for (const suffix of ['', '-1', '-2']) {
    await writeFile(path.join(assets, `Splash.imageset/splash-2732x2732${suffix}.png`), splash)
  }

  console.log(`\nIcons written to public/icons/ and the iPhone app`)
}

run().catch(err => { console.error(err); process.exit(1) })

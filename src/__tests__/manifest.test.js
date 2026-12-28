// @vitest-environment node
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { manifest } from '../../vite.config.js'

// The home screen name and icons everyone gets, except Sara's household
// (public/manifest-for-my-wife.webmanifest, covered in lib/__tests__/looks.test.js).
describe('the default home screen app', () => {
  it('is Recipe Rhythm with the bowl icons, and every icon exists', () => {
    expect(manifest).toMatchObject({ name: 'Recipe Rhythm', short_name: 'Recipe Rhythm' })
    expect(JSON.stringify(manifest)).not.toMatch(/my wife|made with love/i)
    expect(manifest.icons.map((i) => i.src)).toEqual([
      '/icons/recipe-rhythm-192x192.png',
      '/icons/recipe-rhythm-512x512.png',
      '/icons/recipe-rhythm-512x512-maskable.png',
    ])
    for (const { src } of manifest.icons) expect(fs.existsSync(`public${src}`), src).toBe(true)
  })
})

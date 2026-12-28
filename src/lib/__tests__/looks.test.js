import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'node:fs'
import {
  LOOKS, DEFAULT_LOOK, PENDING_LOOK, applyLookToPage, loadLook, rememberedLook,
} from '../looks'

/** A database holding one household's look (or an error). */
const db = (look, error = null) => {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle: vi.fn(async () => ({ data: look ? { look } : null, error })),
  }
  return { from: vi.fn(() => query), query }
}

beforeEach(() => localStorage.clear())

describe('looks', () => {
  it('Recipe Rhythm is the default, and only For My Wife carries the letter', () => {
    expect(DEFAULT_LOOK.name).toBe('Recipe Rhythm')
    expect(DEFAULT_LOOK.letter).toBe(false)
    expect(LOOKS['for-my-wife']).toMatchObject({ name: 'For My Wife', logo: 'heart', letter: true })
  })

  it('reads the signed-in household’s look and remembers it on this device', async () => {
    const supabase = db('for-my-wife')
    expect(await loadLook(supabase, 'sara')).toBe(LOOKS['for-my-wife'])
    expect(supabase.from).toHaveBeenCalledWith('households')
    expect(supabase.query.eq).toHaveBeenCalledWith('id', 'hh-sara')
    expect(rememberedLook()).toBe(LOOKS['for-my-wife'])
    expect(rememberedLook('sara')).toBe(LOOKS['for-my-wife'])
    expect(rememberedLook('someone-else')).toBeNull()
  })

  it('a look this version doesn’t know shows Recipe Rhythm', async () => {
    expect(await loadLook(db('purple'), 'u1')).toBe(DEFAULT_LOOK)
  })

  it('a failed read is passed on, and what was remembered stays', async () => {
    await loadLook(db('for-my-wife'), 'sara')
    await expect(loadLook(db(null, new Error('offline')), 'sara')).rejects.toThrow('offline')
    expect(rememberedLook('sara')).toBe(LOOKS['for-my-wife'])
  })

  it('nothing or nonsense on the device means nothing is remembered', () => {
    expect(rememberedLook()).toBeNull()
    localStorage.setItem('rr_look_v1', '{oops')
    expect(rememberedLook()).toBeNull()
  })
})

describe('the parts of the page outside React', () => {
  beforeEach(() => {
    document.head.innerHTML = `
      <link rel="icon" href="x"><link rel="apple-touch-icon" href="x"><link rel="manifest" href="x">
      <meta name="apple-mobile-web-app-title" content="x"><title>x</title>`
  })
  const page = () => ({
    title: document.title,
    shortcut: document.querySelector('meta[name="apple-mobile-web-app-title"]').content,
    icon: document.querySelector('link[rel="icon"]').getAttribute('href'),
    touch: document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'),
    manifest: document.querySelector('link[rel="manifest"]').getAttribute('href'),
  })

  it.each(Object.keys(LOOKS))('%s: tab, icons and home screen name all switch', (key) => {
    const look = LOOKS[key]
    applyLookToPage(look)
    expect(page()).toEqual({
      title: look.name, shortcut: look.name, icon: look.favicon, touch: look.touchIcon, manifest: look.manifest,
    })
  })

  it('stays as it is while the look isn’t known', () => {
    applyLookToPage(PENDING_LOOK)
    expect(document.title).toBe('x')
  })

  it('the page everyone downloads starts as Recipe Rhythm', () => {
    const html = fs.readFileSync('index.html', 'utf8')
    expect(html).not.toMatch(/for my wife/i)
    expect(html).toContain('<title>Recipe Rhythm</title>')
    expect(html).toContain(DEFAULT_LOOK.favicon)
    expect(html).toContain(DEFAULT_LOOK.touchIcon)
  })

  it('Sara’s home screen version keeps her name and the heart icons, and every icon exists', () => {
    const hers = JSON.parse(fs.readFileSync(`public${LOOKS['for-my-wife'].manifest}`, 'utf8'))
    expect(hers).toMatchObject({ name: 'For My Wife', short_name: 'For My Wife', start_url: '/', scope: '/' })
    expect(hers.icons.map((i) => i.src)).toEqual([
      '/icons/pwa-192x192.png', '/icons/pwa-512x512.png', '/icons/pwa-512x512-maskable.png',
    ])
    const files = [...hers.icons.map((i) => i.src), ...Object.values(LOOKS).flatMap((l) => [l.favicon, l.touchIcon])]
    for (const file of files) expect(fs.existsSync(`public${file}`), file).toBe(true)
  })
})

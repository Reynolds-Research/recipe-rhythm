import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  EMPTY_DRAFT, draftFromLink, draftFromScreenshots, draftFromWords, clearDraft, loadDraft, saveDraft,
} from '../recipeDraft'

// PRD-009: whatever she starts from, she ends up checking one kind of draft.

const LIST = [{ name: 'gnocchi', quantity: '1', unit: 'lb', notes: null }, { name: 'spinach', quantity: '5', unit: 'oz', notes: null }]
const read = (over = {}, components = {}) => vi.fn(async () => ({
  components: {
    name: 'Skillet Gnocchi', cuisine_type: 'Italian', flavor_profile: 'Savory', proteins: [], cooking_method: 'Pan-seared',
    main_carb: 'Pasta', dietary_tags: ['Vegetarian'], dairy_components: ['Mozzarella'], vegetables: ['Spinach'], fruits: [],
    prep_time_minutes: 30, ...components,
  },
  structured: LIST, classified: [{ name: 'gnocchi', essentiality: 'essential' }], servings: 4, source: 'estimated', page: null, ...over,
}))
const prepare = async (f) => ({ data: f, mediaType: 'image/jpeg' })

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => { vi.restoreAllMocks(); localStorage.clear() })

describe('draftFromScreenshots', () => {
  it('fills the name, tags and real list', async () => {
    const r = read({ source: 'screenshot' })
    const out = await draftFromScreenshots(['a', 'b'], { read: r, prepare })
    expect(r).toHaveBeenCalledWith({ name: '', url: '', images: [{ data: 'a', mediaType: 'image/jpeg' }, { data: 'b', mediaType: 'image/jpeg' }] })
    expect(out).toMatchObject({ ok: true, message: null })
    expect(out.draft).toMatchObject({
      name: 'Skillet Gnocchi', cuisineType: 'Italian', mainCarb: 'Pasta', dietaryTags: ['Vegetarian'], prepTimeMinutes: 30, recipeUrl: '',
      ingredients: { ingredients_structured: LIST, servings: 4, ingredients_source: 'screenshot' },
    })
  })

  it('added to a draft: keeps its link, notes and the name and tags she set', async () => {
    const base = { ...EMPTY_DRAFT, recipeUrl: 'https://instagram.com/p/1', name: 'Friday Gnocchi', cuisineType: 'French', notes: 'from Jo' }
    const out = await draftFromScreenshots(['a'], { base, read: read({ source: 'screenshot' }), prepare })
    expect(out.draft).toMatchObject({ recipeUrl: 'https://instagram.com/p/1', name: 'Friday Gnocchi', cuisineType: 'French', notes: 'from Jo', mainCarb: 'Pasta' })
    expect(out.draft.ingredients.ingredients_source).toBe('screenshot')
  })

  it('more than 3 is refused before any reading', async () => {
    const r = read()
    expect(await draftFromScreenshots(['a', 'b', 'c', 'd'], { read: r, prepare })).toEqual({ ok: false, message: 'Pick up to 3 screenshots.' })
    expect(r).not.toHaveBeenCalled()
  })

  it('no list found, or a file that is not a picture: says so', async () => {
    expect(await draftFromScreenshots(['a'], { read: async () => null, prepare }))
      .toEqual({ ok: false, message: 'Couldn’t find an ingredient list in those screenshots. Try clearer ones.' })
    expect(await draftFromScreenshots(['a'], { read: read(), prepare: async () => { throw new Error('no') } }))
      .toEqual({ ok: false, message: 'Couldn’t read those screenshots. Try again.' })
  })
})

describe('draftFromLink', () => {
  it('reads the page: the real list, with its link', async () => {
    const r = read({ source: 'page', page: { read: true, kind: 'recipe' } })
    const out = await draftFromLink('broccyourbody.com/x', { read: r })
    expect(r).toHaveBeenCalledWith({ url: 'https://broccyourbody.com/x', readPage: true, onPage: expect.any(Function) })
    expect(out.draft).toMatchObject({ name: 'Skillet Gnocchi', recipeUrl: 'https://broccyourbody.com/x' })
    expect(out.draft.ingredients.ingredients_source).toBe('page')
    expect(out.message).toBeNull()
  })

  it('a site that refuses: keeps the link, invents nothing', async () => {
    const out = await draftFromLink('https://www.instagram.com/p/1', { read: read({ page: { read: false, reason: 'blocked' } }) })
    expect(out.ok).toBe(true)
    expect(out.draft).toEqual({ ...EMPTY_DRAFT, recipeUrl: 'https://www.instagram.com/p/1' })
    expect(out.message).toBe('This site doesn’t let apps read its recipes. Add screenshots for the exact amounts.')
  })

  it('a site that refuses and no list at all: still says the site refused', async () => {
    const refused = async ({ onPage }) => { onPage({ read: false, reason: 'blocked' }); return null }
    expect((await draftFromLink('https://a.com', { read: refused })).message).toMatch(/^This site doesn’t let apps read/)
  })

  it('the reader is down: keeps the link and says so', async () => {
    for (const r of [async () => null, async () => { throw new Error('x') }]) {
      const out = await draftFromLink('https://a.com', { read: r })
      expect(out.draft).toEqual({ ...EMPTY_DRAFT, recipeUrl: 'https://a.com' })
      expect(out.message).toMatch(/Couldn’t read the recipe page/)
    }
  })

  it('no link: asks for one', async () => {
    expect((await draftFromLink('  ', { read: read() })).ok).toBe(false)
  })
})

describe('draftFromWords', () => {
  it('fills it in as a guess and keeps her words in the notes', async () => {
    const r = read()
    const out = await draftFromWords(' gnocchi with spinach, a pound of gnocchi ', { read: r })
    expect(r).toHaveBeenCalledWith({ description: 'gnocchi with spinach, a pound of gnocchi' })
    expect(out.draft).toMatchObject({ name: 'Skillet Gnocchi', notes: 'gnocchi with spinach, a pound of gnocchi' })
    expect(out.draft.ingredients.ingredients_source).toBe('estimated')
  })

  it('just a name leaves the notes empty', async () => {
    const out = await draftFromWords('skillet  gnocchi.', { read: read() })
    expect(out.draft).toMatchObject({ name: 'Skillet Gnocchi', notes: '' })
  })

  it('the reader is down: a short name becomes the name; longer words are kept as notes', async () => {
    const down = async () => null
    expect((await draftFromWords('turkey chili', { read: down })).draft).toEqual({ ...EMPTY_DRAFT, name: 'Turkey Chili' })
    const out = await draftFromWords('chicken, rice and broccoli', { read: down })
    expect(out).toMatchObject({ ok: true, draft: { name: '', notes: 'chicken, rice and broccoli', ingredients: null } })
    expect(out.message).toMatch(/Couldn’t fill in/)
  })

  it('nothing said: asks for something', async () => {
    expect((await draftFromWords('  ', { read: read() })).ok).toBe(false)
  })
})

describe('the unsaved draft', () => {
  const draft = { ...EMPTY_DRAFT, name: 'Tacos' }

  it('comes back for the same person, and is gone once cleared', () => {
    saveDraft('u1', draft)
    expect(loadDraft('u1')).toEqual(draft)
    expect(loadDraft('u2')).toBeNull()
    clearDraft('u1')
    expect(loadDraft('u1')).toBeNull()
  })

  it('is dropped after a day', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-22T12:00:00'))
    saveDraft('u1', draft)
    vi.setSystemTime(new Date('2026-12-23T12:00:01'))
    expect(loadDraft('u1')).toBeNull()
    vi.useRealTimers()
  })

  it('a broken or half-saved one loads as nothing or with every field present; blocked storage never throws', () => {
    localStorage.setItem('rr-recipe-draft:u1', '{oops')
    expect(loadDraft('u1')).toBeNull()
    localStorage.setItem('rr-recipe-draft:u1', JSON.stringify({ savedAt: Date.now(), draft: { name: 'Tacos' } }))
    expect(loadDraft('u1')).toEqual(draft)
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    expect(() => saveDraft('u1', draft)).not.toThrow()
    expect(loadDraft('u1')).toBeNull()
  })
})

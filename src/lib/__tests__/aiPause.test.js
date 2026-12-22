/**
 * What she sees when the month's AI help is used up (ADR-006).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('../supabase.js', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }))

import { apiFetch } from '../apiClient'
import { aiPauseMessage, clearAiPause } from '../aiPause'
import { draftFromLink, draftFromScreenshots, draftFromWords } from '../recipeDraft'
import { fillMissingIngredients, readLinkedRecipes } from '../recipeIngredients'
import { linkMessage, screenshotMessage } from '../../pages/Vault/recipeSourceHelpers'

const PAUSED = 'Your AI help is used up for this month. It’s back January 1.'
const capAnswer = (scope = 'household') => new Response(
  JSON.stringify({ error: 'ai_cap_reached', scope, resets_on: '2027-01-01' }), { status: 429 })
const prepare = async (f) => ({ data: f, mediaType: 'image/jpeg' })

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-22T12:00:00Z'), toFake: ['Date'] })
  vi.stubGlobal('fetch', vi.fn(async () => capAnswer()))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  clearAiPause()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('noticing', () => {
  it('a refusal sets the message, and the caller can still read the answer', async () => {
    const res = await apiFetch('/api/grocery-list', { method: 'POST' })
    expect(aiPauseMessage()).toBe(PAUSED)
    expect((await res.json()).error).toBe('ai_cap_reached')
  })
  it('the shared limit is worded as the app\'s, not hers', async () => {
    fetch.mockResolvedValue(capAnswer('everyone'))
    await apiFetch('/api/grocery-list')
    expect(aiPauseMessage()).toBe('The app’s AI help is used up for this month. It’s back January 1.')
  })
  it('is over on the 1st, or as soon as the AI answers again', async () => {
    await apiFetch('/api/grocery-list')
    expect(aiPauseMessage(new Date('2027-01-01T00:00:00Z'))).toBeNull()
    fetch.mockResolvedValue(new Response('{}', { status: 200 }))
    await apiFetch('/api/grocery-list')
    expect(aiPauseMessage()).toBeNull()
  })
  it('the per-minute limit is not the monthly one', async () => {
    fetch.mockResolvedValue(new Response('{"error":"rate_limited"}', { status: 429 }))
    await apiFetch('/api/grocery-list')
    expect(aiPauseMessage()).toBeNull()
  })
})

describe('adding a recipe while paused: she can still save it', () => {
  it('from screenshots', async () => {
    const out = await draftFromScreenshots(['a'], { prepare })
    expect(out).toMatchObject({ ok: true, message: `${PAUSED} You can still name it and save it.` })
  })
  it('from a link, which is kept', async () => {
    const out = await draftFromLink('nyt.com/x')
    expect(out).toMatchObject({ ok: true, message: `${PAUSED} You can still name it and save the link.` })
    expect(out.draft.recipeUrl).toBe('https://nyt.com/x')
  })
  it('from her words, which are kept', async () => {
    const out = await draftFromWords('tacos, with beef')
    expect(out).toMatchObject({ ok: true, message: `${PAUSED} You can still save it.` })
    expect(out.draft.notes).toBe('tacos, with beef')
  })
})

describe('elsewhere while paused', () => {
  it('a card\'s link and screenshots say it, but "too many" stays "too many"', async () => {
    await apiFetch('/api/analyze-recipe')
    expect(linkMessage({ ok: false }).message).toBe(PAUSED)
    expect(screenshotMessage({ ok: false, reason: 'unreadable' }).message).toBe(PAUSED)
    expect(screenshotMessage({ ok: false, reason: 'too-many' }).message).toBe('Pick up to 3 screenshots.')
  })

  it.each([['filling in', fillMissingIngredients], ['reading links', readLinkedRecipes]])('%s many recipes stops at the first refusal', async (_label, run) => {
    const rows = ['A', 'B', 'C'].map((name) => ({ id: name, name, recipe_url: 'https://x.test', ingredients_source: null }))
    const query = { select: () => query, eq: () => query, is: () => query, not: () => query, order: async () => ({ data: rows, error: null }) }
    const out = await run({ from: () => query }, 'u1')
    expect(fetch).toHaveBeenCalledOnce()
    expect(out.failed).toEqual(['A'])
  })
})

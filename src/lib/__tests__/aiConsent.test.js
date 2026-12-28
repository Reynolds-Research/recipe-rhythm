/** Nothing goes to the AI before a yes (PRD-010 2.3). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const auth = vi.hoisted(() => ({ session: null, updateUser: null }))
vi.mock('../supabase.js', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: auth.session } }), updateUser: (...a) => auth.updateUser(...a) } },
}))

import { apiFetch, authedFetch } from '../apiClient'
import { aiPauseMessage, clearAiPause } from '../aiPause'
import { forgetAiAnswers, onAiQuestion, saveAiAnswer, savedAiAnswer } from '../aiConsent'

const signedIn = (ai_allowed) => ({ access_token: 't', user: { id: 'u1', user_metadata: { ai_allowed } } })

beforeEach(() => {
  forgetAiAnswers()
  clearAiPause()
  auth.session = signedIn(undefined)
  auth.updateUser = vi.fn(async () => ({ error: null }))
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
})
afterEach(() => vi.unstubAllGlobals())

describe('asking', () => {
  it('sends nothing until they answer, then sends it on a yes', async () => {
    let answer
    onAiQuestion(() => new Promise((r) => { answer = r }))
    const call = apiFetch('/api/analyze-recipe', { method: 'POST' })
    await vi.waitFor(() => expect(answer).toBeTypeOf('function'))
    expect(fetch).not.toHaveBeenCalled()
    answer(true)
    expect((await call).status).toBe(200)
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('sends nothing on a no, and the screens say why', async () => {
    onAiQuestion(async () => false)
    const res = await apiFetch('/api/grocery-list', { method: 'POST' })
    expect(fetch).not.toHaveBeenCalled()
    expect(res.status).toBe(403)
    expect(aiPauseMessage()).toBe('AI help is turned off. You can turn it on in Settings.')
  })

  it('asks once when several things are waiting', async () => {
    const ask = vi.fn(async () => true)
    onAiQuestion(ask)
    await Promise.all([apiFetch('/api/a'), apiFetch('/api/b'), apiFetch('/api/c')])
    expect(ask).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('is a no when nothing is on screen to ask', async () => {
    expect((await apiFetch('/api/a')).status).toBe(403)
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('the saved answer', () => {
  it.each([[true, 1], [false, 0]])('%s: never asks again', async (saved, sent) => {
    auth.session = signedIn(saved)
    const ask = vi.fn()
    onAiQuestion(ask)
    await apiFetch('/api/a')
    expect(ask).not.toHaveBeenCalled()
    expect(fetch).toHaveBeenCalledTimes(sent)
  })

  it('a new answer counts right away, before the session catches up', async () => {
    auth.session = signedIn(true)
    await saveAiAnswer('u1', false)
    expect(auth.updateUser).toHaveBeenCalledWith({ data: { ai_allowed: false, ai_answered_at: expect.any(String) } })
    expect((await apiFetch('/api/a')).status).toBe(403)
    await saveAiAnswer('u1', true)
    expect(aiPauseMessage()).toBeNull()
    expect((await apiFetch('/api/a')).status).toBe(200)
  })

  it('a newer answer from another device wins over this one’s', async () => {
    await saveAiAnswer('u1', true)
    auth.session = signedIn(false)
    auth.session.user.user_metadata.ai_answered_at = '2999-01-01T00:00:00.000Z'
    expect((await apiFetch('/api/a')).status).toBe(403)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('if it can’t be saved, a no still stands but a yes doesn’t', async () => {
    auth.updateUser = async () => ({ error: new Error('offline') })
    await expect(saveAiAnswer('u1', true)).rejects.toThrow('offline')
    expect(savedAiAnswer(auth.session.user)).toBeNull()
    await expect(saveAiAnswer('u1', false)).rejects.toThrow('offline')
    expect(savedAiAnswer(auth.session.user)).toBe(false)
  })

  it('is one person’s, not the phone’s', async () => {
    await saveAiAnswer('u1', true)
    expect(savedAiAnswer({ id: 'u2', user_metadata: {} })).toBeNull()
  })
})

it('deleting an account isn’t AI, so it never asks', async () => {
  auth.session = signedIn(false)
  await authedFetch('/api/delete-account', { method: 'POST' })
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer t')
})

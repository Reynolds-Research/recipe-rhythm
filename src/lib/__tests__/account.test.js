import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const auth = vi.hoisted(() => ({
  getSession: vi.fn(async () => ({ data: { session: { access_token: 't' } } })), getUser: vi.fn(), signOut: vi.fn(async () => ({ error: null })),
}))
vi.mock('../supabase.js', () => ({ supabase: { auth } }))
import { deleteMyAccount } from '../account'

beforeEach(() => {
  vi.clearAllMocks()
  auth.getUser.mockResolvedValue({ error: null })
  localStorage.setItem('rr_look_v1', 'x')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.unstubAllGlobals())
const server = (fn) => vi.stubGlobal('fetch', vi.fn(fn))

describe('deleteMyAccount', () => {
  it('asks the server, signs out and clears this phone', async () => {
    server(async () => new Response('{"deleted":true}'))
    await deleteMyAccount()
    expect(fetch).toHaveBeenCalledWith('/api/delete-account', expect.objectContaining({ method: 'POST', body: '{"confirm":"DELETE"}' }))
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(localStorage.getItem('rr_look_v1')).toBeNull()
  })

  it.each([
    ['refused', async () => new Response('{}', { status: 500 })],
    ['no answer', async () => { throw new TypeError('offline') }],
  ])('%s: stays signed in and keeps everything', async (_label, answer) => {
    server(answer)
    await expect(deleteMyAccount()).rejects.toThrow('delete-account failed')
    expect(auth.signOut).not.toHaveBeenCalled()
    expect(localStorage.getItem('rr_look_v1')).toBe('x')
  })

  it('the answer got lost but the account is gone: counts as deleted', async () => {
    server(async () => { throw new TypeError('dropped') })
    auth.getUser.mockResolvedValue({ error: { code: 'user_not_found' } })
    await deleteMyAccount()
    expect(auth.signOut).toHaveBeenCalled()
  })
})

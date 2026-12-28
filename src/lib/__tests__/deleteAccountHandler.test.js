/**
 * Deleting an account, on the server (PRD-010 2.2). What the database step does
 * is checked against a real database: supabase/rehearsal/12_delete_account_checks.sql.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { createDeleteAccountHandler, photoPath } from '../../../api/_lib/deleteAccountHandler.js'

const urlOf = (path) => `https://x.supabase.co/storage/v1/object/public/recipe_images/${path}`

/** A fake kitchen: who lives in it, the photos on its recipes, the files each person uploaded. */
function fake({ members = ['me'], recipePhotos = [], files = {}, fail = {} } = {}) {
  const steps = []
  const answer = (data, error) => Promise.resolve({ data: error ? null : data, error: error ?? null })
  const supabase = {
    from(table) {
      const query = {
        select: () => query,
        eq: () => query,
        not: () => answer(recipePhotos.map((image_url) => ({ image_url })), fail.recipes),
        maybeSingle: () => answer(members.length ? { household_id: 'h1' } : null),
        then: (ok, bad) => answer(table === 'household_members' ? members.map((user_id) => ({ user_id })) : []).then(ok, bad),
      }
      return query
    },
    storage: {
      from: () => ({
        list: (folder, { offset, limit }) => answer((files[folder] ?? []).slice(offset, offset + limit).map((name) => ({ name })), fail.list),
        remove: (paths) => { steps.push(['photos', paths]); return answer([], fail.remove) },
      }),
    },
    rpc: (name, args) => { steps.push([name, args]); return answer({ kitchen: 'deleted' }, fail.rpc) },
  }
  return { supabase, steps }
}

async function run(supabase, { body = { confirm: 'DELETE' }, user = { id: 'me' } } = {}) {
  const res = { statusCode: 200, status(c) { this.statusCode = c; return this }, json(b) { this.body = b; return this } }
  await createDeleteAccountHandler({ supabase })({ body, user }, res)
  return res
}

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })

describe('delete-account', () => {
  it('living alone: every photo goes, then the account', async () => {
    const { supabase, steps } = fake({
      files: { me: ['1.jpg', 'loose.jpg'] },
      recipePhotos: [urlOf('me/1.jpg'), urlOf('left-earlier/2.jpg'), 'https://elsewhere.test/3.jpg'],
    })
    const res = await run(supabase)
    expect(res.body).toEqual({ deleted: true, kitchen: 'deleted' })
    expect(steps).toEqual([
      ['photos', ['me/1.jpg', 'me/loose.jpg', 'left-earlier/2.jpg']],
      ['rr_delete_account', { p_user_id: 'me' }],
    ])
  })

  it('sharing a kitchen: photos on its recipes stay for the other person', async () => {
    const { supabase, steps } = fake({
      members: ['me', 'sara'], files: { me: ['1.jpg', 'loose.jpg'] }, recipePhotos: [urlOf('me/1.jpg'), urlOf('sara/2.jpg')],
    })
    await run(supabase)
    expect(steps[0]).toEqual(['photos', ['me/loose.jpg']])
  })

  it('looks past the first 1,000 files', async () => {
    const names = Array.from({ length: 1001 }, (_, i) => `${i}.jpg`)
    const { supabase, steps } = fake({ files: { me: names } })
    await run(supabase)
    expect(steps.filter(([s]) => s === 'photos').flatMap(([, p]) => p)).toHaveLength(1001)
  })

  it.each(['list', 'remove', 'recipes'])('if the photos can’t be deleted (%s), the account is left alone', async (step) => {
    const { supabase, steps } = fake({ files: { me: ['1.jpg'] }, fail: { [step]: new Error('down') } })
    const res = await run(supabase)
    expect(res.statusCode).toBe(500)
    expect(steps.some(([s]) => s === 'rr_delete_account')).toBe(false)
  })

  it('says so when the database step fails', async () => {
    const res = await run(fake({ fail: { rpc: new Error('no') } }).supabase)
    expect(res).toMatchObject({ statusCode: 500, body: { error: 'delete_failed' } })
  })

  it('deletes the signed-in account, whatever the request says', async () => {
    const { supabase, steps } = fake()
    await run(supabase, { body: { confirm: 'DELETE', user_id: 'sara', p_user_id: 'sara' } })
    expect(steps).toEqual([['rr_delete_account', { p_user_id: 'me' }]])
  })

  it.each([[undefined], [{}], [{ confirm: true }], [{ confirm: 'delete' }]])('does nothing without the confirmation: %j', async (body) => {
    const { supabase, steps } = fake()
    // `undefined` would fall back to run()'s default, so send null for it.
    const res = await run(supabase, { body: body ?? null })
    expect(res.statusCode).toBe(400)
    expect(steps).toEqual([])
  })

  it('needs the server’s database key', async () => {
    expect((await run(null)).statusCode).toBe(503)
  })

  it('both servers check the sign-in first', () => {
    expect(readFileSync('api/delete-account.js', 'utf8')).toMatch(/requireAuth\(req\)[\s\S]*return handle\(req, res\)/)
    expect(readFileSync('api-server.mjs', 'utf8')).toContain("app.post('/api/delete-account', requireAuthMiddleware, createDeleteAccountHandler(")
  })
})

it('photoPath: only our own photos', () => {
  expect(photoPath(urlOf('me/a%20b.jpg?x=1'))).toBe('me/a b.jpg')
  expect(photoPath('https://elsewhere.test/a.jpg')).toBeNull()
  expect(photoPath(null)).toBeNull()
})

/**
 * Deleting an account, on the server (PRD-010 2.2). What the database step does
 * is checked against a real database: supabase/rehearsal/12_delete_account_checks.sql.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { createDeleteAccountHandler, photoPath } from '../../../api/_lib/deleteAccountHandler.js'

const urlOf = (path) => `https://x.supabase.co/storage/v1/object/public/recipe_images/${path}`

/**
 * A fake database. `kitchen`: photos on the recipes in their kitchen; `after`:
 * photos on every recipe left once the account is gone; `files`: uploads.
 */
function fake({ kitchen = [], after = [], files = {}, fail = {} } = {}) {
  const steps = []
  const answer = (data, error) => Promise.resolve({ data: error ? null : data, error: error ?? null })
  const supabase = {
    from: () => {
      let everybody = true
      const query = {
        select: () => query,
        like: () => query,
        order: () => query,
        eq: () => { everybody = false; return query },
        maybeSingle: () => answer({ household_id: 'h1' }, fail.member),
        range: (from, to) => answer((everybody ? after : kitchen).slice(from, to + 1).map((image_url) => ({ image_url })), everybody ? fail.after : fail.recipes),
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
  it('living alone: the account goes, then every photo', async () => {
    const { supabase, steps } = fake({
      files: { me: ['1.jpg', 'loose.jpg'] },
      kitchen: [urlOf('me/1.jpg'), urlOf('left-earlier/2.jpg')],
    })
    const res = await run(supabase)
    expect(res.body).toEqual({ deleted: true, kitchen: 'deleted' })
    expect(steps).toEqual([
      ['rr_delete_account', { p_user_id: 'me' }],
      ['photos', ['me/1.jpg', 'me/loose.jpg', 'left-earlier/2.jpg']],
    ])
  })

  it('a photo that a remaining recipe shows stays: the other person’s kitchen, or anyone else’s', async () => {
    const { supabase, steps } = fake({
      files: { me: ['1.jpg', 'loose.jpg'] },
      kitchen: [urlOf('me/1.jpg'), urlOf('stranger/2.jpg')],
      after: [urlOf('me/1.jpg'), urlOf('stranger/2.jpg')],
    })
    await run(supabase)
    expect(steps[1]).toEqual(['photos', ['me/loose.jpg']])
  })

  it('looks past the first 1,000 files and recipes', async () => {
    const names = Array.from({ length: 1001 }, (_, i) => `${i}.jpg`)
    const { supabase, steps } = fake({ files: { me: names }, after: names.map((n) => urlOf(`her/${n}`)).concat(urlOf('me/7.jpg')) })
    await run(supabase)
    const gone = steps.filter(([s]) => s === 'photos').flatMap(([, p]) => p)
    expect(gone).toHaveLength(1000)
    expect(gone).not.toContain('me/7.jpg')
  })

  it.each(['list', 'member', 'recipes'])('if the photos can’t be listed (%s), nothing is deleted', async (step) => {
    const { supabase, steps } = fake({ files: { me: ['1.jpg'] }, fail: { [step]: new Error('down') } })
    expect((await run(supabase)).statusCode).toBe(500)
    expect(steps).toEqual([])
  })

  it('if the account can’t be deleted, every photo is still there', async () => {
    const { supabase, steps } = fake({ files: { me: ['1.jpg'] }, kitchen: [urlOf('me/1.jpg')], fail: { rpc: new Error('no') } })
    expect(await run(supabase)).toMatchObject({ statusCode: 500, body: { error: 'delete_failed' } })
    expect(steps.some(([s]) => s === 'photos')).toBe(false)
  })

  it.each(['remove', 'after'])('if the photos can’t be deleted afterwards (%s), it’s logged and the account is still gone', async (step) => {
    const { supabase, steps } = fake({ files: { me: ['1.jpg'] }, fail: { [step]: new Error('down') } })
    expect((await run(supabase)).body.deleted).toBe(true)
    expect(steps.filter(([s]) => s === 'photos')).toHaveLength(step === 'remove' ? 2 : 0)
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('recipe_images: me/1.jpg'), 'down')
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

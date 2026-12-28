/**
 * Delete my account (PRD-010 2.2). Shared by api-server.mjs and
 * api/delete-account.js, like the other handlers.
 *
 * Mental model: moving out. Whoever lives alone takes the whole kitchen with
 * them; if someone else still lives there, the kitchen stays theirs.
 *
 *   1. Photos first. They're files, which the database can't delete. If this
 *      fails, nothing else has happened and they can try again. The other way
 *      round, a failure would leave photos that nobody can reach to delete.
 *   2. Then rr_delete_account (20261229000001_delete_account.sql) does the
 *      rest in one all-or-nothing step, the sign-in included.
 *
 * Whose account it is comes from the sign-in token, never from the request.
 */
const BUCKET = 'recipe_images'
const PAGE = 1000

/** The file behind a recipe's image_url, or null when it isn't one of ours. */
export function photoPath(url) {
  const path = String(url ?? '').split(`/${BUCKET}/`)[1]
  return path ? decodeURIComponent(path.split('?')[0]) : null
}

const check = ({ data, error }) => {
  if (error) throw error
  return data
}

async function uploadedBy(bucket, userId) {
  const paths = []
  for (let offset = 0; ; offset += PAGE) {
    const files = check(await bucket.list(userId, { limit: PAGE, offset })) ?? []
    paths.push(...files.map((f) => `${userId}/${f.name}`))
    if (files.length < PAGE) return paths
  }
}

async function deletePhotos(supabase, userId) {
  const bucket = supabase.storage.from(BUCKET)
  const mine = check(await supabase.from('household_members').select('household_id').eq('user_id', userId).maybeSingle())
  let inKitchen = []
  let someoneStays = false
  if (mine) {
    const members = check(await supabase.from('household_members').select('user_id').eq('household_id', mine.household_id))
    someoneStays = members.some((m) => m.user_id !== userId)
    const recipes = check(await supabase.from('vault').select('image_url')
      .eq('household_id', mine.household_id).not('image_url', 'is', null))
    inKitchen = recipes.map((r) => photoPath(r.image_url)).filter(Boolean)
  }
  const uploaded = await uploadedBy(bucket, userId)
  // The photo on a recipe that stays, stays with it.
  const paths = someoneStays
    ? uploaded.filter((p) => !inKitchen.includes(p))
    : [...new Set([...uploaded, ...inKitchen])]
  for (let i = 0; i < paths.length; i += PAGE) check(await bucket.remove(paths.slice(i, i + PAGE)))
}

export function createDeleteAccountHandler({ supabase }) {
  return async function deleteAccountHandler(req, res) {
    if (!supabase) return res.status(503).json({ error: 'not_configured' })
    // So that nothing deletes an account by calling the wrong address.
    if (req.body?.confirm !== 'DELETE') return res.status(400).json({ error: 'not_confirmed' })
    try {
      await deletePhotos(supabase, req.user.id)
      const done = check(await supabase.rpc('rr_delete_account', { p_user_id: req.user.id }))
      return res.json({ deleted: true, kitchen: done?.kitchen })
    } catch (err) {
      console.error('[api] delete-account failed:', err?.message || err)
      return res.status(500).json({ error: 'delete_failed' })
    }
  }
}

/**
 * Delete my account (PRD-010 2.2). Shared by api-server.mjs and
 * api/delete-account.js, like the other handlers.
 *
 * Mental model: moving out. Whoever lives alone takes the whole kitchen with
 * them; if someone else still lives there, the kitchen stays theirs.
 *
 *   1. List the photos. If that fails, nothing has happened and they can try again.
 *   2. rr_delete_account (20261229000001_delete_account.sql) deletes the
 *      account in one all-or-nothing step, the sign-in included.
 *   3. Only then delete the photos no recipe shows any more. They're files,
 *      which the database can't delete. The other way round, a failed step 2
 *      would leave them their account with every photo gone. If this step
 *      fails, the account is still gone; the log lists the files to clear.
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

/** Every row, however many: the API hands them out a page at a time. */
async function all(page) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const some = check(await page(from)) ?? []
    rows.push(...some)
    if (some.length < PAGE) return rows
  }
}

/** The photos on recipes: one kitchen's, or everybody's. */
async function onRecipes(supabase, householdId) {
  const rows = await all((from) => {
    let recipes = supabase.from('vault').select('image_url').like('image_url', `%/${BUCKET}/%`)
    if (householdId) recipes = recipes.eq('household_id', householdId)
    return recipes.order('id').range(from, from + PAGE - 1)
  })
  return rows.map((r) => photoPath(r.image_url)).filter(Boolean)
}

/** What they uploaded, and what's on the recipes in their kitchen. */
async function listPhotos(supabase, userId) {
  const files = await all((offset) => supabase.storage.from(BUCKET).list(userId, { limit: PAGE, offset }))
  const mine = check(await supabase.from('household_members').select('household_id').eq('user_id', userId).maybeSingle())
  const inKitchen = mine ? await onRecipes(supabase, mine.household_id) : []
  return [...new Set([...files.map((f) => `${userId}/${f.name}`), ...inKitchen])]
}

/** A photo on a recipe that is still there, in any kitchen, stays with it. */
async function deleteUnused(supabase, paths) {
  if (paths.length === 0) return
  const used = new Set(await onRecipes(supabase))
  const unused = paths.filter((p) => !used.has(p))
  for (let i = 0; i < unused.length; i += PAGE) {
    check(await supabase.storage.from(BUCKET).remove(unused.slice(i, i + PAGE)))
  }
}

export function createDeleteAccountHandler({ supabase }) {
  return async function deleteAccountHandler(req, res) {
    if (!supabase) return res.status(503).json({ error: 'not_configured' })
    // So that nothing deletes an account by calling the wrong address.
    if (req.body?.confirm !== 'DELETE') return res.status(400).json({ error: 'not_confirmed' })
    try {
      const photos = await listPhotos(supabase, req.user.id)
      const done = check(await supabase.rpc('rr_delete_account', { p_user_id: req.user.id }))
      await deleteUnused(supabase, photos)
        .catch(() => deleteUnused(supabase, photos)) // a hiccup: once more
        .catch((err) => console.error(`[api] delete-account: photos left in ${BUCKET}: ${photos.join(', ')}:`, err?.message || err))
      return res.json({ deleted: true, kitchen: done?.kitchen })
    } catch (err) {
      console.error('[api] delete-account failed:', err?.message || err)
      return res.status(500).json({ error: 'delete_failed' })
    }
  }
}

/** account.js — deleting your own account (PRD-010 2.2). */
import { supabase } from './supabase.js'
import { authedFetch } from './apiClient.js'

/**
 * Deletes the signed-in account, then clears this phone. Rejects if it didn't
 * happen. The server decides whose account it is, from the sign-in.
 */
export async function deleteMyAccount() {
  let res = null
  try {
    res = await authedFetch('/api/delete-account', { method: 'POST', body: JSON.stringify({ confirm: 'DELETE' }) })
  } catch (err) {
    console.error('[account] delete: no answer', err?.message || err)
  }
  // An answer can get lost after the work was done, so ask whether the account is still there.
  if (!res?.ok) {
    const { error } = await supabase.auth.getUser()
    if (error?.code !== 'user_not_found') throw new Error(`delete-account failed (${res?.status ?? 'no answer'})`)
  }
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
  try {
    // Everything here belongs to this app: the unsaved recipe, the remembered look, the sign-in.
    localStorage.clear()
    sessionStorage.clear()
  } catch { /* storage is blocked: nothing was kept */ }
}

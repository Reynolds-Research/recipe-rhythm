/**
 * passwordReset.js — where someone is in "Forgot password" (PRD-010 2.7).
 *
 * Mental model: a bookmark. Resetting means leaving the app to read an email,
 * and iPhones often restart a web app while you're away. So the phone keeps a
 * note of the step they're on, and the app opens back at it:
 *
 *   { email }  waiting for the code sent to this address (for an hour, about
 *              as long as a code works)
 *   { userId } the code worked; this account still needs a new password
 *
 * The code itself and the password are never kept.
 */
const STORAGE_KEY = 'rr-password-reset'
const CODE_LASTS = 60 * 60 * 1000

export function rememberReset(step) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...step, at: Date.now() }))
  } catch {
    // Storage is full or blocked: it still works, as long as the app stays open.
  }
}

export function forgetReset() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing was kept.
  }
}

/** The step to open at, or {} when no reset is under way. */
export function pendingReset() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {}
    if (saved.email && Date.now() - saved.at > CODE_LASTS) return {}
    return saved
  } catch {
    return {}
  }
}

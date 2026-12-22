/**
 * aiPause.js — has this month's AI help run out? (ADR-006)
 *
 * The server refuses an AI call with 429 `ai_cap_reached` once the month's
 * allowance is used. apiFetch notes that here, so the screens can say "it's
 * back January 1" instead of "try again". Saving, planning and browsing never
 * touch the AI, so they carry on.
 */
let pause = null // { scope: 'household' | 'everyone', resetsOn: 'YYYY-MM-DD' }

/** apiFetch calls this with every answer: a refusal sets the pause, a success clears it. */
export async function noteAiAnswer(res) {
  if (res?.ok) pause = null
  if (res?.status !== 429 || typeof res.clone !== 'function') return
  const body = await res.clone().json().catch(() => null)
  if (body?.error === 'ai_cap_reached') pause = { scope: body.scope, resetsOn: body.resets_on }
}

/** What to tell her while the AI is paused, or null when it isn't. */
export function aiPauseMessage(now = new Date()) {
  if (!pause) return null
  const back = new Date(`${pause.resetsOn}T00:00:00Z`)
  if (Number.isNaN(back.getTime()) || now >= back) return null
  const day = back.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })
  return pause.scope === 'everyone'
    ? `The app’s AI help is used up for this month. It’s back ${day}.`
    : `Your AI help is used up for this month. It’s back ${day}.`
}

export function clearAiPause() {
  pause = null
}

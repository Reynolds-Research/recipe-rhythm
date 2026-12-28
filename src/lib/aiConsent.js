/**
 * aiConsent.js — did this person say yes to the AI? (PRD-010 2.3)
 *
 * Mental model: a permission slip. The first time something is about to be
 * sent to the AI, the app holds it, asks, and files the answer on the account.
 * After that nobody is asked again; Settings changes the answer.
 *
 * Why (Apple guideline 5.1.2(i)): an app must say what it shares with a
 * third-party AI and get a clear yes before sharing it.
 *
 * The answer is kept in the account's own `user_metadata`, so it follows them
 * to a new phone and goes when the account is deleted. AiConsentSheet.jsx is
 * the question; if it isn't on screen to ask, the answer is no.
 */
import { supabase } from './supabase.js'
import { clearAiPause } from './aiPause.js'

const answers = new Map() // userId → { allowed, at }, given on this device since the app opened
let ask = null            // the sheet's way in: () => Promise<boolean>
let asking = null         // one question at a time, however many are waiting

/** true, false, or null when they haven't been asked. The newest answer wins, so one given on another device counts here too. */
export function savedAiAnswer(user) {
  const { ai_allowed: onAccount, ai_answered_at: at = '' } = user?.user_metadata ?? {}
  const here = answers.get(user?.id)
  const saved = here && here.at >= at ? here.allowed : onAccount
  return typeof saved === 'boolean' ? saved : null
}

/** May this be sent? Asks when there's no answer yet. */
export async function aiAllowed(user) {
  const saved = savedAiAnswer(user)
  if (saved !== null) return saved
  if (!ask) return false
  asking ??= ask().finally(() => { asking = null })
  return asking
}

/** File the answer. It counts right away; rejects if it couldn't be saved to the account. */
export async function saveAiAnswer(userId, allowed) {
  const before = answers.get(userId)
  const at = new Date().toISOString()
  answers.set(userId, { allowed, at })
  const { error } = await supabase.auth.updateUser({
    data: { ai_allowed: allowed, ai_answered_at: at },
  })
  if (error) {
    // A no stands even if it couldn't be saved. A yes that isn't on record doesn't.
    if (allowed) before === undefined ? answers.delete(userId) : answers.set(userId, before)
    throw error
  }
  if (allowed) clearAiPause()
}

/** The sheet calls this when it's ready to ask. Returns how to stop. */
export function onAiQuestion(fn) {
  ask = fn
  return () => { if (ask === fn) ask = null }
}

/** Tests only. */
export function forgetAiAnswers() {
  answers.clear()
  ask = null
  asking = null
}

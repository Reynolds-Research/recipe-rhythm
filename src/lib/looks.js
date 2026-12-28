/**
 * looks.js — the app's two looks (decided by Matt 2026-12-28).
 *
 * Mental model: a coat-check tag. Each household carries a tag in the database
 * (`households.look`), and this file says what each tag means: which name and
 * logo to show, and whether Matt's letter to Sara is part of it. Everything
 * else is the same app, so a new feature never needs to ask which look is on.
 *
 * The app can't read the tag until someone has signed in. So once it has, it
 * writes the answer on the phone ("remembered"), and the sign-in page and the
 * next start use that. A phone that has never signed in shows Recipe Rhythm.
 */
import { getHouseholdId } from './household'

export const LOOKS = {
  'recipe-rhythm': {
    name: 'Recipe Rhythm',
    logo: 'simmer',
    letter: false,
    exampleName: 'Alex',
    favicon: '/favicon-recipe-rhythm.svg',
    touchIcon: '/icons/recipe-rhythm-apple-touch-icon.png',
    manifest: '/manifest.webmanifest',
  },
  // The heart keeps the addresses it has always had, so a shortcut already on
  // Sara's phone still finds it.
  'for-my-wife': {
    name: 'For My Wife',
    logo: 'heart',
    letter: true,
    exampleName: 'Matt',
    favicon: '/favicon.svg',
    touchIcon: '/icons/apple-touch-icon.png',
    manifest: '/manifest-for-my-wife.webmanifest',
  },
}

export const DEFAULT_LOOK = LOOKS['recipe-rhythm']

/** Signed in, but not known yet: an empty header beats flashing the wrong name. */
export const PENDING_LOOK = { ...DEFAULT_LOOK, name: '\u00A0', logo: null }

const STORAGE_KEY = 'rr_look_v1'

/**
 * The look this phone last showed.
 * @param {string} [userId] only if it was this account's
 * @returns {object | null}
 */
export function rememberedLook(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (userId && saved?.userId !== userId) return null
    return LOOKS[saved?.look] ?? null
  } catch {
    return null
  }
}

/** Ask the database which look this account's household has, and remember it. */
export async function loadLook(supabase, userId) {
  const householdId = await getHouseholdId(supabase, userId)
  const { data, error } = await supabase
    .from('households')
    .select('look')
    .eq('id', householdId)
    .maybeSingle()
  if (error) throw error
  const key = LOOKS[data?.look] ? data.look : 'recipe-rhythm'
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ userId, look: key }))
  } catch {
    // Storage is full or blocked: it asks again next time.
  }
  return LOOKS[key]
}

/**
 * Put the look on the parts of the page React doesn't draw: the tab's name and
 * icon, and what "Add to Home Screen" uses for a new shortcut.
 */
export function applyLookToPage(look) {
  if (look === PENDING_LOOK) return
  document.title = look.name
  const set = (selector, attribute, value) =>
    document.head.querySelector(selector)?.setAttribute(attribute, value)
  set('meta[name="apple-mobile-web-app-title"]', 'content', look.name)
  set('link[rel="icon"]', 'href', look.favicon)
  set('link[rel="apple-touch-icon"]', 'href', look.touchIcon)
  set('link[rel="manifest"]', 'href', look.manifest)
}

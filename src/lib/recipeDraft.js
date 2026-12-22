/**
 * recipeDraft.js — a recipe she's adding, before it's saved (PRD-009).
 *
 * Mental model: screenshots, a link and her own words are three doors into
 * the same room. Each `draftFrom…` reads its source with the AI and returns
 * one kind of object, a draft, in the shape useVault.addRecipe takes. The
 * screen that checks and saves it doesn't care which door she used.
 *
 * Each returns { ok: true, draft, message } (message: something to tell her,
 * or null) or { ok: false, message } when there is nothing to check yet.
 *
 * The unsaved draft is kept in localStorage for a day, so switching tabs, or
 * iOS closing the app while she's in Instagram, doesn't lose it.
 */

import { ingredientFields, prepareScreenshot, readIngredients, MAX_SCREENSHOTS } from './recipeIngredients'
import { toTitleCase } from './mealNameNormalize'
import { aiPauseMessage } from './aiPause'
import { cleanLink, linkMessage, screenshotMessage } from '../pages/Vault/recipeSourceHelpers'

export const EMPTY_DRAFT = Object.freeze({
  name: '',
  cuisineType: '',
  flavorProfile: '',
  notes: '',
  recipeUrl: '',
  proteins: [],
  cookingMethod: null,
  mainCarb: null,
  dietaryTags: [],
  dairyComponents: [],
  vegetables: [],
  fruits: [],
  prepTimeMinutes: null,
  ingredientsClassified: null,
  ingredients: null,
})

const isBlank = (v) => v == null || v === '' || (Array.isArray(v) && v.length === 0)

/** A readIngredients result on top of `base`: what she already set stays; a real list replaces a guess. */
function fill(base, result) {
  const c = result.components
  const found = {
    name: c.name ?? '',
    cuisineType: c.cuisine_type ?? '',
    flavorProfile: c.flavor_profile ?? '',
    proteins: c.proteins ?? [],
    cookingMethod: c.cooking_method ?? null,
    mainCarb: c.main_carb ?? null,
    dietaryTags: c.dietary_tags ?? [],
    dairyComponents: c.dairy_components ?? [],
    vegetables: c.vegetables ?? [],
    fruits: c.fruits ?? [],
    prepTimeMinutes: c.prep_time_minutes ?? null,
  }
  const draft = { ...base }
  for (const [key, value] of Object.entries(found)) if (isBlank(draft[key])) draft[key] = value
  draft.ingredients = ingredientFields(result)
  draft.ingredientsClassified = draft.ingredients.ingredients_classified
  return draft
}

/** Up to 3 screenshots (or photos of a page). `base`: a draft to add them to. */
export async function draftFromScreenshots(files, { base = EMPTY_DRAFT, read = readIngredients, prepare = prepareScreenshot } = {}) {
  const picked = Array.from(files ?? [])
  const failed = (reason) => ({ ok: false, message: screenshotMessage({ ok: false, reason }).message })
  if (picked.length > MAX_SCREENSHOTS) return failed('too-many')
  try {
    const images = await Promise.all(picked.map((f) => prepare(f)))
    const result = await read({ name: base.name.trim(), url: base.recipeUrl, images })
    if (result) return { ok: true, draft: fill(base, result), message: null }
    // Out of AI for the month: more tries won't help, so let her type it in.
    const paused = aiPauseMessage()
    return paused ? { ok: true, draft: base, message: `${paused} You can still name it and save it.` } : failed('unreadable')
  } catch (err) {
    console.error('[recipeDraft] screenshots failed:', err?.message || err)
    return failed('failed')
  }
}

/** A recipe's link. A page that can't be read keeps the link and invents nothing. */
export async function draftFromLink(rawUrl, { read = readIngredients } = {}) {
  const url = cleanLink(rawUrl)
  if (!url) return { ok: false, message: 'Paste the recipe’s link first.' }
  const base = { ...EMPTY_DRAFT, recipeUrl: url }
  let result = null
  let page = null
  try {
    result = await read({ url, readPage: true, onPage: (p) => { page = p } })
  } catch (err) {
    console.error('[recipeDraft] link failed:', err?.message || err)
  }
  if (result?.source === 'page') return { ok: true, draft: fill(base, result), message: null }
  const paused = aiPauseMessage()
  if (!result && !page && paused) return { ok: true, draft: base, message: `${paused} You can still name it and save the link.` }
  return { ok: true, draft: base, message: linkMessage({ ok: false, reason: (page ?? result?.page)?.reason }).message }
}

const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Her own words: a name, or the dish and what goes in it. They stay in the notes. */
export async function draftFromWords(rawText, { read = readIngredients } = {}) {
  const text = (rawText ?? '').trim()
  if (!text) return { ok: false, message: 'Say or type the dish first.' }
  let result = null
  try {
    result = await read({ description: text })
  } catch (err) {
    console.error('[recipeDraft] words failed:', err?.message || err)
  }
  if (result) {
    const draft = fill(EMPTY_DRAFT, result)
    // Her words are the only record of the recipe, unless they were just its name.
    return { ok: true, draft: { ...draft, notes: plain(text) === plain(draft.name) ? '' : text }, message: null }
  }
  const looksLikeName = text.length <= 60 && !/[,.\n]/.test(text)
  return {
    ok: true,
    draft: looksLikeName ? { ...EMPTY_DRAFT, name: toTitleCase(text) } : { ...EMPTY_DRAFT, notes: text },
    message: `${aiPauseMessage() ?? 'Couldn’t fill in the details right now.'} You can still save it.`,
  }
}

// --- The unsaved draft ------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000
const keyFor = (userId) => `rr-recipe-draft:${userId}`

export function saveDraft(userId, draft) {
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify({ savedAt: Date.now(), draft }))
  } catch { /* storage full or blocked: she just loses the safety net */ }
}

export function loadDraft(userId) {
  try {
    const kept = JSON.parse(localStorage.getItem(keyFor(userId)))
    if (!kept?.draft || Date.now() - kept.savedAt > DAY_MS) return null
    return { ...EMPTY_DRAFT, ...kept.draft }
  } catch {
    return null
  }
}

export function clearDraft(userId) {
  try {
    localStorage.removeItem(keyFor(userId))
  } catch { /* nothing to clear */ }
}

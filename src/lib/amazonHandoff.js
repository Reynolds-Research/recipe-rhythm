/**
 * amazonHandoff.js — hand the grocery list to Whole Foods on Amazon.
 *
 * Mental model: a translator and an envelope. Our list says "ground turkey ·
 * 1½ lb"; Amazon's ingredient page wants the number and the unit apart
 * ({ amount: 1.5, unit: 'pounds' }). This file does the translating; the form
 * in WholeFoodsBar.jsx is the envelope that carries the result to Amazon in
 * her own browser, where she is signed in. No AI, no server, no stored login.
 *
 *   toAmazonLine({ name, quantity }) → { name, quantityList: [{ unit, amount }] }
 *   amazonIngredients(items)         → the JSON string for the form's hidden field
 *
 * Amazon has no current public docs for this page. The format comes from a
 * 2020 write-up (limedaley.com/post/amazon-fresh-api) and was checked by hand
 * on 2026-12-22: 14 of 15 lines worded like ours were found at Whole Foods.
 * If the button ever stops working, look here first.
 */

import { addUpAmount, leadingNumber } from './groceryAmounts'

/** almBrandId picks the store: base64 of "UFG Whole Foods", from Whole Foods' own links. */
export const WHOLE_FOODS_LIST_URL =
  'https://www.amazon.com/afx/ingredients/landing?almBrandId=VUZHIFdob2xlIEZvb2Rz'

/** Our unit words → the word Amazon gets. Anything not here is counted ("2 avocados" → 2 count). */
const AMAZON_UNITS = {
  lb: 'pounds', lbs: 'pounds', pound: 'pounds', pounds: 'pounds',
  oz: 'ounces', ounce: 'ounces', ounces: 'ounces',
  bunches: 'bunch', boxes: 'box', loaves: 'loaf',
}
for (const unit of [
  'bag', 'bottle', 'box', 'bunch', 'can', 'carton', 'clove', 'container', 'cup', 'dozen', 'gallon',
  'head', 'jar', 'loaf', 'pack', 'package', 'piece', 'pint', 'quart', 'stick', 'tube',
]) {
  AMAZON_UNITS[unit] = unit
  AMAZON_UNITS[`${unit}s`] ??= unit
}

/** Kitchen measures she can't buy by number: "8 slices" of bread is one bread, not eight. */
const KITCHEN_MEASURES = /^(g|grams?|kg|ml|l|tsps?|teaspoons?|tbsps?|tablespoons?|slices?|sprigs?|pinch|dash)$/

const ONE = { unit: 'count', amount: 1 }

/** One amount, no "+": "1½ lb" → { amount: 1.5, unit: 'pounds' }. No readable amount → one of it. */
function readAmount(text) {
  const plain = text
    .replace(/\([^)]*\)/g, ' ')                      // "1 bag (5 oz)": she buys 1 bag
    .replace(/^\s*(about|approx\.?|~)\s*/i, '')
    .replace(/^\s*[\d.½¼¾⅓⅔⅛]+\s*(-|–|to)\s*(?=[\d½¼¾⅓⅔⅛])/i, '') // "2-3 lbs" → "3 lbs"
    .replace(/([\d½¼¾⅓⅔⅛])(?=[a-z])/i, '$1 ')        // "12oz" → "12 oz"
    .trim()
  const [number, rest] = leadingNumber(plain) ?? [0, '']
  if (!(number > 0)) return ONE
  const words = rest.toLowerCase().split(/[^a-z]+/)
  if (words.some((w) => KITCHEN_MEASURES.test(w))) return ONE
  const units = words.map((w) => AMAZON_UNITS[w]).filter(Boolean)
  const isWeight = (u) => u === 'pounds' || u === 'ounces'
  const pack = units.find((u) => !isWeight(u))
  if (pack && isWeight(units[0])) return { unit: pack, amount: 1 } // "28 oz can" → 1 can
  return { unit: units[0] ?? 'count', amount: number }
}

/** What to buy → { unit, amount }, adding up "1 can + 1 can" when the units match. */
function toAmazonAmount(quantity) {
  const parts = String(addUpAmount(quantity) ?? '').split('+').map(readAmount)
  const { unit } = parts[0]
  const amount = parts.filter((p) => p.unit === unit).reduce((sum, p) => sum + p.amount, 0)
  return { unit, amount: Math.round(amount * 100) / 100 }
}

/**
 * Amazon found nothing for "boneless skinless chicken thighs" but did for
 * "boneless chicken thighs" (2026-12-22), so the pair goes as "boneless".
 * Only what Amazon gets changes; her list keeps the full wording.
 */
function toAmazonName(name) {
  return String(name ?? '')
    .trim()
    .replace(/\b(boneless)[\s,]+skinless\b/i, '$1')
    .replace(/\bskinless[\s,]+(boneless)\b/i, '$1')
}

export function toAmazonLine({ name, quantity }) {
  return { name: toAmazonName(name), quantityList: [toAmazonAmount(quantity)] }
}

export function amazonIngredients(items) {
  return JSON.stringify({ ingredients: items.map(toAmazonLine) })
}

/**
 * The iPhone app's way out. It can only hand Safari an address, not a form, so
 * the list rides after the # to public/whole-foods.html, which posts it.
 */
export function wholeFoodsPageUrl(items, origin = window.location.origin) {
  return `${origin}/whole-foods.html#${encodeURIComponent(amazonIngredients(items))}`
}

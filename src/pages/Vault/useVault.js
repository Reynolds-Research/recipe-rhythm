import { useCallback, useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { getHouseholdId } from '../../lib/household'
import { analyzeRecipe } from '../../lib/analyzeRecipe'
import { formatLocalDate } from '../../lib/dateUtils'
import { lastCookedMap, loadPlannedHistory } from '../../lib/plannedMeals'
import {
  fetchVaultOptions,
  addVaultOption,
  migrateLocalStorageExtras,
} from '../../lib/vaultOptions'
import { mergeWithUserOverrides, applyOverride } from '../../lib/classificationOverrides'
import { estimateFields, fillRecipeIngredients, prepareScreenshot, MAX_SCREENSHOTS, REAL_SOURCES } from '../../lib/recipeIngredients'

// Cookbook rows for a user, each with its last-cooked date; null if the vault
// query failed. A plain query (no React state), so the mount effect can apply
// the result in a callback and refetches can share it.
async function queryRecipes(userId) {
  // Three independent queries, run in parallel:
  //   1. The vault rows (existing).
  //   2. The most-recent eaten_on per vault_id (PRD-001 P1.3).
  //   3. Dinners planned on past days (PRD-009).
  // The merge happens client-side after all resolve. All are scoped to
  // the household (PRD-008): the shared cookbook and the shared meal log.
  let householdId
  try {
    householdId = await getHouseholdId(supabase, userId)
  } catch (err) {
    console.error('[Vault] fetchRecipes failed: no household:', err?.message || err)
    return null
  }
  const [vaultRes, lastCookedRes, planned] = await Promise.all([
    supabase
      .from('vault')
      .select('id, name, cuisine_type, flavor_profile, notes, recipe_url, image_url, created_at, proteins, cooking_method, main_carb, dietary_tags, dairy_components, vegetables, fruits, auto_completed, family_rating, prep_time_minutes, ingredients_classified, ingredients_structured, servings, ingredients_source')
      .eq('household_id', householdId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false }),

    // PRD-001 P1.3: max(eaten_on) per vault_id. The (household_id, vault_id)
    // index covers this query. NULL vault_ids are skipped — they're meal
    // logs that never matched a cookbook recipe.
    supabase
      .from('meals')
      .select('vault_id, eaten_on')
      .eq('household_id', householdId)
      .not('vault_id', 'is', null)
      .order('eaten_on', { ascending: false }),

    // PRD-009: a dinner planned on a past day counts as cooked. Non-fatal,
    // like the log: without it the badges just use the log.
    loadPlannedHistory(supabase, userId, { before: formatLocalDate() }).catch((err) => {
      console.error('[Vault] past plans fetch failed:', err?.message || err)
      return []
    }),
  ])

  if (vaultRes.error) {
    console.error('[Vault] fetchRecipes failed:', vaultRes.error.message)
    return null
  }
  if (lastCookedRes.error) {
    // Non-fatal — the page still renders without last-cooked badges.
    console.error('[Vault] last-cooked fetch failed:', lastCookedRes.error.message)
  }

  const lastCookedByVaultId = lastCookedMap(lastCookedRes.data ?? [], planned)

  const merged = (vaultRes.data ?? []).map(r => ({
    ...r,
    last_cooked_on: lastCookedByVaultId.get(r.id) ?? null,
  }))
  return merged
}

/**
 * useVault — the data layer for the vault page. Owns Supabase fetches and
 * mutations: fetchRecipes, the vault_options migrate-then-fetch pair, plus
 * addRecipe / addSuggestion / updateRecipe / deleteRecipe / restoreRecipe / setRating /
 * addExtra. Returns plain async actions; the page component owns UI state
 * (saving flags, which recipe is expanded, etc.).
 *
 * Extracted from Vault.jsx in PRD-001 P0.9 (Phase 3 Step 2). The exact
 * Supabase call shapes (column lists, filter chains, update payloads) are
 * preserved so the existing test mocks continue to match without any test
 * modification.
 */
export function useVault(userId) {
  const [recipes, setRecipes] = useState([])
  const [loading, setLoading] = useState(true)
  const [vaultError, setVaultError] = useState(null)
  // PRD-001 P0.7: custom chip-picker tags grouped by canonical category.
  // Populated by fetchVaultOptions on mount (after migrateLocalStorageExtras
  // imports any pre-existing legacy localStorage values).
  const [extrasByCategory, setExtrasByCategory] = useState({})

  // The result of one recipes query: rows on success; on failure keep the
  // current rows (the page shows what it had). Either way loading ends.
  const applyRecipes = (merged) => {
    if (merged) setRecipes(merged)
    setLoading(false)
  }

  // Refetch after a change (save, delete, rating…): show loading, then apply.
  const fetchRecipes = async () => {
    setLoading(true)
    applyRecipes(await queryRecipes(userId))
  }

  // Quietly fetch again, e.g. when she comes back to a screen that stayed open.
  const refresh = useCallback(
    () => queryRecipes(userId).then((merged) => { if (merged) setRecipes(merged) }),
    [userId],
  )

  // First load. `loading` starts true, so nothing is set before the query;
  // the result is applied in the callback, and dropped if the hook unmounts
  // or the user changes first.
  useEffect(() => {
    let cancelled = false
    queryRecipes(userId).then((merged) => {
      if (!cancelled) applyRecipes(merged)
    })
    return () => { cancelled = true }
  }, [userId])

  // PRD-001 P0.7: migrate any legacy localStorage chip-picker values into
  // the vault_options table (one-time, idempotent — see vaultOptions.js),
  // then fetch the current per-user grouping. Migration runs before fetch
  // so freshly-imported values land in extrasByCategory on the first pass.
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    ;(async () => {
      await migrateLocalStorageExtras(supabase, userId)
      const grouped = await fetchVaultOptions(supabase, userId)
      if (!cancelled) setExtrasByCategory(grouped)
    })()
    return () => { cancelled = true }
  }, [userId])

  // Optimistic add: drop the new value into the grouped map immediately so
  // every ChipPicker bound to this category re-renders with the new chip;
  // fire-and-forget the upsert. On failure we log — the chip won't reappear
  // after the next refresh but the user already saw it added, so a soft
  // failure is the least surprising behavior.
  const addExtra = async (category, value) => {
    setExtrasByCategory(prev => ({
      ...prev,
      [category]: [...new Set([...(prev[category] || []), value])],
    }))
    const { error } = await addVaultOption(supabase, userId, category, value)
    if (error) {
      console.error('[Vault] failed to persist custom tag:', error)
    }
  }

  /**
   * Adds a new recipe. Returns `{ ok: true, id, name }` on success or
   * `{ ok: false, reason }` on duplicate (with the existing recipe's `id`) /
   * insert failure. The caller owns
   * UI state (saving flag, form reset, hide-form).
   */
  const addRecipe = async ({
    name,
    cuisineType,
    flavorProfile,
    notes,
    recipeUrl,
    proteins,
    cookingMethod,
    mainCarb,
    dietaryTags,
    dairyComponents,
    vegetables,
    fruits,
    prepTimeMinutes,
    imageFile,
    ingredientsClassified,
    // Recipe ingredients (src/lib/recipeIngredients.js ingredientFields):
    // read from screenshots or estimated in the form. null = none yet; then
    // they're estimated in the background right after the save.
    ingredients = null,
  }) => {
    const finalName = name.trim()
    if (!finalName) return { ok: false, reason: 'no-name' }

    // PRD-001 P0.5: only block adds against ACTIVE vault rows. A user who
    // soft-deleted "Tacos" should be able to re-add "Tacos" — the deleted
    // row stays in place for history, and the new add gets its own id.
    const { data: existing } = await supabase
      .from('vault')
      .select('id')
      .eq('household_id', await getHouseholdId(supabase, userId))
      .is('deleted_at', null)
      .ilike('name', finalName)
      .limit(1)

    if (existing && existing.length > 0) {
      setVaultError(`"${finalName}" is already in your vault!`)
      return { ok: false, reason: 'duplicate', id: existing[0].id, name: finalName }
    }

    let publicUrl = null
    if (imageFile) {
      try {
        const compressImage = (file) => {
          return new Promise((resolve) => {
            const reader = new FileReader()
            reader.onload = (event) => {
              const img = new Image()
              img.onload = () => {
                const canvas = document.createElement('canvas')
                let width = img.width
                let height = img.height
                const maxDim = 800

                if (width > maxDim || height > maxDim) {
                  if (width > height) {
                    height = Math.round((height * maxDim) / width)
                    width = maxDim
                  } else {
                    width = Math.round((width * maxDim) / height)
                    height = maxDim
                  }
                }

                canvas.width = width
                canvas.height = height
                const ctx = canvas.getContext('2d')
                ctx.drawImage(img, 0, 0, width, height)

                canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.7)
              }
              img.src = event.target.result
            }
            reader.readAsDataURL(file)
          })
        }

        const blob = await compressImage(imageFile)
        const fileName = `${userId}/${Date.now()}.jpg`

        const { error: uploadError } = await supabase.storage
          .from('recipe_images')
          .upload(fileName, blob, { contentType: 'image/jpeg' })

        if (!uploadError) {
          const { data } = supabase.storage.from('recipe_images').getPublicUrl(fileName)
          if (data && data.publicUrl) publicUrl = data.publicUrl
        } else {
          console.error('[Vault] Image upload failed:', uploadError)
        }
      } catch (err) {
        console.error('[Vault] Error preparing image for upload:', err)
      }
    }

    // The id is made here (not by the database) so the background fill below
    // can find the new row without reading it back.
    const id = crypto.randomUUID()
    const { error } = await supabase.from('vault').insert({
      id,
      user_id:                userId,
      name:                   finalName,
      image_url:              publicUrl,
      cuisine_type:           cuisineType            || null,
      flavor_profile:         flavorProfile          || null,
      notes:                  notes.trim()           || null,
      recipe_url:             recipeUrl.trim()       || null,
      is_wildcard:            false,
      auto_completed:         false,
      proteins:               proteins.length        ? proteins        : null,
      cooking_method:         cookingMethod          || null,
      main_carb:              mainCarb               || null,
      dietary_tags:           dietaryTags.length     ? dietaryTags     : null,
      dairy_components:       dairyComponents.length ? dairyComponents : null,
      vegetables:             vegetables.length      ? vegetables      : null,
      fruits:                 fruits.length          ? fruits          : null,
      prep_time_minutes:      prepTimeMinutes        ?? null,
      ingredients_classified: ingredientsClassified  ?? null,
      ...(ingredients ?? {}),
    })

    if (error) return { ok: false, reason: 'insert-failed', error }

    await fetchRecipes()
    const noList = !ingredients?.ingredients_structured
    const guessWithLink = ingredients?.ingredients_source === 'estimated' && Boolean(recipeUrl?.trim())
    if (noList || guessWithLink) {
      // Saved instantly; the ingredient list is filled in the background
      // (decided 2026-11-05: logging stays fast) — from the recipe page when
      // it has a link (2026-11-06), else estimated. With a link, only the page
      // counts: a site that refused never gets an invented list (PRD-009), and
      // a guess isn't swapped for another guess. If it fails, the recipe just
      // shows what it has and the grocery list names it.
      fillRecipeIngredients(supabase, userId, {
        id, name: finalName, recipe_url: recipeUrl?.trim() || '',
        proteins, cooking_method: cookingMethod, main_carb: mainCarb, dietary_tags: dietaryTags,
        dairy_components: dairyComponents, vegetables, fruits, prep_time_minutes: prepTimeMinutes,
        ingredients_classified: ingredientsClassified ?? null,
        ingredients_source: ingredients?.ingredients_source ?? null,
      }, { pageOnly: Boolean(recipeUrl?.trim()) })
        .then((fields) => (fields ? fetchRecipes() : null))
        .catch((err) => console.warn('[Vault] background ingredient fill failed:', err?.message || err))
    }
    return { ok: true, id, name: finalName }
  }

  const addSuggestion = async (suggestionName) => {
    const analysis = await analyzeRecipe(suggestionName)
    await supabase.from('vault').insert({
      user_id:                userId,
      name:                   suggestionName,
      is_wildcard:            false,
      auto_completed:         true,
      cuisine_type:           analysis?.cuisine_type           ?? null,
      flavor_profile:         analysis?.flavor_profile         ?? null,
      proteins:               analysis?.proteins               ?? [],
      cooking_method:         analysis?.cooking_method         ?? null,
      main_carb:              analysis?.main_carb              ?? null,
      dietary_tags:           analysis?.dietary_tags           ?? [],
      dairy_components:       analysis?.dairy_components       ?? [],
      vegetables:             analysis?.vegetables             ?? [],
      fruits:                 analysis?.fruits                 ?? [],
      prep_time_minutes:      analysis?.prep_time_minutes      ?? null,
      ingredients_classified: analysis?.ingredients_classified ?? null,
      ...estimateFields(analysis),
    })
    await fetchRecipes()
  }

  /**
   * PRD-001 P0.5 — Soft-delete a vault recipe. Sets `deleted_at = now()`
   * rather than issuing a DELETE so historical references from
   * meals.vault_id and planned_meals.vault_id still resolve.
   */
  const deleteRecipe = async (id) => {
    const { error } = await supabase.from('vault')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .eq('household_id', await getHouseholdId(supabase, userId))
    if (error) return { ok: false, error }
    setRecipes(prev => prev.filter(r => r.id !== id))
    return { ok: true }
  }

  /**
   * Undo a Remove: clear `deleted_at` (the delete above is soft, so the whole
   * record — tags, ingredients, rating — comes back as it was).
   */
  const restoreRecipe = async (id) => {
    const { error } = await supabase.from('vault')
      .update({ deleted_at: null })
      .eq('id', id)
      .eq('household_id', await getHouseholdId(supabase, userId))
    if (error) return { ok: false, error }
    await fetchRecipes()
    return { ok: true }
  }

  const updateRecipe = async (id, fields) => {
    const householdId = await getHouseholdId(supabase, userId)
    const current = recipes.find(r => r.id === id)
    const finalName = (fields.name ?? current?.name ?? '').trim()
    if (!finalName) {
      setVaultError('A recipe needs a name.')
      return { ok: false, reason: 'no-name' }
    }

    // Renaming: block a name another ACTIVE recipe already uses (same rule
    // as addRecipe). Only query when the name actually changed. We fetch up
    // to 2 matches and ignore this recipe's own row, so changing just the
    // capitalisation ("tacos" -> "Tacos") is allowed.
    if (finalName.toLowerCase() !== (current?.name ?? '').trim().toLowerCase()) {
      const { data: existing } = await supabase
        .from('vault')
        .select('id')
        .eq('household_id', householdId)
        .is('deleted_at', null)
        .ilike('name', finalName)
        .limit(2)
      if (existing?.some(r => r.id !== id)) {
        setVaultError(`"${finalName}" is already in your vault!`)
        return { ok: false, reason: 'duplicate' }
      }
    }

    await supabase.from('vault').update({
      ...fields,
      name:           finalName,
      cuisine_type:   fields.cuisine_type        || null,
      flavor_profile: fields.flavor_profile      || null,
      notes:          fields.notes.trim()        || null,
      recipe_url:     fields.recipe_url.trim()   || null,
      auto_completed: false,
    }).eq('id', id).eq('household_id', householdId)
    await fetchRecipes()
    return { ok: true }
  }

  /**
   * PRD-006 D1 — Re-extract ingredients_structured for an existing recipe,
   * pinning the user's confirmed chip values as ground truth in the AI prompt.
   * Used by:
   *   1. The vault edit flow, when a structural chip change happens (so the
   *      stored ingredient list matches the new chips).
   *   2. The Settings backfill button (one-shot refresh across the vault).
   *
   * `chips` is a partial dict shaped like the analyze-recipe userChips field
   * (protein/cooking_method/main_carb/dietary_tags/dairy_components/
   * vegetables/fruit/prep_time). Missing fields are fine — the prompt just
   * ignores them.
   *
   * Throws on failure (proxy unreachable, parse error, DB write error) so the
   * caller can surface an error toast. The chip-edit save itself has already
   * committed by the time this runs, so the user doesn't lose work on failure.
   */
  const reExtractIngredients = async (recipeId, chips) => {
    const recipe = recipes.find(r => r.id === recipeId)
    if (!recipe) throw new Error(`recipe ${recipeId} not found in local cache`)
    // Her screenshots and the recipe page are the real recipe: a tag change
    // never replaces them with an estimate. Returns null so the caller shows nothing.
    if (REAL_SOURCES.includes(recipe.ingredients_source)) return null

    const components = await analyzeRecipe({
      name: recipe.name,
      url: recipe.recipe_url || '',
      userChips: chips,
    })
    if (!components) throw new Error('analyze-recipe returned no components')

    // Write back the new ingredient list plus any chip categories the model
    // returned. The prompt instructs the model not to contradict user-set
    // chips, so this either no-ops (chips identical) or fills in refinements
    // for fields the user left empty (e.g. dietary_tags).
    const update = {
      ingredients_structured: components.ingredients_structured ?? null,
      ingredients_source: Array.isArray(components.ingredients_structured) && components.ingredients_structured.length
        ? 'estimated' : null,
    }
    if (components.servings_inferred && Number.isInteger(components.servings) && components.servings > 0) update.servings = components.servings
    if (components.proteins              !== undefined) update.proteins              = components.proteins              ?? null
    if (components.cooking_method        !== undefined) update.cooking_method        = components.cooking_method        ?? null
    if (components.main_carb             !== undefined) update.main_carb             = components.main_carb             ?? null
    if (components.dietary_tags          !== undefined) update.dietary_tags          = components.dietary_tags          ?? null
    if (components.dairy_components      !== undefined) update.dairy_components      = components.dairy_components      ?? null
    if (components.vegetables            !== undefined) update.vegetables            = components.vegetables            ?? null
    if (components.fruits                !== undefined) update.fruits                = components.fruits                ?? null
    if (components.prep_time_minutes     !== undefined) update.prep_time_minutes     = components.prep_time_minutes     ?? null
    // PRD-004 Phase D (P0.12): preserve user overrides across re-classification.
    // The fresh AI run is authoritative about WHICH ingredients exist; user
    // overrides override the essentiality call for matching names only.
    if (components.ingredients_classified !== undefined) {
      const merged = mergeWithUserOverrides(
        components.ingredients_classified ?? [],
        recipe.ingredients_classified,
      )
      update.ingredients_classified = merged.length > 0 ? merged : null
    }

    // Guarded in the database too: a page or screenshot list saved since we
    // read the recipe (e.g. the background page read after a save) wins, and
    // this estimate writes nothing.
    const { data, error } = await supabase
      .from('vault')
      .update(update)
      .eq('id', recipeId)
      .eq('household_id', await getHouseholdId(supabase, userId))
      .or('ingredients_source.is.null,ingredients_source.eq.estimated')
      .select()
      .maybeSingle()

    if (error) throw new Error(`re-extract DB write failed: ${error.message}`)
    if (!data) return null

    setRecipes(prev => prev.map(r => r.id === recipeId ? { ...r, ...update } : r))
    return data
  }

  /**
   * Save (or clear, with null) a recipe's link from its card, without Edit.
   * Optimistic, like the rating: on failure the Cookbook reloads.
   */
  const setRecipeLink = async (recipeId, url) => {
    setRecipes(prev => prev.map(r => r.id === recipeId ? { ...r, recipe_url: url } : r))
    const { error } = await supabase
      .from('vault')
      .update({ recipe_url: url })
      .eq('id', recipeId)
      .eq('household_id', await getHouseholdId(supabase, userId))
    if (error) {
      console.error('[Vault] setRecipeLink failed:', error.message)
      await fetchRecipes()
      return { ok: false }
    }
    return { ok: true }
  }

  /**
   * Read a saved recipe's real ingredient list from its link (2026-11-06).
   * `newLink`: the link was just added or changed, so a list from the old
   * page may be replaced. Writes only what the page gives.
   * Returns { ok: true, count, list } or { ok: false, reason } — reason is the
   * page's ('blocked', 'no_recipe', 'unreachable', 'unsafe') or 'screenshot'
   * (her screenshots win), 'no-link', 'failed'.
   */
  const readRecipeLink = async (recipeId, { newLink = false, url } = {}) => {
    const cached = recipes.find(r => r.id === recipeId)
    if (!cached) return { ok: false, reason: 'not-found' }
    const recipe = url !== undefined ? { ...cached, recipe_url: url } : cached
    if (!recipe.recipe_url) return { ok: false, reason: 'no-link' }
    if (recipe.ingredients_source === 'screenshot') return { ok: false, reason: 'screenshot' }
    let page = null
    try {
      const fields = await fillRecipeIngredients(supabase, userId, recipe, {
        pageOnly: true, newLink, onPage: (p) => { page = p },
      })
      if (!fields) return { ok: false, reason: page && !page.read ? page.reason : 'failed' }
      setRecipes(prev => prev.map(r => r.id === recipeId ? { ...r, ...fields } : r))
      return { ok: true, count: fields.ingredients_structured.length, list: fields.ingredients_structured }
    } catch (err) {
      console.error('[Vault] readRecipeLink failed:', err?.message || err)
      return { ok: false, reason: 'failed' }
    }
  }

  /**
   * Read a saved recipe's real ingredient list from up to 3 screenshots
   * (e.g. NYT Cooking, which is paywalled). Replaces whatever list it had.
   * Returns { ok: true, count } or { ok: false, reason }.
   */
  const readRecipeScreenshots = async (recipeId, files) => {
    const recipe = recipes.find(r => r.id === recipeId)
    if (!recipe) return { ok: false, reason: 'not-found' }
    const picked = Array.from(files ?? [])
    if (picked.length === 0) return { ok: false, reason: 'none' }
    if (picked.length > MAX_SCREENSHOTS) return { ok: false, reason: 'too-many' }
    try {
      const images = await Promise.all(picked.map((f) => prepareScreenshot(f)))
      const fields = await fillRecipeIngredients(supabase, userId, recipe, { images })
      if (!fields) return { ok: false, reason: 'unreadable' }
      setRecipes(prev => prev.map(r => r.id === recipeId ? { ...r, ...fields } : r))
      return { ok: true, count: fields.ingredients_structured.length, list: fields.ingredients_structured }
    } catch (err) {
      console.error('[Vault] readRecipeScreenshots failed:', err?.message || err)
      return { ok: false, reason: 'failed' }
    }
  }

  /**
   * PRD-004 Phase D (P0.11) — Toggle a single ingredient's essentiality.
   *
   * Reads the current `ingredients_classified` array from local cache, flips
   * the named ingredient via applyOverride (which stamps source='user'), then
   * writes the whole array back to Supabase.
   *
   * Optimistic: local state updates immediately so the badge color flips
   * before the network round-trip. On error, refetch authoritative state to
   * roll back.
   */
  const setIngredientEssentiality = async (recipeId, ingredientName, newEssentiality) => {
    const recipe = recipes.find(r => r.id === recipeId)
    if (!recipe) return
    const current = Array.isArray(recipe.ingredients_classified)
      ? recipe.ingredients_classified
      : null
    if (!current) return

    const next = applyOverride(current, ingredientName, newEssentiality)
    if (next === current) return

    setRecipes(prev =>
      prev.map(r => r.id === recipeId ? { ...r, ingredients_classified: next } : r)
    )

    const { error } = await supabase
      .from('vault')
      .update({ ingredients_classified: next })
      .eq('id', recipeId)
      .eq('household_id', await getHouseholdId(supabase, userId))

    if (error) {
      console.error('[Vault] setIngredientEssentiality failed:', error.message)
      await fetchRecipes()
      return { ok: false }
    }
    return { ok: true }
  }

  /**
   * PRD-001 P1.1 — Family rating updates are immediate. Optimistically
   * updates local state first so the star fill is instant, then writes to
   * Supabase. On error we refetch authoritative state to roll back.
   */
  const setRating = async (recipeId, newRating) => {
    setRecipes(prev =>
      prev.map(r => r.id === recipeId ? { ...r, family_rating: newRating } : r)
    )

    const { error } = await supabase
      .from('vault')
      .update({ family_rating: newRating })
      .eq('id', recipeId)
      .eq('household_id', await getHouseholdId(supabase, userId))

    if (error) {
      console.error('[Vault] handleRatingChange failed:', error.message)
      await fetchRecipes()
    }
  }

  return {
    recipes,
    loading,
    vaultError,
    setVaultError,
    extrasByCategory,
    addExtra,
    addRecipe,
    refresh,
    addSuggestion,
    deleteRecipe,
    restoreRecipe,
    updateRecipe,
    setRating,
    setIngredientEssentiality,
    reExtractIngredients,
    readRecipeScreenshots,
    readRecipeLink,
    setRecipeLink,
  }
}

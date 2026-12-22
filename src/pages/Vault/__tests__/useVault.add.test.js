import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

// PRD-009: after a save, Forage plans the recipe by its id; for a name that's
// already in the Cookbook it plans the existing one.
const db = vi.hoisted(() => ({ existing: [], insert: vi.fn(), is: vi.fn() }))
vi.mock('../../../lib/supabase', () => ({
  supabase: {
    from: () => {
      let duplicateCheck = false
      const c = {
        insert: db.insert,
        ilike: () => { duplicateCheck = true; return c },
        is: (...args) => { db.is(...args); return c },
        then: (res, rej) => Promise.resolve({ data: duplicateCheck ? db.existing : [], error: null }).then(res, rej),
      }
      for (const k of ['select', 'eq', 'not', 'lt', 'order', 'limit', 'update', 'or']) c[k] = () => c
      return c
    },
  },
}))
vi.mock('../../../lib/recipeIngredients', async (importOriginal) => ({
  ...(await importOriginal()), fillRecipeIngredients: vi.fn(async () => null),
}))
vi.mock('../../../lib/vaultOptions', () => ({
  fetchVaultOptions: vi.fn().mockResolvedValue({}),
  addVaultOption: vi.fn(),
  migrateLocalStorageExtras: vi.fn().mockResolvedValue({ migrated: 0 }),
}))

import { useVault } from '../useVault'
import { fillRecipeIngredients } from '../../../lib/recipeIngredients'
import { EMPTY_DRAFT } from '../../../lib/recipeDraft'

const add = async (draft) => {
  const { result } = renderHook(() => useVault('u1'))
  await act(async () => {})
  db.is.mockClear()
  let out
  await act(async () => { out = await result.current.addRecipe({ ...EMPTY_DRAFT, ...draft }) })
  return out
}

beforeEach(() => {
  db.existing = []
  fillRecipeIngredients.mockClear()
  db.insert.mockReset().mockResolvedValue({ error: null })
})

describe('addRecipe result', () => {
  it('saved: the new recipe’s id and name', async () => {
    const out = await add({ name: ' Tacos ' })
    expect(out).toEqual({ ok: true, id: db.insert.mock.calls[0][0].id, name: 'Tacos' })
  })

  it('the link, her words and where the list came from are saved with it', async () => {
    await add({
      name: 'Tacos', recipeUrl: 'https://a.com/tacos', notes: 'from Jo',
      ingredients: { ingredients_structured: [{ name: 'tortillas' }], servings: 4, ingredients_source: 'page' },
    })
    expect(db.insert.mock.calls[0][0]).toMatchObject({
      recipe_url: 'https://a.com/tacos', notes: 'from Jo', ingredients_source: 'page', servings: 4,
      ingredients_structured: [{ name: 'tortillas' }],
    })
  })

  it('a link that couldn’t be read never gets an invented list; the page is tried once more', async () => {
    await add({ name: 'Tacos', recipeUrl: 'https://www.instagram.com/p/1' })
    expect(fillRecipeIngredients.mock.calls[0][3]).toEqual({ pageOnly: true })
  })

  it('no link and no list: an estimate is filled in after the save', async () => {
    await add({ name: 'Tacos' })
    expect(fillRecipeIngredients.mock.calls[0][3]).toEqual({ pageOnly: false })
  })

  it('already there: the existing recipe’s id, and nothing saved; removed recipes don’t count', async () => {
    db.existing = [{ id: 'r1' }]
    expect(await add({ name: 'Tacos' })).toEqual({ ok: false, reason: 'duplicate', id: 'r1', name: 'Tacos' })
    expect(db.insert).not.toHaveBeenCalled()
    expect(db.is).toHaveBeenCalledWith('deleted_at', null)
  })
})

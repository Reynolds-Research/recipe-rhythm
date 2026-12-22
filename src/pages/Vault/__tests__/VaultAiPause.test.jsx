import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Vault from '../index'
import { useVault } from '../useVault'
import { clearAiPause, noteAiAnswer } from '../../../lib/aiPause'

// ADR-006: changing a recipe's tags re-reads its ingredients with AI. When the
// month's AI help is used up, her tags are saved and she's told when it's back.
vi.mock('../useVault', () => ({ useVault: vi.fn() }))
vi.mock('../../../hooks/useHaptics', () => ({ useHaptics: () => ({ trigger: vi.fn() }) }))
// The card isn't under test: a stand-in that edits one tag and saves.
vi.mock('../RecipeCard', () => ({
  default: ({ recipe, onStartEdit, setEditFields, onSaveEdit }) => (
    <>
      <button type="button" onClick={() => onStartEdit(recipe)}>Edit</button>
      <button type="button" onClick={() => setEditFields((f) => ({ ...f, proteins: ['Beef'] }))}>Pick beef</button>
      <button type="button" onClick={() => onSaveEdit(recipe.id)}>Save</button>
    </>
  ),
}))

afterEach(() => {
  clearAiPause()
  vi.restoreAllMocks()
})

describe('Cookbook: tags changed while the AI is paused', () => {
  it("saves the tags and says when the AI is back, not to try again", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const updateRecipe = vi.fn().mockResolvedValue({ ok: true })
    const reExtractIngredients = vi.fn(async () => {
      await noteAiAnswer(new Response(JSON.stringify({ error: 'ai_cap_reached', scope: 'household', resets_on: '2999-01-01' }), { status: 429 }))
      throw new Error('analyze-recipe 429')
    })
    useVault.mockReturnValue({
      recipes: [{ id: 'r1', name: 'Tacos', proteins: ['Chicken'] }], loading: false, vaultError: null, setVaultError: vi.fn(),
      extrasByCategory: {}, addExtra: vi.fn(), addRecipe: vi.fn(), addSuggestion: vi.fn(),
      deleteRecipe: vi.fn(), restoreRecipe: vi.fn(), updateRecipe, setRating: vi.fn(),
      setIngredientEssentiality: vi.fn(), reExtractIngredients,
      readRecipeScreenshots: vi.fn(), readRecipeLink: vi.fn(), setRecipeLink: vi.fn(),
    })
    render(<Vault userId="user-1" />)
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    await userEvent.click(screen.getByRole('button', { name: 'Pick beef' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Your AI help is used up for this month. It’s back January 1.')).toBeInTheDocument()
    expect(updateRecipe).toHaveBeenCalledWith('r1', expect.objectContaining({ proteins: ['Beef'] }))
    expect(screen.queryByText(/try again/i)).not.toBeInTheDocument()
  })
})

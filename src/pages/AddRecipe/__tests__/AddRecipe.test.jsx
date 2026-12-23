import { useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within, act, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// PRD-009 phase 2: Find → Check → Saved. The AI read, the Cookbook save and
// the plan writes are faked at their edges; the draft logic is real.
const vault = vi.hoisted(() => ({ recipes: [], addRecipe: vi.fn(), addExtra: vi.fn(), refresh: vi.fn(), extrasByCategory: {} }))
vi.mock('../../Vault/useVault', () => ({ useVault: () => vault }))
vi.mock('../../../lib/supabase', () => ({ supabase: { fake: true } }))
vi.mock('../../../lib/recipeIngredients', async (importOriginal) => ({
  ...(await importOriginal()),
  readIngredients: vi.fn(),
  prepareScreenshot: vi.fn(async (f) => ({ data: f.name, mediaType: 'image/jpeg' })),
}))
vi.mock('../../../lib/mealNameNormalize', async (importOriginal) => ({
  ...(await importOriginal()),
  normalizeMealName: vi.fn(async (n) => ({ corrected: n, hasChanges: false })),
}))
vi.mock('../../../lib/plannedMeals', () => ({ addMeal: vi.fn(), loadWeek: vi.fn(), loadMaybeList: vi.fn() }))

import AddRecipe from '../index'
import { readIngredients } from '../../../lib/recipeIngredients'
import { normalizeMealName } from '../../../lib/mealNameNormalize'
import { addMeal, loadMaybeList, loadWeek } from '../../../lib/plannedMeals'
import { weekBounds } from '../../../lib/weekRange'

const LIST = ['gnocchi', 'tomatoes', 'spinach', 'mozzarella', 'garlic', 'salt'].map((name) => ({ name, quantity: '1', unit: 'cup', notes: null }))
const result = (over = {}) => ({
  components: { name: 'Skillet Gnocchi', cuisine_type: 'Italian', prep_time_minutes: 30, dietary_tags: ['Vegetarian'] },
  structured: LIST, classified: null, servings: 4, source: 'screenshot', page: null, ...over,
})
const file = (name) => new File(['x'], name, { type: 'image/png' })
const TODAY = '2026-12-22' // a Tuesday

let user
const onOpenRecipe = vi.fn()
const show = () => render(<AddRecipe userId="u1" onOpenRecipe={onOpenRecipe} />)
const button = (name) => screen.getByRole('button', { name })
const shots = (n = 1) => user.upload(screen.getByLabelText('Screenshots'), Array.from({ length: n }, (_, i) => file(`${i}.png`)))
async function toCheck() {
  await shots()
  await screen.findByText('Does this look right?')
}
async function toSaved() {
  await toCheck()
  await user.click(button('Save to Cookbook'))
  await screen.findByText('Skillet Gnocchi is in your Cookbook')
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T18:00:00`))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  window.scrollTo = vi.fn()
  localStorage.clear()
  user = userEvent.setup()
  vault.recipes = []
  vault.addRecipe.mockImplementation(async (d) => ({ ok: true, id: 'new-1', name: d.name }))
  readIngredients.mockResolvedValue(result())
  normalizeMealName.mockImplementation(async (n) => ({ corrected: n, hasChanges: false }))
  addMeal.mockResolvedValue({})
  loadMaybeList.mockResolvedValue([])
  loadWeek.mockImplementation(async (_s, _u, date) => {
    const { start, end } = weekBounds(date)
    return {
      weekStart: start, weekEnd: end, weekDays: null, usualDays: [0, 1, 2, 3, 4],
      meals: start === '2026-12-20' ? [{ id: 'm1', planned_on: '2026-12-23', position: 0 }] : [],
    }
  })
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('Find', () => {
  it('offers four ways in, and the 5 newest recipes with how sure their amounts are', async () => {
    vault.recipes = ['A', 'B', 'C', 'D', 'E', 'F'].map((name, i) => ({ id: name, name, ingredients_source: ['page', 'estimated'][i] ?? null }))
    show()
    expect(screen.getByLabelText('Screenshots')).toHaveAttribute('multiple')
    expect(screen.getByLabelText('Screenshots')).not.toHaveAttribute('capture')
    expect(screen.getByLabelText('Photograph a page')).toHaveAttribute('capture', 'environment')
    expect(button(/From my head/)).toBeInTheDocument()
    expect(button(/Paste a link/)).toBeInTheDocument()
    expect(button(/^A\s*Real amounts/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'F' })).toBeNull()

    await user.click(button(/^B/))
    expect(onOpenRecipe).toHaveBeenCalledWith('B')
    expect(button(/^B/)).toHaveTextContent('Amounts are a guess')
  })

  it('screenshots with no list, or more than 3: says so and stays', async () => {
    readIngredients.mockResolvedValue(null)
    show()
    await shots()
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t find an ingredient list in those screenshots. Try clearer ones.')
    expect(screen.getByText('Found something good?')).toBeInTheDocument()

    readIngredients.mockClear()
    await shots(4)
    expect(await screen.findByRole('alert')).toHaveTextContent('Pick up to 3 screenshots.')
    expect(readIngredients).not.toHaveBeenCalled()
  })

  it('Back while reading: the late answer is ignored', async () => {
    let finish
    readIngredients.mockImplementation(() => new Promise((r) => { finish = r }))
    show()
    await shots()
    expect(await screen.findByText('Reading…')).toBeInTheDocument()
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    await user.click(button('Back'))
    await act(async () => finish(result()))
    expect(screen.getByText('Found something good?')).toBeInTheDocument()
    expect(localStorage.getItem('rr-recipe-draft:u1')).toBeNull()
  })
})

describe('From my head', () => {
  it('typed words reach Check as a guess, even with no mic', async () => {
    readIngredients.mockResolvedValue(result({ source: 'estimated' }))
    show()
    await user.click(button(/From my head/))
    expect(screen.getByText(/The mic isn’t available here/)).toBeInTheDocument()
    expect(button('Next')).toBeDisabled()
    await user.type(screen.getByLabelText('Say it or type it'), 'gnocchi and spinach')
    await user.click(button('Next'))
    expect(await screen.findByText('Amounts are a guess')).toBeInTheDocument()
    await user.click(button('Save to Cookbook'))
    expect(vault.addRecipe.mock.calls[0][0]).toMatchObject({
      name: 'Skillet Gnocchi', notes: 'gnocchi and spinach', ingredients: { ingredients_source: 'estimated' },
    })
  })

  it('each thing said is added to the last; a refused mic still lets her type', async () => {
    let mic
    window.webkitSpeechRecognition = class { constructor() { mic = this } start() {} stop() {} }
    try {
      show()
      await user.click(button(/From my head/))
      for (const said of ['chicken and rice', 'a pound of thighs']) {
        await user.click(button('Start voice input'))
        expect(button('Next')).toBeDisabled() // still listening
        act(() => mic.onresult({ results: [[{ transcript: said }]] }))
      }
      const box = screen.getByLabelText('Say it or type it')
      expect(box).toHaveValue('chicken and rice a pound of thighs')
      await user.click(button('Start voice input'))
      act(() => mic.onerror({ error: 'not-allowed' }))
      expect(screen.getByText(/The mic isn’t available here/)).toBeInTheDocument()
      await user.type(box, ', broccoli')
      expect(button('Next')).toBeEnabled()
    } finally {
      delete window.webkitSpeechRecognition
    }
  })

  it('Back from Check keeps her words', async () => {
    show()
    await user.click(button(/From my head/))
    await user.type(screen.getByLabelText('Say it or type it'), 'gnocchi, spinach')
    await user.click(button('Next'))
    await screen.findByText('Does this look right?')
    await user.click(button('Back'))
    expect(screen.getByLabelText('Say it or type it')).toHaveValue('gnocchi, spinach')
  })
})

describe('Paste a link', () => {
  it('a site that refuses: keeps the link, shows no ingredients, and takes screenshots', async () => {
    readIngredients.mockResolvedValue(result({ source: 'estimated', page: { read: false, reason: 'blocked' } }))
    show()
    await user.click(button(/Paste a link/))
    await user.type(screen.getByLabelText('Recipe link'), 'instagram.com/p/1{Enter}')
    expect(await screen.findByText(/This site doesn’t let apps read its recipes/)).toBeInTheDocument()
    expect(screen.getByText('No ingredients yet')).toBeInTheDocument()
    expect(button('Save to Cookbook')).toBeDisabled() // no name yet

    readIngredients.mockResolvedValue(result())
    await user.upload(screen.getByLabelText('Add screenshots'), [file('a.png')])
    expect(await screen.findByText('6 ingredients')).toBeInTheDocument()
    await user.click(button('Save to Cookbook'))
    expect(vault.addRecipe.mock.calls[0][0]).toMatchObject({
      name: 'Skillet Gnocchi', recipeUrl: 'https://instagram.com/p/1', ingredients: { ingredients_source: 'screenshot' },
    })
  })

  it('unreadable screenshots added at Check leave the recipe as it was', async () => {
    readIngredients.mockResolvedValue(result({ source: 'estimated' }))
    show()
    await toCheck()
    readIngredients.mockResolvedValue(null)
    await user.upload(screen.getByLabelText('Add screenshots'), [file('a.png')])
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t find an ingredient list')
    expect(screen.getByLabelText('Name')).toHaveValue('Skillet Gnocchi')
    expect(screen.getByText('6 ingredients')).toBeInTheDocument()
  })
})

describe('Check', () => {
  it('shows what was read, and saves once however often she taps', async () => {
    let finish
    vault.addRecipe.mockImplementation(() => new Promise((r) => { finish = r }))
    show()
    await toCheck()
    expect(screen.getByLabelText('Name')).toHaveValue('Skillet Gnocchi')
    expect(screen.getByText('6 ingredients')).toBeInTheDocument()
    expect(screen.getByText('Serves 4')).toBeInTheDocument()
    for (const tag of ['Italian', 'Vegetarian']) expect(screen.getByText(tag)).toBeInTheDocument()
    expect(screen.queryByText('salt — 1 cup')).toBeNull()
    await user.click(button('Show all 6'))
    expect(screen.getByText('salt — 1 cup')).toBeInTheDocument()

    const save = button('Save to Cookbook')
    act(() => { save.click(); save.click() })
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    await act(async () => finish({ ok: true, id: 'new-1', name: 'Skillet Gnocchi' }))
    expect(vault.addRecipe).toHaveBeenCalledTimes(1)
    expect(normalizeMealName).not.toHaveBeenCalled() // a name that was read, not typed
    expect(screen.getByText('Skillet Gnocchi is in your Cookbook')).toBeInTheDocument()
  })

  it('an edited name gets a spelling check; she can take it or keep hers', async () => {
    normalizeMealName.mockResolvedValue({ corrected: 'Gnocchi', hasChanges: true })
    show()
    await toCheck()
    const name = screen.getByLabelText('Name')
    await user.clear(name)
    expect(button('Save to Cookbook')).toBeDisabled()
    await user.type(name, 'gnochi')
    await user.click(button('Save to Cookbook'))
    expect(await screen.findByText('Did you mean…?')).toBeInTheDocument()
    expect(vault.addRecipe).not.toHaveBeenCalled()
    await user.click(button('Keep my version'))
    expect(vault.addRecipe.mock.calls[0][0].name).toBe('Gnochi')
  })

  it('…and taking the suggestion saves that name', async () => {
    normalizeMealName.mockResolvedValue({ corrected: 'Gnocchi', hasChanges: true })
    show()
    await toCheck()
    await user.type(screen.getByLabelText('Name'), 'x')
    await user.click(button('Save to Cookbook'))
    await user.click(await screen.findByRole('button', { name: 'Use suggestion' }))
    expect(vault.addRecipe).toHaveBeenCalledTimes(1)
    expect(vault.addRecipe.mock.calls[0][0].name).toBe('Gnocchi')
  })

  it('a photo of the dish is saved with it; tapping the prep time again clears it', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:dish')
    URL.revokeObjectURL = vi.fn()
    show()
    await toCheck()
    await user.click(button('Edit details'))
    await user.click(button('15–30 min'))
    const dish = file('dish.png')
    await user.upload(screen.getByLabelText('Upload recipe image'), dish)
    expect(screen.getByAltText('The dish')).toHaveAttribute('src', 'blob:dish')
    await user.click(button('Save to Cookbook'))
    expect(vault.addRecipe.mock.calls[0][0]).toMatchObject({ imageFile: dish, prepTimeMinutes: null })
  })

  it('details: a tag, prep time and a custom tag; prep time has no custom', async () => {
    show()
    await toCheck()
    await user.click(button('Edit details'))
    await user.click(button('30–60 min'))
    const custom = screen.getAllByRole('button', { name: /^\+ custom$/ })
    expect(custom).toHaveLength(7)
    await user.click(custom[4])
    await user.type(await screen.findByPlaceholderText(/Type & press Enter/i), 'Brie{Enter}')
    expect(vault.addExtra).toHaveBeenCalledWith('dairy_components', 'Brie')
    await user.selectOptions(screen.getByLabelText('Cuisine'), 'French')
    await user.type(screen.getByLabelText('Notes'), 'from Jo')
    await user.click(button('Save to Cookbook'))
    expect(vault.addRecipe.mock.calls[0][0]).toMatchObject({
      cuisineType: 'French', prepTimeMinutes: 60, dairyComponents: ['Brie'], notes: 'from Jo',
    })
  })

  it('already in the Cookbook: saves nothing new, and offers to plan that one', async () => {
    vault.addRecipe.mockResolvedValue({ ok: false, reason: 'duplicate', id: 'old-1', name: 'Skillet Gnocchi' })
    show()
    await toCheck()
    await user.click(button('Save to Cookbook'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Skillet Gnocchi is already in your Cookbook')
    await user.click(button('Plan this one'))
    await user.click(button(/Put it on the Maybe list/))
    expect(addMeal.mock.calls[0][2]).toMatchObject({ vaultId: 'old-1', plannedOn: null })
  })

  it('a failed save says so and keeps the recipe', async () => {
    for (const fail of [async () => ({ ok: false, reason: 'insert-failed' }), async () => { throw new Error('offline') }]) {
      vault.addRecipe.mockImplementation(fail)
      const { unmount } = show()
      if (!screen.queryByText('Does this look right?')) await toCheck()
      await user.click(button('Save to Cookbook'))
      expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save it')
      expect(screen.getByLabelText('Name')).toHaveValue('Skillet Gnocchi')
      expect(button('Save to Cookbook')).toBeEnabled()
      unmount()
    }
  })

  it('the app closed and opened again: still there, edits included; after a save, back to Find', async () => {
    let view = show()
    await toCheck()
    await user.type(screen.getByLabelText('Name'), ' Two')
    view.unmount()
    view = show()
    expect(screen.getByLabelText('Name')).toHaveValue('Skillet Gnocchi Two')
    await user.click(button('Save to Cookbook'))
    await screen.findByText('Skillet Gnocchi Two is in your Cookbook')
    view.unmount()
    show()
    expect(screen.getByText('Found something good?')).toBeInTheDocument()
  })

})

// App keeps the screen running, hidden, while she's on another tab.
describe('Switching tabs', () => {
  const at = (active) => <AddRecipe userId="u1" active={active} onOpenRecipe={onOpenRecipe} />

  it('a reading carries on; she comes back to it, or to the recipe', async () => {
    let finish
    readIngredients.mockImplementation(() => new Promise((r) => { finish = r }))
    const view = render(at(true))
    await shots()
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    view.rerender(at(false))
    view.rerender(at(true))
    expect(screen.getByText('Reading…')).toBeInTheDocument()
    view.rerender(at(false))
    window.scrollTo.mockClear()
    await act(async () => finish(result()))
    expect(window.scrollTo).not.toHaveBeenCalled() // she's reading another tab
    view.rerender(at(true))
    expect(screen.getByLabelText('Name')).toHaveValue('Skillet Gnocchi')
  })

  it('a slow save carries on, and can’t be started twice or edited meanwhile', async () => {
    let finish
    vault.addRecipe.mockImplementation(() => new Promise((r) => { finish = r }))
    const view = render(at(true))
    await toCheck()
    await user.click(button('Save to Cookbook'))
    view.rerender(at(false))
    view.rerender(at(true))
    expect(button('Saving…')).toBeDisabled()
    expect(button('Back')).toBeDisabled()
    expect(screen.getByLabelText('Name')).toBeDisabled()
    await act(async () => finish({ ok: true, id: 'new-1', name: 'Skillet Gnocchi' }))
    expect(vault.addRecipe).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Skillet Gnocchi is in your Cookbook')).toBeInTheDocument()
  })

  it('a save that finishes while she’s away says so when she returns', async () => {
    let finish
    vault.addRecipe.mockImplementation(() => new Promise((r) => { finish = r }))
    const view = render(at(true))
    await toCheck()
    await user.click(button('Save to Cookbook'))
    view.rerender(at(false))
    await act(async () => finish({ ok: true, id: 'new-1', name: 'Skillet Gnocchi' }))
    view.rerender(at(true))
    expect(screen.getByText('Skillet Gnocchi is in your Cookbook')).toBeInTheDocument()
  })

  it('a spelling question waits for her instead of popping up on another tab', async () => {
    let finish
    normalizeMealName.mockImplementation(() => new Promise((r) => { finish = r }))
    const view = render(at(true))
    await toCheck()
    await user.type(screen.getByLabelText('Name'), 'x')
    await user.click(button('Save to Cookbook'))
    view.rerender(at(false))
    await act(async () => finish({ corrected: 'Skillet Gnocchi', hasChanges: true }))
    expect(screen.queryByText('Did you mean…?')).toBeNull()
    view.rerender(at(true))
    expect(screen.getByText('Did you mean…?')).toBeInTheDocument()
  })

  it('“already in your Cookbook” is asked afresh after she’s been elsewhere', async () => {
    vault.addRecipe.mockResolvedValue({ ok: false, reason: 'duplicate', id: 'old-1', name: 'Skillet Gnocchi' })
    const view = render(at(true))
    await toCheck()
    await user.click(button('Save to Cookbook'))
    await screen.findByRole('button', { name: 'Plan this one' })
    view.rerender(at(false))
    view.rerender(at(true))
    expect(screen.queryByRole('button', { name: 'Plan this one' })).toBeNull()
    expect(screen.getByLabelText('Name')).toHaveValue('Skillet Gnocchi')
  })

  it('back after a save: Find, with the recipes fetched again', async () => {
    const view = render(at(true))
    await toSaved()
    expect(vault.refresh).not.toHaveBeenCalled()
    view.rerender(at(false))
    view.rerender(at(true))
    expect(screen.getByText('Found something good?')).toBeInTheDocument()
    expect(vault.refresh).toHaveBeenCalledTimes(1)
  })
})

describe('Saved', () => {
  it('Pick a night: the shown days from today through next week; goes after the meal already there', async () => {
    show()
    await toSaved()
    await user.click(button(/Pick a night/))
    const sheet = within(await screen.findByTestId('day-choice-sheet'))
    const days = sheet.getAllByRole('button').map((b) => b.textContent.trim()).filter(Boolean)
    expect(days).toEqual(['Tue Dec 22', 'Wed Dec 23', 'Thu Dec 24', 'Sun Dec 27', 'Mon Dec 28', 'Tue Dec 29', 'Wed Dec 30', 'Thu Dec 31'])
    await user.click(sheet.getByRole('button', { name: 'Wed Dec 23' }))
    expect(addMeal).toHaveBeenCalledWith({ fake: true }, 'u1', { plannedOn: '2026-12-23', name: 'Skillet Gnocchi', vaultId: 'new-1', position: 1 })
    expect(await screen.findByText('Skillet Gnocchi is on Wed, Dec 23')).toBeInTheDocument()
    await user.click(button('Add another recipe'))
    expect(screen.getByText('Found something good?')).toBeInTheDocument()
  })

  it('Maybe list: no date; a failure says so and can be tried again', async () => {
    addMeal.mockRejectedValueOnce(new Error('offline'))
    show()
    await toSaved()
    await user.click(button(/Put it on the Maybe list/))
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t add it to the plan. Try again.')
    await user.click(button(/Put it on the Maybe list/))
    expect(await screen.findByText('Skillet Gnocchi is on the Maybe list')).toBeInTheDocument()
    expect(addMeal).toHaveBeenLastCalledWith({ fake: true }, 'u1', { plannedOn: null, name: 'Skillet Gnocchi', vaultId: 'new-1', position: 0 })
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

// The iPhone app's Share menu (PRD-010). App holds the shared item until it's taken.
describe('Shared from another app', () => {
  function Shared({ item }) {
    const [shared, setShared] = useState(item)
    return <AddRecipe userId="u1" onOpenRecipe={onOpenRecipe} shared={shared} onSharedDone={() => setShared(null)} />
  }

  it('a link is read straight away and lands on Check', async () => {
    readIngredients.mockResolvedValue(result({ source: 'page' }))
    render(<Shared item={{ kind: 'link', url: 'https://a.com/gnocchi' }} />)
    expect(await screen.findByText('Does this look right?')).toBeInTheDocument()
    expect(readIngredients).toHaveBeenCalledTimes(1)
    expect(readIngredients).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://a.com/gnocchi', readPage: true }))
  })

  it('pictures and words are read too', async () => {
    const view = render(<Shared item={{ kind: 'images', files: [file('a.jpg'), file('b.jpg')] }} />)
    await screen.findByText('Does this look right?')
    expect(readIngredients.mock.calls[0][0].images).toHaveLength(2)
    view.unmount()
    localStorage.clear()
    render(<Shared item={{ kind: 'words', text: 'Gnocchi, tomatoes' }} />)
    await screen.findByText('Does this look right?')
    expect(readIngredients).toHaveBeenLastCalledWith({ description: 'Gnocchi, tomatoes' })
  })

  it('partway through another recipe, she is asked first; keeping it reads nothing', async () => {
    const first = show()
    await toCheck()
    await user.type(screen.getByLabelText('Name'), ' Two')
    first.unmount()
    readIngredients.mockClear()
    render(<Shared item={{ kind: 'link', url: 'https://a.com' }} />)
    expect(screen.getByRole('region', { name: 'Shared recipe' })).toBeInTheDocument()
    await user.click(button('Keep this one'))
    expect(screen.queryByRole('region', { name: 'Shared recipe' })).toBeNull()
    expect(screen.getByLabelText('Name')).toHaveValue('Skillet Gnocchi Two')
    expect(readIngredients).not.toHaveBeenCalled()
  })

  it('partway through another recipe, reading the new one replaces it', async () => {
    const first = show()
    await toCheck()
    first.unmount()
    readIngredients.mockResolvedValue(result({ source: 'page', components: { name: 'Tomato Soup' } }))
    render(<Shared item={{ kind: 'link', url: 'https://a.com' }} />)
    await user.click(button('Read the new one'))
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Tomato Soup'))
    expect(screen.queryByRole('region', { name: 'Shared recipe' })).toBeNull()
  })

  it('pictures with no recipe in them say so', async () => {
    readIngredients.mockResolvedValue(null)
    render(<Shared item={{ kind: 'images', files: [file('cat.jpg')] }} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t find an ingredient list')
  })
})

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// Two looks, one app: Sara's household sees "For My Wife" and the letter,
// everyone else sees "Recipe Rhythm" and never the letter.
const fake = vi.hoisted(() => ({ session: null, looks: {}, onAuth: null, fail: false, hold: null }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: fake.session } })),
      onAuthStateChange: (fn) => { fake.onAuth = fn; return { data: { subscription: { unsubscribe: () => {} } } } },
      signOut: vi.fn(),
    },
    from: () => {
      let id
      const query = {
        select: () => query,
        eq: (_column, value) => { id = value; return query },
        maybeSingle: async () => {
          if (fake.hold) await fake.hold
          if (fake.fail) return { data: null, error: new Error('offline') }
          return { data: { look: fake.looks[id] }, error: null }
        },
      }
      return query
    },
  },
}))
vi.mock('../lib/nativeApp', () => ({ onSharedRecipe: () => () => {} }))
vi.mock('../lib/preferences', () => ({ getPreferences: vi.fn(async () => ({})), upsertPreferences: vi.fn() }))
vi.mock('../lib/cookNights', () => ({ loadMembers: vi.fn(async () => []), setMyName: vi.fn() }))
vi.mock('../lib/plannedMeals', () => ({ loadUpcomingMeals: vi.fn(async () => []), removeMeals: vi.fn() }))
vi.mock('../lib/recipeIngredients', () => ({
  fillMissingIngredients: vi.fn(), loadMissingIngredients: vi.fn(async () => []),
  loadLinkedGuesses: vi.fn(async () => []), readLinkedRecipes: vi.fn(),
}))
vi.mock('../pages/PrepTable', async () => {
  const { useLook } = await vi.importActual('../hooks/useLook')
  const { default: Logo } = await vi.importActual('../components/Logo')
  return { default: function Prep() { return <><Logo /><h1 data-testid="header">{useLook().name}</h1></> } }
})
vi.mock('../pages/AddRecipe', () => ({ default: () => null }))
vi.mock('../pages/Vault', () => ({ default: () => null }))
vi.mock('../components/CalendarView', () => ({ default: () => null }))
vi.mock('../components/InstallPrompt', () => ({ default: () => null }))
vi.mock('../components/MothersDayCard', () => ({ default: () => <p>mothers day card</p> }))

import App from '../App'

const as = (id) => ({ user: { id } })
const logo = (container) => container.querySelector('[data-logo]')?.dataset.logo
const openSettings = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Open menu' }))
  await user.click(screen.getByRole('menuitem', { name: 'Settings' }))
}

beforeEach(() => {
  localStorage.clear()
  Object.assign(fake, {
    session: null, fail: false, hold: null,
    looks: { 'hh-sara': 'for-my-wife', 'hh-friend': 'recipe-rhythm' },
  })
})

describe('the two looks', () => {
  it('a new household sees Recipe Rhythm, the bowl, and never the letter', async () => {
    fake.session = as('friend')
    const user = userEvent.setup()
    const { container } = render(<App />)
    expect(await screen.findByText('Recipe Rhythm')).toBeInTheDocument()
    expect(logo(container)).toBe('simmer')
    expect(screen.queryByText('mothers day card')).not.toBeInTheDocument()
    await openSettings(user)
    expect(await screen.findByRole('heading', { name: 'Recipe Rhythm' })).toBeInTheDocument()
    expect(await screen.findByText(/like “Alex’s night”/)).toBeInTheDocument()
    expect(screen.queryByText(/love letter/i)).not.toBeInTheDocument()
    expect(container.textContent).not.toMatch(/my wife|matt/i)
  })

  it('Sara’s household keeps For My Wife, the heart with the S, and the letter', async () => {
    fake.session = as('sara')
    const user = userEvent.setup()
    const { container } = render(<App />)
    expect(await screen.findByText('For My Wife')).toBeInTheDocument()
    expect(logo(container)).toBe('heart')
    expect(screen.getByText('S')).toBeInTheDocument()
    expect(screen.getByText('mothers day card')).toBeInTheDocument()
    await openSettings(user)
    expect(await screen.findByText(/like “Matt’s night”/)).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'About this app' }))
    expect(screen.getByRole('heading', { name: 'A letter to my wife' })).toBeInTheDocument()
  })

  it('the letter closes when someone from another household signs in while it is open', async () => {
    fake.session = as('sara')
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText('For My Wife')
    await openSettings(user)
    await user.click(await screen.findByRole('button', { name: 'About this app' }))
    await act(async () => fake.onAuth('SIGNED_IN', as('friend')))
    expect(await screen.findByRole('heading', { name: 'Recipe Rhythm' })).toBeInTheDocument()
    expect(screen.queryByText('A letter to my wife')).not.toBeInTheDocument()
  })

  it('shows no name at all, rather than the wrong one, until the look is known', async () => {
    let release
    fake.hold = new Promise((r) => { release = r })
    fake.session = as('sara')
    const { container } = render(<App />)
    const header = await screen.findByTestId('header')
    expect(header.textContent.trim()).toBe('')
    expect(logo(container)).toBeUndefined()
    await act(async () => release())
    await waitFor(() => expect(header).toHaveTextContent('For My Wife'))
  })
})

describe('the sign-in page', () => {
  it('is Recipe Rhythm on a device nobody has used', async () => {
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Recipe Rhythm' })).toBeInTheDocument()
    expect(document.title).toBe('Recipe Rhythm')
  })

  it('stays For My Wife on Sara’s device after she signs out', async () => {
    fake.session = as('sara')
    render(<App />)
    await screen.findByText('For My Wife')
    await act(async () => fake.onAuth('SIGNED_OUT', null))
    expect(screen.getByPlaceholderText('Email address')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'For My Wife' })).toBeInTheDocument()
    expect(document.title).toBe('For My Wife')
  })
})

describe('when the look can’t be read', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })

  it('Sara’s device keeps her look', async () => {
    localStorage.setItem('rr_look_v1', JSON.stringify({ userId: 'sara', look: 'for-my-wife' }))
    Object.assign(fake, { fail: true, session: as('sara') })
    render(<App />)
    expect(await screen.findByText('For My Wife')).toBeInTheDocument()
    await waitFor(() => expect(console.error).toHaveBeenCalled())
    expect(screen.getByText('For My Wife')).toBeInTheDocument()
  })

  it('anyone else gets Recipe Rhythm', async () => {
    Object.assign(fake, { fail: true, session: as('friend') })
    render(<App />)
    expect(await screen.findByText('Recipe Rhythm')).toBeInTheDocument()
  })
})

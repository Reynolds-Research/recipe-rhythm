import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// PRD-009 phase 2: the tabs and how they lead to each other. Pages are stubbed.
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: { user: { id: 'u1' } } } })),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))
const sharing = vi.hoisted(() => ({ send: null }))
vi.mock('../lib/nativeApp', () => ({ onSharedRecipe: (fn) => { sharing.send = fn; return () => {} } }))
vi.mock('../pages/PrepTable', () => ({ default: () => <p>the prep table</p> }))
vi.mock('../pages/AddRecipe', () => ({
  default: ({ active, onOpenRecipe, shared, onSharedDone }) => (
    <>{shared && <button onClick={onSharedDone}>shared {shared.url}</button>}<button onClick={() => onOpenRecipe('r1')}>open r1</button><input aria-label="half-typed" data-active={active} /></>
  ),
}))
vi.mock('../pages/Vault', () => ({
  default: ({ onAddRecipe }) => (
    <button onClick={onAddRecipe}>add from the cookbook, open: {sessionStorage.getItem('vault-expanded-id')}</button>
  ),
}))
vi.mock('../components/CalendarView', () => ({ default: () => null }))
vi.mock('../components/Preferences', () => ({ default: () => null }))
vi.mock('../components/AppMenuSheet', () => ({ default: () => null }))
vi.mock('../components/About', () => ({ default: () => null }))
vi.mock('../components/MothersDayCard', () => ({ default: () => null }))
vi.mock('../components/InstallPrompt', () => ({ default: () => null }))

import App from '../App'

describe('App tabs', () => {
  beforeEach(() => { sessionStorage.clear(); sharing.send = null })

  it('opens on the Prep Table, with tabs in the order things happen and no Log', async () => {
    render(<App />)
    expect(await screen.findByText('the prep table')).toBeInTheDocument()
    const tabs = within(screen.getByRole('navigation')).getAllByRole('button').map((b) => b.textContent)
    expect(tabs).toEqual(['Forage', 'Cookbook', 'Prep Table', 'Calendar'])
  })

  it('Cookbook’s + opens Forage; a recipe tapped in Forage opens in the Cookbook', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: 'Cookbook' }))
    await user.click(screen.getByRole('button', { name: /add from the cookbook/ }))
    await user.click(screen.getByRole('button', { name: 'open r1' }))
    expect(screen.getByRole('button', { name: 'add from the cookbook, open: r1' })).toBeInTheDocument()
  })

  it('Forage starts when first opened, then stays as she left it, hidden, on other tabs', async () => {
    const user = userEvent.setup()
    render(<App />)
    const forage = await screen.findByRole('button', { name: 'Forage' })
    expect(screen.queryByLabelText('half-typed')).toBeNull()
    await user.click(forage)
    await user.type(screen.getByLabelText('half-typed'), 'tac')
    await user.click(screen.getByRole('button', { name: 'Prep Table' }))
    expect(screen.getByLabelText('half-typed')).not.toBeVisible()
    expect(screen.getByLabelText('half-typed')).toHaveAttribute('data-active', 'false')
    await user.click(forage)
    expect(screen.getByLabelText('half-typed')).toBeVisible()
    expect(screen.getByLabelText('half-typed')).toHaveValue('tac')
  })

  it('something shared from another app opens Forage with it, once', async () => {
    render(<App />)
    await screen.findByText('the prep table')
    // The page can be on screen a moment before this App starts listening for shares.
    await waitFor(() => expect(sharing.send).not.toBeNull())
    act(() => sharing.send({ kind: 'link', url: 'https://a.com' }))
    const item = screen.getByRole('button', { name: 'shared https://a.com' })
    expect(item).toBeVisible()
    await userEvent.setup().click(item)
    expect(screen.queryByRole('button', { name: /^shared/ })).toBeNull()
  })
})

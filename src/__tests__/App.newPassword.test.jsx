/** After the reset code (or link) works, the app asks for a new password before anything else (PRD-010 2.7). */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const fake = vi.hoisted(() => ({ session: null, onAuth: null, updateUser: null, signOut: null, collect: null }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: fake.session } })),
      onAuthStateChange: (fn) => { fake.onAuth = fn; return { data: { subscription: { unsubscribe: () => {} } } } },
      updateUser: (...a) => fake.updateUser(...a),
      signOut: (...a) => fake.signOut(...a),
    },
    from: () => {
      const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { look: 'recipe-rhythm' }, error: null }) }
      return query
    },
  },
}))
vi.mock('../lib/nativeApp', () => ({ onSharedRecipe: () => { fake.collect(); return () => {} } }))
vi.mock('../pages/PrepTable', () => ({ default: () => <p>prep table</p> }))
vi.mock('../pages/AddRecipe', () => ({ default: () => null }))
vi.mock('../pages/Vault', () => ({ default: () => null }))
vi.mock('../components/CalendarView', () => ({ default: () => null }))
vi.mock('../components/InstallPrompt', () => ({ default: () => null }))

import App from '../App'

const FRIEND = { user: { id: 'friend', email: 'friend@example.test' } }
const recover = () => act(async () => fake.onAuth('PASSWORD_RECOVERY', FRIEND))
const save = async (user, password = 'a-new-password') => {
  await user.type(screen.getByLabelText('New password'), password)
  await user.click(screen.getByRole('button', { name: 'Save new password' }))
}

beforeEach(() => {
  localStorage.clear()
  fake.session = null
  fake.collect = vi.fn()
  fake.updateUser = vi.fn(async () => ({ error: null }))
  fake.signOut = vi.fn(async () => { fake.onAuth('SIGNED_OUT', null); return { error: null } })
})

async function start() {
  const view = render(<App />)
  await screen.findByRole('button', { name: 'Sign In' })
  await recover()
  return view
}

describe('choosing a new password', () => {
  it('comes before the app; saving it opens the app', async () => {
    const user = userEvent.setup()
    await start()
    expect(screen.queryByText('prep table')).not.toBeInTheDocument()
    await save(user)
    expect(fake.updateUser).toHaveBeenCalledWith({ password: 'a-new-password' })
    expect(await screen.findByText('prep table')).toBeInTheDocument()
  })

  it('is asked for again if the app restarts first, and not once it’s done', async () => {
    const user = userEvent.setup()
    const first = await start()
    first.unmount()
    fake.session = FRIEND
    const second = render(<App />)
    expect(await screen.findByLabelText('New password')).toBeInTheDocument()
    await save(user)
    await screen.findByText('prep table')
    second.unmount()
    render(<App />)
    expect(await screen.findByText('prep table')).toBeInTheDocument()
  })

  it('leaves something shared from the iPhone waiting until the app opens', async () => {
    const user = userEvent.setup()
    await start()
    expect(fake.collect).not.toHaveBeenCalled()
    await save(user)
    await screen.findByText('prep table')
    expect(fake.collect).toHaveBeenCalled()
  })

  it('shows why a password was too weak', async () => {
    fake.updateUser = vi.fn(async () => ({ error: { code: 'weak_password', message: 'Password should be at least 6 characters.' } }))
    const user = userEvent.setup()
    await start()
    await save(user, 'abc')
    expect(await screen.findByRole('alert')).toHaveTextContent('Password should be at least 6 characters.')
  })

  it('lets them in when they “reset” to the password they already had', async () => {
    fake.updateUser = vi.fn(async () => ({ error: { code: 'same_password', message: 'raw' } }))
    const user = userEvent.setup()
    await start()
    await save(user)
    expect(await screen.findByText('prep table')).toBeInTheDocument()
  })

  it('any other failure keeps them here to try again', async () => {
    fake.updateUser = vi.fn(async () => ({ error: { message: 'raw' } }))
    const user = userEvent.setup()
    await start()
    await save(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t save/)
    expect(screen.getByRole('button', { name: 'Save new password' })).toBeEnabled()
  })

  it('can be left: signs out on this device only, back to sign-in', async () => {
    const user = userEvent.setup()
    await start()
    await user.click(screen.getByRole('button', { name: 'Back to sign in' }))
    expect(fake.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(await screen.findByRole('button', { name: 'Sign In' })).toBeInTheDocument()
  })

  it('doesn’t ask again after they left and signed in the usual way', async () => {
    const user = userEvent.setup()
    await start()
    await user.click(screen.getByRole('button', { name: 'Back to sign in' }))
    await act(async () => fake.onAuth('SIGNED_IN', FRIEND))
    expect(await screen.findByText('prep table')).toBeInTheDocument()
  })

  it('doesn’t ask someone else who signs in on the same phone', async () => {
    const first = await start()
    first.unmount()
    fake.session = { user: { id: 'someone-else' } }
    render(<App />)
    expect(await screen.findByText('prep table')).toBeInTheDocument()
  })
})

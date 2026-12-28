import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const auth = vi.hoisted(() => ({ updateUser: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { auth } }))
import AiConsentSheet from '../AiConsentSheet'
import AiSwitch from '../Preferences/AiSwitch'
import { aiAllowed, forgetAiAnswers } from '../../lib/aiConsent'

const user = { id: 'u1', user_metadata: {} }
const ask = async () => {
  let call
  await act(async () => { call = aiAllowed(user) })
  return { call }
}

beforeEach(() => {
  forgetAiAnswers()
  auth.updateUser.mockReset().mockResolvedValue({ error: null })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('the AI question', () => {
  it('stays out of the way until something needs it', () => {
    render(<AiConsentSheet userId="u1" />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('says who gets what, and Allow is a yes on the account', async () => {
    const tap = userEvent.setup()
    render(<AiConsentSheet userId="u1" />)
    const { call } = await ask()
    expect(screen.getByRole('dialog')).toHaveTextContent(/Claude, an AI service from Anthropic/)
    expect(screen.getByRole('dialog')).toHaveTextContent(/What’s sent: the recipe names, links, text and pictures/)
    await tap.click(screen.getByRole('button', { name: 'Allow' }))
    expect(await call).toBe(true)
    expect(auth.updateUser.mock.calls[0][0].data.ai_allowed).toBe(true)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Don’t allow is a no, even if it can’t be saved', async () => {
    auth.updateUser.mockResolvedValue({ error: new Error('offline') })
    const tap = userEvent.setup()
    render(<AiConsentSheet userId="u1" />)
    const { call } = await ask()
    await tap.click(screen.getByRole('button', { name: 'Don’t allow' }))
    expect(await call).toBe(false)
    expect(await aiAllowed(user)).toBe(false)
  })

  it('a yes that can’t be saved keeps asking', async () => {
    auth.updateUser.mockResolvedValue({ error: new Error('offline') })
    const tap = userEvent.setup()
    render(<AiConsentSheet userId="u1" />)
    await ask()
    await tap.click(screen.getByRole('button', { name: 'Allow' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save your answer')
    expect(screen.getByRole('button', { name: 'Allow' })).toBeEnabled()
  })

  it('the privacy policy opens inside it, and Back returns to the question', async () => {
    const tap = userEvent.setup()
    render(<AiConsentSheet userId="u1" />)
    await ask()
    await tap.click(screen.getByRole('button', { name: 'Privacy policy' }))
    expect(screen.getByRole('heading', { name: 'Privacy policy' })).toBeInTheDocument()
    await tap.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('button', { name: 'Allow' })).toBeInTheDocument()
  })

  it('signing out while it’s open is a no', async () => {
    const { unmount } = render(<AiConsentSheet userId="u1" />)
    const { call } = await ask()
    unmount()
    expect(await call).toBe(false)
  })
})

describe('the switch in Settings', () => {
  it('turns AI off and on again', async () => {
    const tap = userEvent.setup()
    render(<AiSwitch user={{ id: 'u1', user_metadata: { ai_allowed: true } }} />)
    const button = screen.getByRole('switch')
    expect(button).toBeChecked()
    await tap.click(button)
    expect(button).not.toBeChecked()
    expect(auth.updateUser.mock.calls[0][0].data.ai_allowed).toBe(false)
    await tap.click(button)
    expect(button).toBeChecked()
  })

  it('goes back and says so when turning it on can’t be saved', async () => {
    auth.updateUser.mockResolvedValue({ error: new Error('offline') })
    const tap = userEvent.setup()
    render(<AiSwitch user={user} />)
    await tap.click(screen.getByRole('switch'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('switch')).not.toBeChecked()
  })
})

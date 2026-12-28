/** "Forgot password?" on the sign-in page (PRD-010 2.7): email, then the code from it. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const auth = vi.hoisted(() => ({}))
vi.mock('../../lib/supabase', () => ({ supabase: { auth } }))
import Auth from '../Auth'

const HOUR = 60 * 60 * 1000
const button = (name) => screen.getByRole('button', { name })

beforeEach(() => {
  localStorage.clear()
  auth.resetPasswordForEmail = vi.fn(async () => ({ error: null }))
  auth.verifyOtp = vi.fn(async () => ({ error: null }))
})
afterEach(() => vi.useRealTimers())

async function askForCode(user) {
  await user.type(screen.getByPlaceholderText('Email address'), 'friend@example.test')
  await user.click(button('Forgot password?'))
  await user.click(button('Email me a code'))
}

describe('asking for a code', () => {
  it('carries over the email already typed, and sends the code there', async () => {
    const user = userEvent.setup()
    render(<Auth />)
    await askForCode(user)
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('friend@example.test')
    expect(await screen.findByLabelText('Code from the email')).toBeInTheDocument()
  })

  it('never says whether that email has an account', async () => {
    const user = userEvent.setup()
    render(<Auth />)
    await askForCode(user)
    expect(await screen.findByText(/If friend@example.test has an account/)).toBeInTheDocument()
  })

  // Supabase only says "too soon" for an email that has an account, so the
  // screen must look the same as when a code was sent.
  it('gives nothing away when a second code is asked for too soon', async () => {
    const user = userEvent.setup()
    render(<Auth />)
    await askForCode(user)
    await user.click(await screen.findByRole('button', { name: 'Send a new code' }))
    const usual = (await screen.findByRole('status')).textContent
    auth.resetPasswordForEmail = vi.fn(async () => ({ error: { code: 'over_email_send_rate_limit', message: 'raw' } }))
    await user.click(button('Send a new code'))
    expect((await screen.findByRole('status')).textContent).toBe(usual)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says so when the email can’t be sent, and stays put', async () => {
    auth.resetPasswordForEmail = vi.fn(async () => ({ error: { code: 'unexpected_failure', message: 'raw' } }))
    const user = userEvent.setup()
    render(<Auth />)
    await askForCode(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t send the email/)
    expect(button('Email me a code')).toBeEnabled()
  })

  it('isn’t offered while making a new account', async () => {
    const user = userEvent.setup()
    render(<Auth />)
    await user.click(button(/Sign Up/))
    expect(screen.queryByRole('button', { name: 'Forgot password?' })).not.toBeInTheDocument()
  })

  it('goes back to sign-in', async () => {
    const user = userEvent.setup()
    render(<Auth />)
    await user.click(button('Forgot password?'))
    await user.click(button('Back to sign in'))
    expect(button('Sign In')).toBeInTheDocument()
  })
})

describe('entering the code', () => {
  it('checks it as a password reset, ignoring spaces pasted with it', async () => {
    const user = userEvent.setup()
    render(<Auth />)
    await askForCode(user)
    await user.type(await screen.findByLabelText('Code from the email'), ' 123 456 ')
    await user.click(button('Continue'))
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: 'friend@example.test', token: '123456', type: 'recovery' })
  })

  it('says when it’s wrong or too old, and can send another', async () => {
    auth.verifyOtp = vi.fn(async () => ({ error: { code: 'otp_expired', message: 'raw' } }))
    const user = userEvent.setup()
    render(<Auth />)
    await askForCode(user)
    await user.type(await screen.findByLabelText('Code from the email'), '000000')
    await user.click(button('Continue'))
    expect(await screen.findByRole('alert')).toHaveTextContent(/didn’t work/)
    await user.click(button('Send a new code'))
    expect(auth.resetPasswordForEmail).toHaveBeenCalledTimes(2)
    expect(await screen.findByText(/Use the newest email/)).toBeInTheDocument()
  })

  // iPhones often restart a web app while you're in Mail reading the code.
  it('is still waiting for the code after the app restarts, for an hour', async () => {
    const user = userEvent.setup()
    const first = render(<Auth />)
    await askForCode(user)
    await screen.findByLabelText('Code from the email')
    first.unmount()
    const second = render(<Auth />)
    expect(screen.getByLabelText('Code from the email')).toBeInTheDocument()
    second.unmount()
    vi.useFakeTimers({ now: Date.now() + HOUR + 1000 })
    render(<Auth />)
    expect(button('Sign In')).toBeInTheDocument()
  })

  it('forgets the request when they go back to sign-in', async () => {
    const user = userEvent.setup()
    const first = render(<Auth />)
    await askForCode(user)
    await screen.findByLabelText('Code from the email')
    await user.click(button('Back to sign in'))
    first.unmount()
    render(<Auth />)
    expect(button('Sign In')).toBeInTheDocument()
  })
})

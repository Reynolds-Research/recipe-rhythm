import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../../lib/supabase', () => ({ supabase: { auth: {} } }))
import Auth from '../../Auth'
import { PrivacyRoute } from '..'

afterEach(() => vi.unstubAllEnvs())
const page = () => render(<MemoryRouter><PrivacyRoute /></MemoryRouter>)

describe('the privacy policy', () => {
  it('names everyone who gets data, and how to delete it', () => {
    page()
    for (const who of [/Anthropic/, /Supabase/, /Vercel/, /Google Fonts/, /Amazon/, /email service/]) expect(screen.getAllByText(who).length).toBeGreaterThan(0)
    expect(screen.getByText('Delete my account')).toBeInTheDocument()
  })

  it('shows the contact address from the build setting', () => {
    vi.stubEnv('VITE_CONTACT_EMAIL', 'hello@example.test')
    page()
    expect(screen.getByRole('link', { name: 'hello@example.test' })).toHaveAttribute('href', 'mailto:hello@example.test')
  })

  it('without one, says who to ask instead of showing a gap', () => {
    vi.stubEnv('VITE_CONTACT_EMAIL', '')
    page()
    expect(screen.getByText(/Ask the person who invited you/)).toBeInTheDocument()
  })

  it('opens from sign-in and goes back; signing up says you agree to it', async () => {
    const user = userEvent.setup()
    render(<Auth />)
    await user.click(screen.getByRole('button', { name: 'Privacy policy' }))
    expect(screen.getByRole('heading', { name: 'Privacy policy' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: /Sign Up/ }))
    expect(screen.getByText(/By creating an account, you agree to the/)).toBeInTheDocument()
  })
})

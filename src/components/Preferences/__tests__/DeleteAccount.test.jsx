import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const fake = vi.hoisted(() => ({ loadMembers: vi.fn(), deleteMyAccount: vi.fn() }))
vi.mock('../../../lib/supabase', () => ({ supabase: {} }))
vi.mock('../../../lib/account', () => ({ deleteMyAccount: fake.deleteMyAccount }))
vi.mock('../../../lib/cookNights', async () => ({
  ...(await vi.importActual('../../../lib/cookNights')), loadMembers: fake.loadMembers,
}))
import DeleteAccount from '../DeleteAccount'

const me = { user_id: 'me', display_name: 'Alex' }
const open = async (members) => {
  fake.loadMembers.mockImplementation(async () => { if (!members) throw new Error('offline'); return members })
  const user = userEvent.setup()
  const onDeleted = vi.fn()
  render(<DeleteAccount user={{ id: 'me', email: 'alex@example.test' }} onDeleted={onDeleted} />)
  await user.click(screen.getByRole('button', { name: 'Delete my account' }))
  await screen.findByText(/kitchen|Your recipes/)
  return { user, onDeleted, confirm: screen.getAllByRole('button', { name: 'Delete my account' }).at(-1) }
}

beforeEach(() => {
  fake.deleteMyAccount.mockReset().mockResolvedValue()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('Delete my account', () => {
  it('alone: says everything goes', async () => {
    await open([me])
    expect(screen.getByText(/recipes, photos, plans, grocery lists and preferences will all be deleted/)).toBeInTheDocument()
    expect(screen.getByText('alex@example.test')).toBeInTheDocument()
  })

  it('sharing: says the kitchen stays, and with whom', async () => {
    await open([me, { user_id: 'sara', display_name: 'Sara' }])
    expect(screen.getByText(/The kitchen stays with Sara/)).toBeInTheDocument()
  })

  it('can’t tell: says both', async () => {
    await open(null)
    expect(screen.getByText(/If you share your kitchen, it stays.*If you don’t/)).toBeInTheDocument()
  })

  it('does nothing until DELETE is typed; then deletes', async () => {
    const { user, onDeleted, confirm } = await open([me])
    expect(confirm).toBeDisabled()
    await user.type(screen.getByRole('textbox'), 'delet{Enter}')
    expect(fake.deleteMyAccount).not.toHaveBeenCalled()
    await user.type(screen.getByRole('textbox'), 'e')
    await user.click(confirm)
    expect(fake.deleteMyAccount).toHaveBeenCalledOnce()
    expect(onDeleted).toHaveBeenCalledOnce()
  })

  it('says so when it fails, and they can try again', async () => {
    fake.deleteMyAccount.mockRejectedValueOnce(new Error('x'))
    const { user, onDeleted, confirm } = await open([me])
    await user.type(screen.getByRole('textbox'), 'DELETE')
    await user.click(confirm)
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t delete your account')
    expect(onDeleted).not.toHaveBeenCalled()
    await user.click(confirm)
    expect(onDeleted).toHaveBeenCalledOnce()
  })
})

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Capacitor } from '@capacitor/core'
import GrocerySheet from '../GrocerySheet'
import { WHOLE_FOODS_LIST_URL } from '../../../lib/amazonHandoff'

const ITEMS = [
  { id: 'tu', name: 'lean ground turkey', quantity: '1½ lb', section: 'Meat & Seafood', assumed: false },
  { id: 'cu', name: 'cumin', quantity: '1 jar', section: 'Pantry', assumed: true },
  { id: 'pt', name: 'paper towels', quantity: null, section: 'Other', assumed: false, is_adhoc: true },
]

function renderSheet(props = {}) {
  return render(
    <GrocerySheet open loading={false} listId="list-1" items={ITEMS} onClose={() => {}} {...props} />,
  )
}
const sendButton = () => screen.queryByRole('button', { name: 'Send to Whole Foods' })

// The browser does the sending. jsdom can't open a page, so catch the form as
// it leaves and keep what it carries.
let posted
function catchSubmit(e) {
  e.preventDefault()
  const form = e.target
  posted.push({
    url: form.action, method: form.method, target: form.target,
    names: JSON.parse(new FormData(form).get('ingredients')).ingredients.map((i) => i.name),
  })
}

describe('GrocerySheet: Send to Whole Foods', () => {
  beforeEach(() => {
    posted = []
    localStorage.clear()
    window.addEventListener('submit', catchSubmit)
  })
  afterEach(() => {
    window.removeEventListener('submit', catchSubmit)
    vi.useRealTimers()
  })

  it('posts the list and her own items to Whole Foods in a new tab, without "Assumed you have"', async () => {
    renderSheet()
    await userEvent.setup().click(sendButton())
    expect(posted).toEqual([{
      url: WHOLE_FOODS_LIST_URL, method: 'post', target: '_blank',
      names: ['lean ground turkey', 'paper towels'],
    }])
  })

  it('sends a cupboard item once she has added it to the list', async () => {
    renderSheet({ items: ITEMS.map((i) => ({ ...i, assumed: false })) })
    await userEvent.setup().click(sendButton())
    expect(posted[0].names).toContain('cumin')
  })

  it('in the iPhone app, opens our stepping-stone page in Safari with the same list', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true)
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    renderSheet()
    await userEvent.setup().click(sendButton())
    const [url, target] = open.mock.calls[0]
    expect(target).toBe('_blank')
    expect(new URL(url).pathname).toBe('/whole-foods.html')
    expect(JSON.parse(decodeURIComponent(new URL(url).hash.slice(1))).ingredients.map((i) => i.name))
      .toEqual(['lean ground turkey', 'paper towels'])
    expect(screen.getByText(/^Sent to Whole Foods at/)).toBeInTheDocument()
    vi.restoreAllMocks()
  })

  it('says nothing is ordered yet', () => {
    renderSheet()
    expect(screen.getByText('Opens your cart on Amazon. Nothing is ordered yet.')).toBeInTheDocument()
  })

  it('after sending, says when, what to do about "Item not found", and offers Send again', async () => {
    const user = userEvent.setup()
    renderSheet()
    await user.click(sendButton())
    expect(screen.getByText(/^Sent to Whole Foods at \d{1,2}:\d{2}/)).toBeInTheDocument()
    expect(screen.getByText('If Amazon says “Item not found”, search for that item there.')).toBeInTheDocument()
    expect(sendButton()).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send again' }))
    expect(posted).toHaveLength(2)
  })

  it('still knows it was sent when the app reopens, for that list only', async () => {
    const { unmount } = renderSheet()
    await userEvent.setup().click(sendButton())
    unmount()
    const again = renderSheet()
    expect(screen.getByText(/^Sent to Whole Foods/)).toBeInTheDocument()
    again.unmount()
    renderSheet({ listId: 'list-2' })
    expect(sendButton()).toBeInTheDocument()
  })

  it('names the day when it was sent on another day', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 23, 9, 0) })
    localStorage.setItem('rr_whole_foods_sent', JSON.stringify({ listId: 'list-1', at: new Date(2026, 11, 22, 11, 40).toISOString() }))
    renderSheet()
    expect(screen.getByText(/^Sent to Whole Foods on Tue at 11:40/)).toBeInTheDocument()
  })

  it.each([
    ['nothing is left to buy', { items: [ITEMS[1]] }],
    ['the list is loading', { loading: true }],
    ['the list could not load', { failed: true }],
  ])('is not offered when %s', (_when, props) => {
    renderSheet(props)
    expect(sendButton()).not.toBeInTheDocument()
  })

  it('waits while the list is being updated', () => {
    renderSheet({ updating: true, onUpdateList: () => {} })
    expect(sendButton()).toBeDisabled()
  })
})

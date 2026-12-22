import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// Who's ready (design A, Matt 2026-11-29) on the Prep Table. Same set-up as
// PrepTable.nights.test.jsx: the data layers are mocked (each is tested on
// its own); the week logic and the ready card's logic are the real ones.
vi.mock('../../../lib/plannedMeals', async (importOriginal) => ({
  keepsCookedTick: (await importOriginal()).keepsCookedTick,
  loadWeek: vi.fn(),
  loadPlannedHistory: vi.fn(async () => []),
  loadMaybeList: vi.fn(),
  loadDidntGetTo: vi.fn(),
  saveWeekDays: vi.fn(),
  addMeal: vi.fn(),
  moveMeal: vi.fn(),
  removeMeal: vi.fn(),
  setCooked: vi.fn(),
}))
vi.mock('../../../lib/weekGroceries', async (importOriginal) => ({
  WeekGroceryError: (await importOriginal()).WeekGroceryError,
  loadConfirmation: vi.fn(),
  confirmWeek: vi.fn(),
  makeWeekGroceryList: vi.fn(),
  keepListAsIs: vi.fn(),
  loadGroceryItems: vi.fn(),
  setAssumed: vi.fn(),
  setAlwaysHave: vi.fn(),
  addOwnItem: vi.fn(),
  removeOwnItem: vi.fn(),
}))
vi.mock('../../../lib/cookNights', async (importOriginal) => ({
  ...(await importOriginal()),
  loadNights: vi.fn(),
  loadMembers: vi.fn(),
  giveNight: vi.fn(),
  takeBackNight: vi.fn(),
}))
vi.mock('../../../lib/weekReady', async (importOriginal) => ({
  ...(await importOriginal()), // the card and labels are pure logic: the real ones
  loadReady: vi.fn(),
  loadChanges: vi.fn(),
  markDone: vi.fn(),
  markNotDone: vi.fn(),
  clearChanges: vi.fn(),
}))
vi.mock('../../../lib/preferences', () => ({ getPreferences: vi.fn(async () => null) }))
vi.mock('../../../lib/supabase', () => ({
  supabase: { from: vi.fn(), channel: vi.fn(), removeChannel: vi.fn() },
}))

import * as pm from '../../../lib/plannedMeals'
import * as wg from '../../../lib/weekGroceries'
import * as cn from '../../../lib/cookNights'
import * as wr from '../../../lib/weekReady'
import { supabase } from '../../../lib/supabase'
import PrepTable from '../index'
import { LIVE_TABLES } from '../usePrepTable'

const TODAY = '2026-11-02' // Monday; the week is Sun Nov 1 – Sat Nov 7 (Sun–Thu shown)
const HER = 'u-her'
const MATT = 'u-matt'
const MEMBERS = [{ user_id: HER, display_name: 'Sara' }, { user_id: MATT, display_name: 'Matt' }]
// Tue and Thu are his (she handed them over).
const NIGHTS = [
  { cooks_on: '2026-11-03', cook_id: MATT, user_id: HER },
  { cooks_on: '2026-11-05', cook_id: MATT, user_id: HER },
]

function meal(over) {
  return { id: 'm1', planned_on: '2026-11-02', position: 0, name: 'Green curry', vault_id: null,
    is_wildcard: false, source_url: null, cooked: false, cooked_at: null, user_id: HER, ...over }
}
// Sun, Mon, Wed hers (filled); Tue and Thu his (filled).
const FULL_WEEK = [
  meal({ id: 'a', planned_on: '2026-11-01', name: 'Lemon chicken orzo' }),
  meal({ id: 'b', planned_on: '2026-11-02', name: 'Sheet-pan gnocchi' }),
  meal({ id: 'c', planned_on: '2026-11-03', name: 'Smash burgers', user_id: MATT }),
  meal({ id: 'd', planned_on: '2026-11-04', name: 'Black bean tacos' }),
  meal({ id: 'e', planned_on: '2026-11-05', name: 'Chicken curry', user_id: MATT }),
]
const CHANGE = { planned_on: '2026-11-05', user_id: MATT, before_meals: 'Shrimp fried rice', after_meals: 'Chicken curry',
  changed_at: '2026-11-02T19:00:00Z' }

function kitchenQuery() {
  const chain = {}
  for (const k of ['select', 'eq', 'is', 'gte']) chain[k] = vi.fn(() => chain)
  chain.order = vi.fn(() => Promise.resolve({ data: [], error: null }))
  return chain
}

// A fake Realtime channel: remembers its listeners so a test can fire one.
let listeners
function fakeChannel() {
  const ch = {
    on: vi.fn((_type, filter, cb) => { listeners.push({ filter, cb }); return ch }),
    subscribe: vi.fn(() => ch),
  }
  return ch
}

function setWeek({ meals = [], nights = NIGHTS, ready = [], changes = [], confirmation = null } = {}) {
  pm.loadWeek.mockImplementation(async (_sb, _u, start) => ({
    weekStart: start, weekEnd: start, meals, weekDays: null, usualDays: [0, 1, 2, 3, 4],
  }))
  cn.loadNights.mockResolvedValue(nights)
  wr.loadReady.mockResolvedValue(ready)
  wr.loadChanges.mockResolvedValue(changes)
  wg.loadConfirmation.mockResolvedValue(confirmation)
}

const card = () => screen.findByRole('region', { name: "Who's ready" })
const renderAs = (userId) => render(<PrepTable userId={userId} today={TODAY} />)

beforeEach(() => {
  vi.clearAllMocks()
  listeners = []
  supabase.from.mockImplementation(() => kitchenQuery())
  supabase.channel.mockImplementation(fakeChannel)
  setWeek()
  pm.loadMaybeList.mockResolvedValue([])
  pm.loadDidntGetTo.mockResolvedValue([])
  cn.loadMembers.mockResolvedValue(MEMBERS)
  wr.markDone.mockResolvedValue()
  wr.markNotDone.mockResolvedValue()
  wr.clearChanges.mockResolvedValue()
  wg.loadGroceryItems.mockResolvedValue([])
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`))
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('her phone', () => {
  it('shows who\'s ready: her nights and his, both picking', async () => {
    setWeek({ meals: [meal({ id: 'a', planned_on: '2026-11-01' }), meal({ id: 'c', planned_on: '2026-11-03', user_id: MATT })] })
    renderAs(HER)
    const c = await card()
    expect(within(c).getByTestId('ready-You')).toHaveTextContent('1 of 3 nights picked')
    expect(within(c).getByTestId('ready-You')).toHaveTextContent('Picking')
    expect(within(c).getByTestId('ready-Matt')).toHaveTextContent('1 of 2 nights picked')
    // her "done" is Confirm, so no "I'm done picking" for her
    expect(within(c).queryByRole('button', { name: /done picking/ })).not.toBeInTheDocument()
  })

  it('while Matt is picking: "Waiting on Matt", and Confirm anyway is still one tap', async () => {
    setWeek({ meals: FULL_WEEK })
    wg.confirmWeek.mockResolvedValue({ id: 'c1', confirmed_at: '2026-11-02T20:00:00Z' })
    wg.makeWeekGroceryList.mockResolvedValue({ listId: 'l1', noIngredients: [], noList: [] })
    renderAs(HER)
    expect(await screen.findByText('Waiting on Matt')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Confirm the week/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Confirm anyway' }))
    expect(wg.confirmWeek).toHaveBeenCalledWith(supabase, HER, '2026-11-01')
  })

  it('once Matt is done: "Done", her empty day is "Your last pick", and Confirm says he\'s done', async () => {
    setWeek({
      meals: FULL_WEEK.filter((m) => m.id !== 'd'), // Wed (hers) still empty
      ready: [{ user_id: MATT, done_at: '2026-11-02T11:58:00' }],
    })
    renderAs(HER)
    const c = await card()
    expect(within(c).getByTestId('ready-Matt')).toHaveTextContent('Done 2 min ago')
    const wed = screen.getByRole('region', { name: 'Wed Nov 4' })
    expect(wed).toHaveAttribute('data-highlight', 'last')
    expect(wed).toHaveTextContent('Your last pick')
    expect(screen.getByRole('button', { name: /Confirm the week/ })).toBeInTheDocument()
    expect(screen.getByText('Matt is done. Confirming makes the grocery list.')).toBeInTheDocument()
  })

  it('a swap he made after saying done: a note on the card, the day outlined, and the list wording', async () => {
    setWeek({ meals: FULL_WEEK, ready: [{ user_id: MATT, done_at: '2026-11-02T10:00:00' }], changes: [CHANGE] })
    renderAs(HER)
    const c = await card()
    expect(within(c).getByTestId('ready-Matt')).toHaveTextContent('Done, then changed 1 night')
    expect(within(c).getByRole('status')).toHaveTextContent('Thu: Matt swapped Shrimp fried rice for Chicken curry.')
    expect(screen.getByRole('region', { name: 'Thu Nov 5' })).toHaveAttribute('data-highlight', 'changed')
    expect(screen.getByText('The grocery list will use Chicken curry.')).toBeInTheDocument()
  })

  it('after she confirmed: the banner says who changed what; Update list clears the notes', async () => {
    setWeek({
      meals: FULL_WEEK,
      ready: [{ user_id: MATT, done_at: '2026-11-02T10:00:00' }],
      changes: [CHANGE],
      confirmation: { id: 'c1', starts_on: '2026-11-01', confirmed_at: '2026-11-02T09:00:00Z',
        changed_at: '2026-11-02T19:00:00Z', grocery_list_id: 'l1' },
    })
    wg.makeWeekGroceryList.mockResolvedValue({ listId: 'l1', noIngredients: [], noList: [] })
    wg.loadGroceryItems.mockResolvedValue([])
    renderAs(HER)
    const banner = await screen.findByRole('region', { name: 'Changed since you confirmed' })
    expect(banner).toHaveTextContent(
      'Matt changed Thu after you confirmed: Shrimp fried rice is now Chicken curry. Update the grocery list?')
    expect(screen.queryByRole('region', { name: "Who's ready" })).not.toBeInTheDocument() // the week is confirmed
    await userEvent.click(within(banner).getByRole('button', { name: 'Update list' }))
    expect(wr.clearChanges).toHaveBeenCalledWith(supabase, HER, '2026-11-01')
  })

  it('"Keep as is" clears the notes too', async () => {
    setWeek({
      meals: FULL_WEEK, changes: [CHANGE], ready: [{ user_id: MATT, done_at: '2026-11-02T10:00:00' }],
      confirmation: { id: 'c1', confirmed_at: '2026-11-02T09:00:00Z', changed_at: '2026-11-02T19:00:00Z', grocery_list_id: 'l1' },
    })
    wg.keepListAsIs.mockResolvedValue(true)
    renderAs(HER)
    const banner = await screen.findByRole('region', { name: 'Changed since you confirmed' })
    await userEvent.click(within(banner).getByRole('button', { name: 'Keep as is' }))
    expect(wr.clearChanges).toHaveBeenCalledWith(supabase, HER, '2026-11-01')
  })

  it('if the sheet can\'t be read, the week still loads (just without it)', async () => {
    wr.loadReady.mockRejectedValue(new Error('relation "week_ready" does not exist'))
    wr.loadChanges.mockRejectedValue(new Error('relation "week_changes" does not exist'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderAs(HER)
    expect(await screen.findByRole('region', { name: 'Tue Nov 3' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('no handed-over nights: no card at all', async () => {
    setWeek({ meals: FULL_WEEK, nights: [] })
    renderAs(HER)
    await screen.findByRole('region', { name: 'Tue Nov 3' })
    expect(screen.queryByRole('region', { name: "Who's ready" })).not.toBeInTheDocument()
  })
})

describe('his phone', () => {
  it('she shows "Waiting on you"; "I\'m done picking" saves it for this week', async () => {
    setWeek({ meals: FULL_WEEK })
    renderAs(MATT)
    const c = await card()
    expect(within(c).getByTestId('ready-Sara')).toHaveTextContent('Waiting on you')
    expect(within(c).getByTestId('ready-You')).toHaveTextContent('2 of 2 nights picked')
    await userEvent.click(within(c).getByRole('button', { name: /I’m done picking/ }))
    expect(wr.markDone).toHaveBeenCalledWith(supabase, MATT, '2026-11-01')
    expect(wr.loadReady).toHaveBeenCalledTimes(2) // reloaded after saving
  })

  it('once done: "Not done yet" undoes it', async () => {
    setWeek({ meals: FULL_WEEK, ready: [{ user_id: MATT, done_at: '2026-11-02T11:00:00' }] })
    renderAs(MATT)
    const c = await card()
    expect(within(c).getByTestId('ready-You')).toHaveTextContent('Done')
    await userEvent.click(within(c).getByRole('button', { name: 'Not done yet' }))
    expect(wr.markNotDone).toHaveBeenCalledWith(supabase, MATT, '2026-11-01')
  })

  it('a failed "done" says so', async () => {
    wr.markDone.mockRejectedValue(new Error('offline'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderAs(MATT)
    await userEvent.click(within(await card()).getByRole('button', { name: /I’m done picking/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save that you're done. Try again.")
  })

  it('his own changes aren\'t shown back to him as news', async () => {
    setWeek({ meals: FULL_WEEK, ready: [{ user_id: MATT, done_at: '2026-11-02T10:00:00' }], changes: [CHANGE] })
    renderAs(MATT)
    const c = await card()
    expect(within(c).queryByText(/swapped/)).not.toBeInTheDocument()
  })
})

describe('live updates', () => {
  it('listens to this household\'s meals, nights, confirmation, sheet and notes', async () => {
    renderAs(HER)
    await card()
    expect(supabase.channel).toHaveBeenCalledWith(`prep-table-hh-${HER}`)
    for (const table of LIVE_TABLES) {
      expect(listeners).toContainEqual(expect.objectContaining({
        filter: { event: 'INSERT', schema: 'public', table, filter: `household_id=eq.hh-${HER}` },
      }))
      expect(listeners).toContainEqual(expect.objectContaining({ filter: { event: 'DELETE', schema: 'public', table } }))
    }
  })

  it('a change on the other phone reloads the week (one reload for a burst)', async () => {
    renderAs(HER)
    await card()
    expect(wr.loadReady).toHaveBeenCalledTimes(1)
    setWeek({ meals: FULL_WEEK, ready: [{ user_id: MATT, done_at: '2026-11-02T11:59:40' }] })
    act(() => {
      const fire = listeners.find((l) => l.filter.table === 'week_ready' && l.filter.event === 'INSERT').cb
      fire({}); fire({}); fire({})
    })
    expect(await screen.findByText('Done just now')).toBeInTheDocument()
    expect(wr.loadReady).toHaveBeenCalledTimes(2)
  })

  it('coming back to the app reloads the week (in case the phone slept through a change)', async () => {
    renderAs(HER)
    await card()
    setWeek({ meals: FULL_WEEK, ready: [{ user_id: MATT, done_at: '2026-11-02T11:59:40' }] })
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    expect(await screen.findByText('Done just now')).toBeInTheDocument()
  })

  it('stops listening when the Prep Table closes', async () => {
    const { unmount } = renderAs(HER)
    await card()
    unmount()
    expect(supabase.removeChannel).toHaveBeenCalledTimes(1)
  })
})

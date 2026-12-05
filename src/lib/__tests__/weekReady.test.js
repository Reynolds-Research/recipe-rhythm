import { describe, it, expect } from 'vitest'
import {
  afterConfirmText,
  changeText,
  clearChanges,
  loadChanges,
  loadReady,
  markDone,
  markNotDone,
  readyCard,
  timeAgo,
} from '../weekReady'

// Who's ready (design A). household.js is mocked globally (src/setupTests.js):
// household = `hh-<userId>`.

// A tiny Supabase fake (same as cookNights.test.js): records the chain,
// resolves to `result`.
function fakeSupabase(result = { data: [], error: null }) {
  const calls = []
  return {
    calls,
    from(table) {
      const call = { table, ops: [] }
      calls.push(call)
      const chain = new Proxy({}, {
        get(_t, op) {
          if (op === 'then') return (res, rej) => Promise.resolve(result).then(res, rej)
          return (...args) => { call.ops.push([op, ...args]); return chain }
        },
      })
      return chain
    },
  }
}

const HER = 'u-her'
const MATT = 'u-matt'
const MEMBERS = [{ user_id: HER, display_name: 'Sara' }, { user_id: MATT, display_name: 'Matt' }]
const WEEK = '2026-11-29' // Sun Nov 29 – Sat Dec 5
const NOW = new Date('2026-11-30T20:00:00Z')

describe('weekReady data helpers', () => {
  it('loadReady reads the household\'s sheet for one week', async () => {
    const sb = fakeSupabase({ data: [{ user_id: MATT, done_at: NOW.toISOString() }], error: null })
    expect(await loadReady(sb, HER, WEEK)).toHaveLength(1)
    expect(sb.calls[0].table).toBe('week_ready')
    expect(sb.calls[0].ops).toEqual(expect.arrayContaining([
      ['eq', 'household_id', `hh-${HER}`],
      ['eq', 'starts_on', WEEK],
    ]))
  })

  it('markDone saves your own row (one per person per week), stamped now', async () => {
    const sb = fakeSupabase({ data: null, error: null })
    await markDone(sb, MATT, WEEK, NOW)
    const upsert = sb.calls[0].ops.find(([op]) => op === 'upsert')
    expect(upsert[1]).toEqual({ household_id: `hh-${MATT}`, starts_on: WEEK, user_id: MATT, done_at: NOW.toISOString() })
    expect(upsert[2]).toEqual({ onConflict: 'household_id,starts_on,user_id' })
  })

  it('markNotDone deletes only your own row for that week', async () => {
    const sb = fakeSupabase({ data: null, error: null })
    await markNotDone(sb, MATT, WEEK)
    expect(sb.calls[0].ops).toEqual(expect.arrayContaining([
      ['delete'], ['eq', 'household_id', `hh-${MATT}`], ['eq', 'starts_on', WEEK], ['eq', 'user_id', MATT],
    ]))
  })

  it('loadChanges and clearChanges work on one week\'s notes', async () => {
    const sb = fakeSupabase({ data: [], error: null })
    await loadChanges(sb, HER, WEEK)
    await clearChanges(sb, HER, WEEK)
    expect(sb.calls.map((c) => c.table)).toEqual(['week_changes', 'week_changes'])
    expect(sb.calls[1].ops).toEqual(expect.arrayContaining([['delete'], ['eq', 'starts_on', WEEK]]))
  })

  it('a refused save throws, so the screen can say so', async () => {
    const sb = fakeSupabase({ data: null, error: new Error('denied') })
    await expect(markDone(sb, MATT, WEEK)).rejects.toThrow('denied')
  })
})

describe('labels', () => {
  it('timeAgo reads like the design', () => {
    expect(timeAgo('2026-11-30T19:59:40Z', NOW)).toBe('just now')
    expect(timeAgo('2026-11-30T19:58:00Z', NOW)).toBe('2 min ago')
    expect(timeAgo('2026-11-30T17:00:00Z', NOW)).toBe('3 hr ago')
  })

  const swap = { planned_on: '2026-12-03', user_id: MATT, before_meals: 'Shrimp fried rice', after_meals: 'Chicken curry' }

  it('changeText: swapped / added / removed, from her side', () => {
    expect(changeText(swap, MEMBERS, HER)).toBe('Thu: Matt swapped Shrimp fried rice for Chicken curry.')
    expect(changeText({ ...swap, before_meals: null }, MEMBERS, HER)).toBe('Thu: Matt added Chicken curry.')
    expect(changeText({ ...swap, after_meals: null }, MEMBERS, HER)).toBe('Thu: Matt removed Shrimp fried rice.')
  })

  it('afterConfirmText names who changed which day', () => {
    expect(afterConfirmText(swap, MEMBERS))
      .toBe('Matt changed Thu after you confirmed: Shrimp fried rice is now Chicken curry.')
  })
})

describe('readyCard — the "Who\'s ready" card', () => {
  // Sun–Thu shown; Tue and Thu handed to Matt by her.
  const dates = ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03']
  const nightsByDate = {
    '2026-12-01': { cooks_on: '2026-12-01', cook_id: MATT, user_id: HER },
    '2026-12-03': { cooks_on: '2026-12-03', cook_id: MATT, user_id: HER },
  }
  const meal = (d) => [{ id: d, planned_on: d, name: 'x' }]
  const mealsByDate = { '2026-11-29': meal('a'), '2026-11-30': meal('b'), '2026-12-01': meal('c') }
  const base = { members: MEMBERS, dates, nightsByDate, mealsByDate, now: NOW }

  it('her phone, both still picking: counts each person\'s nights; she waits on Matt', () => {
    const card = readyCard({ ...base, viewerId: HER })
    expect(card.show).toBe(true)
    expect(card.people.map((p) => [p.label, p.sub, p.status])).toEqual([
      ['You', '2 of 3 nights picked', 'picking'],
      ['Matt', '1 of 2 nights picked', 'picking'],
    ])
    expect(card.canMarkDone).toBe(false) // her "done" is Confirm
    expect(card.waitingOn).toBe('Matt')
  })

  it('his phone: she shows "Waiting on you", and he can say he\'s done', () => {
    const card = readyCard({ ...base, viewerId: MATT })
    expect(card.people[0]).toMatchObject({ label: 'You', status: 'picking' })
    expect(card.people[1]).toMatchObject({ label: 'Sara', status: 'waiting' })
    expect(card.canMarkDone).toBe(true)
    expect(card.waitingOn).toBeNull()
  })

  it('after he says done: "Done 2 min ago" on her phone, nobody to wait on', () => {
    const ready = [{ user_id: MATT, done_at: '2026-11-30T19:58:00Z' }]
    const card = readyCard({ ...base, viewerId: HER, ready })
    expect(card.people[1]).toMatchObject({ label: 'Matt', status: 'done', sub: 'Done 2 min ago' })
    expect(card.waitingOn).toBeNull()
    expect(card.othersDone).toEqual(['Matt'])
    // ...and on his phone she's back to "Picking"
    expect(readyCard({ ...base, viewerId: MATT, ready }).people[1].status).toBe('picking')
  })

  it('a change after done: "Done, then changed 1 night"', () => {
    const ready = [{ user_id: MATT, done_at: '2026-11-30T19:00:00Z' }]
    const changes = [{ planned_on: '2026-12-03', user_id: MATT, before_meals: 'A', after_meals: 'B' }]
    const card = readyCard({ ...base, viewerId: HER, ready, changes })
    expect(card.people[1]).toMatchObject({ status: 'done', sub: 'Done, then changed 1 night' })
  })

  it('hidden when nobody has a handed-over night (nothing to wait for)', () => {
    expect(readyCard({ ...base, nightsByDate: {}, viewerId: HER }).show).toBe(false)
  })

  it('hidden in a one-person household', () => {
    expect(readyCard({ ...base, members: [MEMBERS[0]], viewerId: HER }).show).toBe(false)
  })
})

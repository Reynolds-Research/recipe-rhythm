import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { suggestForDays } from '../weekSuggest'
import * as recommendations from '../recommendations'

const vault = [
  { id: 'v1', name: 'Green curry', cuisine_type: 'Thai', proteins: ['Chicken'] },
  { id: 'v2', name: 'Tacos', cuisine_type: 'Mexican', proteins: ['Beef'] },
  { id: 'v3', name: 'Gnocchi', cuisine_type: 'Italian', proteins: ['None'] },
  { id: 'v4', name: 'Salmon bowls', cuisine_type: 'Japanese', proteins: ['Fish'] },
]

describe('suggestForDays', () => {
  beforeEach(() => vi.spyOn(Math, 'random').mockReturnValue(0.5))
  afterEach(() => vi.restoreAllMocks())

  it('proposes one different cookbook recipe per empty day', () => {
    const out = suggestForDays({ dates: ['2026-11-04', '2026-11-05'], vault })
    expect(Object.keys(out)).toEqual(['2026-11-04', '2026-11-05'])
    expect(out['2026-11-04'].id).not.toBe(out['2026-11-05'].id)
    expect(out['2026-11-04'].source).toBe('vault')
  })

  it("never repeats a recipe already in the week", () => {
    const weekMeals = [
      { vault_id: 'v1', name: 'Green curry', planned_on: '2026-11-02' },
      { vault_id: 'v2', name: 'Tacos', planned_on: '2026-11-03' },
    ]
    const out = suggestForDays({ dates: ['2026-11-04', '2026-11-05', '2026-11-06'], vault, weekMeals })
    const ids = Object.values(out).map((r) => r.id)
    expect(ids).not.toContain('v1')
    expect(ids).not.toContain('v2')
  })

  it('skips recipes she dismissed or that are already proposed', () => {
    const out = suggestForDays({ dates: ['2026-11-04'], vault, skipIds: ['v1', 'v2', 'v3'] })
    expect(out['2026-11-04'].id).toBe('v4')
  })

  it('leaves a day out when there is nothing left to propose', () => {
    const out = suggestForDays({ dates: ['2026-11-04', '2026-11-05'], vault, skipIds: ['v1', 'v2', 'v3'] })
    expect(Object.keys(out)).toEqual(['2026-11-04'])
  })

  it('respects preferences as a hard filter', () => {
    const out = suggestForDays({
      dates: ['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07'],
      vault,
      preferences: { excluded_cuisines: ['Thai', 'Mexican'], dietary_restrictions: [], excluded_ingredients: [] },
    })
    const ids = Object.values(out).map((r) => r.id)
    expect(ids).not.toContain('v1')
    expect(ids).not.toContain('v2')
  })

  it('returns nothing with no days or an empty cookbook', () => {
    expect(suggestForDays({ dates: [], vault })).toEqual({})
    expect(suggestForDays({ dates: ['2026-11-04'], vault: [] })).toEqual({})
  })
})

// PRD-009 phase 1: planned dinners before the shown week count as eaten.
describe('suggestForDays — history from the plan', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-22T12:00:00'))
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
  })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

  const two = [{ id: 'a', name: 'Tacos' }, { id: 'b', name: 'Soup' }]

  it('does not suggest a dinner planned 3 days ago, ticked or not', () => {
    // Without history 'a' wins the tie, so this fails if history is ignored.
    expect(suggestForDays({ dates: ['2026-12-23'], vault: two })['2026-12-23'].id).toBe('a')
    const history = [{ vault_id: 'a', name: 'Tacos', planned_on: '2026-12-19' }]
    expect(suggestForDays({ dates: ['2026-12-23'], vault: two, history })['2026-12-23'].id).toBe('b')
  })

  // Reviewer, 2026-12-22: dates were compared as UTC midnight against "now
  // minus 7 days" with its time of day, so in the evening the oldest day of
  // the week dropped out early.
  it.each(['T00:30:00', 'T12:00:00', 'T23:30:00'])('counts the whole seventh day back, at %s', (time) => {
    vi.setSystemTime(new Date(`2026-12-26${time}`)) // local time, a Saturday
    for (const planned_on of ['2026-12-19', '2026-12-20']) {
      const history = [{ vault_id: 'a', name: 'Tacos', planned_on }]
      expect(suggestForDays({ dates: ['2026-12-28'], vault: two, history })['2026-12-28'].id).toBe('b')
    }
  })

  it('counts a dinner once when it is both logged and planned that day', () => {
    const spy = vi.spyOn(recommendations, 'getRecommendations')
    suggestForDays({
      dates: ['2026-12-23'],
      vault: two,
      recentMeals: [{ vault_id: 'a', name: 'Tacos', eaten_on: '2026-12-10' }],
      history: [
        { vault_id: 'a', name: 'Tacos', planned_on: '2026-12-10' },
        { vault_id: 'a', name: 'Tacos', planned_on: '2026-12-03' },
      ],
    })
    const [, logged, , , planned] = spy.mock.calls[0]
    expect(logged).toHaveLength(1)
    expect(planned.map((m) => m.scheduled_date)).toEqual(['2026-12-03'])
  })
})

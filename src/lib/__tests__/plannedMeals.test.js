import { describe, it, expect } from 'vitest'
import {
  addMeal,
  loadDidntGetTo,
  loadMaybeList,
  loadWeek,
  loadWeekDays,
  loadWeekMeals,
  moveMeal,
  keepsCookedTick,
  pickDidntGetTo,
  loadCalendarRange,
  loadUpcomingMeals,
  removeMeals,
  removeMeal,
  saveWeekDays,
  setCooked,
  setAddOn,
  cleanAddOn,
  mealLabel,
  loadPlannedHistory,
  lastCookedMap,
  MEAL_COLUMNS,
} from '../plannedMeals'

// ---------------------------------------------------------------------------
// Supabase fake — records every chain so a test can check the exact query:
//
//   .from(t).select(cols).eq(..).gte(..).lte(..).is(..).order(..)   (awaited)
//   .from(t).select(cols).eq(..).maybeSingle()
//   .from(t).insert(row).select(cols).single()
//   .from(t).update(patch).eq('id', id).select(cols).single()
//   .from(t).upsert(row, opts)                                     (awaited)
//   .from(t).delete().eq('id', id)                                 (awaited)
//
// Each chain resolves to responses[`${table}.${op}`] — or, when that's a
// list, the next item each time (for two selects on the same table).
// household.js is mocked globally (src/setupTests.js): household = `hh-<userId>`.
// ---------------------------------------------------------------------------
function makeSupabase(responses = {}) {
  const queues = Object.fromEntries(
    Object.entries(responses).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v]),
  )
  const client = {
    calls: [],
    from(table) {
      const call = { table, op: null, columns: null, payload: null, opts: null, filters: [], order: [], end: null }
      client.calls.push(call)
      const result = () => {
        const q = queues[`${table}.${call.op}`]
        const r = Array.isArray(q) ? q.shift() : q
        return Promise.resolve(r ?? { data: null, error: null })
      }
      const chain = {
        select(cols) { if (!call.op) call.op = 'select'; call.columns = cols; return chain },
        insert(row) { call.op = 'insert'; call.payload = row; return chain },
        update(patch) { call.op = 'update'; call.payload = patch; return chain },
        upsert(row, opts) { call.op = 'upsert'; call.payload = row; call.opts = opts; return chain },
        delete() { call.op = 'delete'; return chain },
        eq(c, v) { call.filters.push(['eq', c, v]); return chain },
        gte(c, v) { call.filters.push(['gte', c, v]); return chain },
        lte(c, v) { call.filters.push(['lte', c, v]); return chain },
        lt(c, v) { call.filters.push(['lt', c, v]); return chain },
        not(c, op, v) { call.filters.push(['not', c, op, v]); return chain },
        is(c, v) { call.filters.push(['is', c, v]); return chain },
        in(c, v) { call.filters.push(['in', c, v]); return chain },
        order(c, o) { call.order.push([c, o?.ascending !== false]); return chain },
        single() { call.end = 'single'; return result() },
        maybeSingle() { call.end = 'maybeSingle'; return result() },
        then(resolve, reject) { return result().then(resolve, reject) },
      }
      return chain
    },
  }
  return client
}

const USER = 'u1'
const HH = 'hh-u1'
const ok = (data) => ({ data, error: null })
const fail = (message) => ({ data: null, error: { message } })

const meal = (over = {}) => ({
  id: 'm1', household_id: HH, planned_on: '2026-11-02', position: 0, name: 'Tacos',
  vault_id: 'v1', is_wildcard: false, source_url: null, cooked: false, cooked_at: null,
  assigned_to: null, assigned_at: null, user_id: USER, ...over,
})

// ---------------------------------------------------------------------------
describe('loadWeekMeals', () => {
  it("asks for the household's meals Sunday–Saturday of that week, by day then position", async () => {
    const sb = makeSupabase({ 'planned_meals.select': ok([meal()]) })
    const rows = await loadWeekMeals(sb, USER, '2026-11-04')

    expect(rows).toEqual([meal()])
    const [c] = sb.calls
    expect(c.table).toBe('planned_meals')
    expect(c.filters).toEqual([
      ['eq', 'household_id', HH],
      ['gte', 'planned_on', '2026-11-01'],
      ['lte', 'planned_on', '2026-11-07'],
    ])
    expect(c.order).toEqual([['planned_on', true], ['position', true]])
  })

  it('returns [] for an empty week and throws on a database error', async () => {
    await expect(loadWeekMeals(makeSupabase(), USER, '2026-11-04')).resolves.toEqual([])
    const sb = makeSupabase({ 'planned_meals.select': fail('boom') })
    await expect(loadWeekMeals(sb, USER, '2026-11-04')).rejects.toMatchObject({ message: 'boom' })
  })
})

describe('loadWeekDays', () => {
  it("reads this week's own days and the usual days for the household", async () => {
    const sb = makeSupabase({
      'week_days.select': ok({ days: [5, 0, 1] }),
      'household_preferences.select': ok({ usual_days: [0, 1, 2, 3, 4] }),
    })
    const r = await loadWeekDays(sb, USER, '2026-11-04')

    expect(r).toEqual({ weekDays: [0, 1, 5], usualDays: [0, 1, 2, 3, 4] })
    const week = sb.calls.find((c) => c.table === 'week_days')
    expect(week.filters).toEqual([['eq', 'household_id', HH], ['eq', 'week_start', '2026-11-01']])
    expect(week.end).toBe('maybeSingle')
    const prefs = sb.calls.find((c) => c.table === 'household_preferences')
    expect(prefs.columns).toBe('usual_days')
    expect(prefs.filters).toEqual([['eq', 'household_id', HH]])
  })

  it('a week nobody changed → weekDays null; no preferences yet → Sun–Thu', async () => {
    const r = await loadWeekDays(makeSupabase(), USER, '2026-11-04')
    expect(r).toEqual({ weekDays: null, usualDays: [0, 1, 2, 3, 4] })
  })

  it('an emptied week stays empty (not "never changed")', async () => {
    const sb = makeSupabase({ 'week_days.select': ok({ days: [] }) })
    expect((await loadWeekDays(sb, USER, '2026-11-04')).weekDays).toEqual([])
  })
})

describe('loadWeek', () => {
  it('combines the meals and the days with the week bounds', async () => {
    const sb = makeSupabase({
      'planned_meals.select': ok([meal()]),
      'week_days.select': ok(null),
      'household_preferences.select': ok({ usual_days: [0, 1, 2, 3, 4, 5] }),
    })
    expect(await loadWeek(sb, USER, '2026-11-04')).toEqual({
      weekStart: '2026-11-01',
      weekEnd: '2026-11-07',
      meals: [meal()],
      weekDays: null,
      usualDays: [0, 1, 2, 3, 4, 5],
    })
  })
})

describe('saveWeekDays', () => {
  it('saves the week and makes its days the usual days', async () => {
    const sb = makeSupabase()
    const saved = await saveWeekDays(sb, USER, '2026-11-01', [5, 0, 1, 1])

    expect(saved).toEqual([0, 1, 5])
    const [week, prefs] = sb.calls
    expect(week.table).toBe('week_days')
    expect(week.op).toBe('upsert')
    expect(week.payload).toEqual({ household_id: HH, week_start: '2026-11-01', days: [0, 1, 5], user_id: USER })
    expect(week.opts).toEqual({ onConflict: 'household_id,week_start' })
    expect(prefs.table).toBe('household_preferences')
    expect(prefs.payload).toEqual({ household_id: HH, user_id: USER, usual_days: [0, 1, 5] })
    expect(prefs.opts).toEqual({ onConflict: 'household_id' })
  })

  it('an emptied (vacation) week leaves the usual days alone', async () => {
    const sb = makeSupabase()
    await saveWeekDays(sb, USER, '2026-11-01', [])
    expect(sb.calls.map((c) => c.table)).toEqual(['week_days'])
  })

  it('refuses a week start that is not a Sunday', async () => {
    await expect(saveWeekDays(makeSupabase(), USER, '2026-11-02', [0])).rejects.toThrow(/not a Sunday/)
  })

  it("stops before touching the usual days if the week didn't save", async () => {
    const sb = makeSupabase({ 'week_days.upsert': fail('denied') })
    await expect(saveWeekDays(sb, USER, '2026-11-01', [0])).rejects.toMatchObject({ message: 'denied' })
    expect(sb.calls).toHaveLength(1)
  })
})

describe('addMeal', () => {
  it('adds a meal on a day, stamped with the household and who added it', async () => {
    const sb = makeSupabase({ 'planned_meals.insert': ok(meal()) })
    const row = await addMeal(sb, USER, { plannedOn: '2026-11-02', name: '  Tacos ', vaultId: 'v1', position: 2 })

    expect(row).toEqual(meal())
    const [c] = sb.calls
    expect(c.op).toBe('insert')
    expect(c.payload).toEqual({
      household_id: HH, user_id: USER, planned_on: '2026-11-02', position: 2, name: 'Tacos',
      vault_id: 'v1', is_wildcard: false, source_url: null,
    })
    expect(c.end).toBe('single')
  })

  it('with no date it goes on the Maybe list', async () => {
    const sb = makeSupabase()
    await addMeal(sb, USER, { name: 'Pho' })
    expect(sb.calls[0].payload).toMatchObject({ planned_on: null, vault_id: null, name: 'Pho' })
  })

  it('refuses a blank name or a malformed date before calling the database', async () => {
    const sb = makeSupabase()
    await expect(addMeal(sb, USER, { name: '   ' })).rejects.toThrow(/needs a name/)
    await expect(addMeal(sb, USER, { name: 'Pho', plannedOn: '11/2' })).rejects.toThrow()
    expect(sb.calls).toHaveLength(0)
  })
})

describe('moveMeal', () => {
  it('moves a meal to another day (and position) by id', async () => {
    const sb = makeSupabase({ 'planned_meals.update': ok(meal({ planned_on: '2026-11-05', position: 1 })) })
    await moveMeal(sb, 'm1', { plannedOn: '2026-11-05', position: 1 })

    const [c] = sb.calls
    expect(c.payload).toEqual({ planned_on: '2026-11-05', position: 1 })
    expect(c.filters).toEqual([['eq', 'id', 'm1']])
  })

  it('moving to Maybe clears the date and "cooked"', async () => {
    const sb = makeSupabase()
    await moveMeal(sb, 'm1', { plannedOn: null })
    expect(sb.calls[0].payload).toEqual({ planned_on: null, cooked: false, cooked_at: null })
  })

  it('reorder only touches position', async () => {
    const sb = makeSupabase()
    await moveMeal(sb, 'm1', { position: 3 })
    expect(sb.calls[0].payload).toEqual({ position: 3 })
  })

  it('refuses a move with nothing to change', async () => {
    await expect(moveMeal(makeSupabase(), 'm1', {})).rejects.toThrow(/plannedOn and\/or position/)
  })
})

describe('moveMeal and the cooked tick', () => {
  it('cooked: false clears the tick and its time', async () => {
    const sb = makeSupabase()
    await moveMeal(sb, 'm1', { plannedOn: '2026-11-05', position: 0, cooked: false })
    expect(sb.calls[0].payload).toEqual({ planned_on: '2026-11-05', position: 0, cooked: false, cooked_at: null })
  })

  it('cooked: true with cookedAt puts the tick back exactly (undo)', async () => {
    const sb = makeSupabase()
    await moveMeal(sb, 'm1', { plannedOn: '2026-11-01', position: 0, cooked: true, cookedAt: '2026-11-01T03:00:00.000Z' })
    expect(sb.calls[0].payload).toMatchObject({ cooked: true, cooked_at: '2026-11-01T03:00:00.000Z' })
  })

  it('leaving cooked out keeps the tick as it is', async () => {
    const sb = makeSupabase()
    await moveMeal(sb, 'm1', { plannedOn: '2026-11-01', position: 0 })
    expect(sb.calls[0].payload).toEqual({ planned_on: '2026-11-01', position: 0 })
  })
})

describe('keepsCookedTick (Matt, 2026-11-04)', () => {
  const TODAY = '2026-11-04'
  const cooked = { cooked: true }
  const notCooked = { cooked: false }

  it('moved into the future → loses the tick, even swapped with a cooked meal', () => {
    expect(keepsCookedTick(cooked, '2026-11-05', cooked, TODAY)).toBe(false)
  })

  it('plain move (no swap) → loses the tick, even to a past day', () => {
    expect(keepsCookedTick(cooked, '2026-11-02', null, TODAY)).toBe(false)
  })

  it('swapped with another cooked meal, today or in the past → keeps it', () => {
    expect(keepsCookedTick(cooked, '2026-11-02', cooked, TODAY)).toBe(true)
    expect(keepsCookedTick(cooked, TODAY, cooked, TODAY)).toBe(true)
  })

  it('swapped with an uncooked meal → loses it', () => {
    expect(keepsCookedTick(cooked, '2026-11-02', notCooked, TODAY)).toBe(false)
  })

  it('reordered on its own day → keeps it (same night)', () => {
    expect(keepsCookedTick({ cooked: true, planned_on: '2026-11-02' }, '2026-11-02', notCooked, TODAY)).toBe(true)
  })

  it('never gains a tick by moving', () => {
    expect(keepsCookedTick(notCooked, '2026-11-02', cooked, TODAY)).toBe(false)
  })
})

describe('removeMeal / setCooked', () => {
  it('removes by id', async () => {
    const sb = makeSupabase()
    await removeMeal(sb, 'm1')
    expect(sb.calls[0]).toMatchObject({ table: 'planned_meals', op: 'delete', filters: [['eq', 'id', 'm1']] })
  })

  it('surfaces a failed remove', async () => {
    const sb = makeSupabase({ 'planned_meals.delete': fail('nope') })
    await expect(removeMeal(sb, 'm1')).rejects.toMatchObject({ message: 'nope' })
  })

  it('ticks cooked with a timestamp, and unticking clears it', async () => {
    const now = new Date('2026-11-02T03:00:00Z')
    const sb = makeSupabase()
    await setCooked(sb, 'm1', true, now)
    await setCooked(sb, 'm1', false, now)
    expect(sb.calls[0].payload).toEqual({ cooked: true, cooked_at: '2026-11-02T03:00:00.000Z' })
    expect(sb.calls[1].payload).toEqual({ cooked: false, cooked_at: null })
    expect(sb.calls[0].filters).toEqual([['eq', 'id', 'm1']])
  })
})

// ---- Meal shapes (2026-11-14): an add-on is plain text on ONE planned meal ----
describe('add-ons', () => {
  it('setAddOn writes only add_on: the recipe link (vault_id) and the name are untouched, nothing touches the cookbook', async () => {
    const sb = makeSupabase({ 'planned_meals.update': ok({ id: 'm1', name: 'Penne alla Vodka', vault_id: 'v2', add_on: 'shrimp' }) })
    const row = await setAddOn(sb, 'm1', '  shrimp ')
    expect(sb.calls).toHaveLength(1)
    const [call] = sb.calls
    expect(call.table).toBe('planned_meals')
    expect(call.op).toBe('update')
    expect(call.payload).toEqual({ add_on: 'shrimp' }) // no vault_id, no name
    expect(call.filters).toEqual([['eq', 'id', 'm1']])
    expect(row.vault_id).toBe('v2')
    expect(sb.calls.some((c) => c.table === 'vault')).toBe(false)
  })

  it('an empty add-on clears it (saved as null, which the database rule expects)', async () => {
    const sb = makeSupabase({ 'planned_meals.update': ok({ id: 'm1', add_on: null }) })
    await setAddOn(sb, 'm1', '   ')
    expect(sb.calls[0].payload).toEqual({ add_on: null })
  })

  it('cleanAddOn: tidies spaces, drops a leading "+" / "with", caps at 80, blank → null', () => {
    expect(cleanAddOn('shrimp')).toBe('shrimp')
    expect(cleanAddOn('  garlic   bread ')).toBe('garlic bread')
    expect(cleanAddOn('+ shrimp')).toBe('shrimp')
    expect(cleanAddOn('with shrimp')).toBe('shrimp')
    expect(cleanAddOn('& a salad')).toBe('a salad')
    expect(cleanAddOn('and garlic bread')).toBe('garlic bread')
    expect(cleanAddOn('Andouille sausage')).toBe('Andouille sausage') // "and" only as a whole word
    expect(cleanAddOn('1 lb shrimp')).toBe('1 lb shrimp')
    expect(cleanAddOn('withered greens')).toBe('withered greens') // "with" only as a whole word
    expect(cleanAddOn('')).toBeNull()
    expect(cleanAddOn('+')).toBeNull()
    expect(cleanAddOn(null)).toBeNull()
    expect(cleanAddOn('x'.repeat(100))).toHaveLength(80)
  })

  it('mealLabel shows "Recipe + add-on", or just the name', () => {
    expect(mealLabel({ name: 'Penne alla Vodka', add_on: 'shrimp' })).toBe('Penne alla Vodka + shrimp')
    expect(mealLabel({ name: 'Chicken Enchiladas', add_on: null })).toBe('Chicken Enchiladas')
    expect(mealLabel(null)).toBe('')
  })

  it('every meal read for the Prep Table includes add_on', () => {
    expect(MEAL_COLUMNS.split(',').map((c) => c.trim())).toContain('add_on')
  })
})

describe('loadMaybeList', () => {
  it("asks for the household's meals with no date", async () => {
    const sb = makeSupabase({ 'planned_meals.select': ok([meal({ planned_on: null })]) })
    const rows = await loadMaybeList(sb, USER)

    expect(rows).toHaveLength(1)
    const [c] = sb.calls
    expect(c.filters).toEqual([['eq', 'household_id', HH], ['is', 'planned_on', null]])
    expect(c.order).toEqual([['position', true], ['created_at', true]])
  })
})

describe('"Didn\'t get to these"', () => {
  it('queries uncooked meals from the 14 days before today, and what is planned from today on', async () => {
    const sb = makeSupabase({
      'planned_meals.select': [ok([meal({ planned_on: '2026-10-29' })]), ok([])],
    })
    const rows = await loadDidntGetTo(sb, USER, '2026-11-02')

    expect(rows.map((r) => r.planned_on)).toEqual(['2026-10-29'])
    const [past, upcoming] = sb.calls
    expect(past.filters).toEqual([
      ['eq', 'household_id', HH],
      ['eq', 'cooked', false],
      ['gte', 'planned_on', '2026-10-19'],
      ['lte', 'planned_on', '2026-11-01'],
    ])
    expect(upcoming.filters).toEqual([['eq', 'household_id', HH], ['gte', 'planned_on', '2026-11-02']])
  })

  it('surfaces a database error', async () => {
    const sb = makeSupabase({ 'planned_meals.select': [fail('down'), ok([])] })
    await expect(loadDidntGetTo(sb, USER, '2026-11-02')).rejects.toMatchObject({ message: 'down' })
  })

  describe('pickDidntGetTo (the tray rule)', () => {
    const past = [
      meal({ id: 'a', planned_on: '2026-10-27', name: 'Tacos', vault_id: 'v1' }),
      meal({ id: 'b', planned_on: '2026-10-30', name: 'Tacos', vault_id: 'v1' }),
      meal({ id: 'c', planned_on: '2026-10-28', name: 'Pho ', vault_id: null }),
      meal({ id: 'd', planned_on: '2026-10-29', name: 'Curry', vault_id: 'v3' }),
    ]

    it('newest first, one per recipe', () => {
      expect(pickDidntGetTo(past, []).map((m) => m.id)).toEqual(['b', 'd', 'c'])
    })

    it('drops what is already planned again (same recipe, or same name for one-offs)', () => {
      const upcoming = [{ name: 'Green curry', vault_id: 'v3' }, { name: 'pho', vault_id: null }]
      expect(pickDidntGetTo(past, upcoming).map((m) => m.id)).toEqual(['b'])
    })

    it('empty in, empty out', () => {
      expect(pickDidntGetTo()).toEqual([])
    })

    it('leaves out nights off, but keeps a dish that only sounds like one', () => {
      const past = [
        { id: 'a', planned_on: '2026-12-23', name: 'Leftovers', vault_id: null },
        { id: 'b', planned_on: '2026-12-22', name: 'Eating out', vault_id: null },
        { id: 'c', planned_on: '2026-12-21', name: 'Leftover Turkey Pot Pie', vault_id: null },
        { id: 'd', planned_on: '2026-12-20', name: 'Takeout', vault_id: 'v1' },
      ]
      expect(pickDidntGetTo(past, []).map((m) => m.id)).toEqual(['c', 'd'])
    })
  })
})

// ---------------------------------------------------------------------------
// PRD-008 2c: the Calendar tab and Preferences read planned_meals
// ---------------------------------------------------------------------------
describe('loadCalendarRange', () => {
  it('reads dated meals in the window and every confirmed week that touches it', async () => {
    const sb = makeSupabase({
      'planned_meals.select': ok([{ id: 'm1', planned_on: '2026-11-03', position: 0, name: 'Shrimp Tacos', cooked: true }]),
      'week_confirmations.select': ok([{ id: 'c1', starts_on: '2026-11-01', ends_on: '2026-11-07' }]),
    })
    const out = await loadCalendarRange(sb, USER, '2026-10-01', '2026-12-31')
    expect(out.meals).toHaveLength(1)
    expect(out.confirmations).toEqual([{ id: 'c1', starts_on: '2026-11-01', ends_on: '2026-11-07' }])
    expect(sb.calls.find((c) => c.table === 'planned_meals').columns).toMatch(/\badd_on\b/)

    const meals = sb.calls.find((c) => c.table === 'planned_meals')
    expect(meals.filters).toEqual([
      ['eq', 'household_id', HH], ['gte', 'planned_on', '2026-10-01'], ['lte', 'planned_on', '2026-12-31'],
    ])
    expect(meals.order).toEqual([['planned_on', true], ['position', true]])
    // Overlap, not containment: a week that starts before the window still counts.
    const confs = sb.calls.find((c) => c.table === 'week_confirmations')
    expect(confs.filters).toEqual([
      ['eq', 'household_id', HH], ['lte', 'starts_on', '2026-12-31'], ['gte', 'ends_on', '2026-10-01'],
    ])
  })

  it('a failed read is thrown (the calendar soft-fails it)', async () => {
    const sb = makeSupabase({ 'planned_meals.select': fail('offline'), 'week_confirmations.select': ok([]) })
    await expect(loadCalendarRange(sb, USER, '2026-10-01', '2026-12-31')).rejects.toMatchObject({ message: 'offline' })
  })
})

// PRD-009 phase 1: a planned dinner in the past counts as eaten, ticked or not.
describe('loadPlannedHistory', () => {
  it("asks for the household's planned recipes in the window, newest first", async () => {
    const rows = [{ vault_id: 'v1', name: 'Tacos', planned_on: '2026-12-19' }]
    const sb = makeSupabase({ 'planned_meals.select': ok(rows) })
    await expect(loadPlannedHistory(sb, USER, { from: '2026-09-21', before: '2026-12-20' })).resolves.toEqual(rows)
    const [c] = sb.calls
    expect(c.table).toBe('planned_meals')
    // No filter on `cooked`: nobody ticks it reliably.
    expect(c.filters).toEqual([
      ['eq', 'household_id', HH],
      ['not', 'vault_id', 'is', null],
      ['lt', 'planned_on', '2026-12-20'],
      ['gte', 'planned_on', '2026-09-21'],
    ])
    expect(c.order).toEqual([['planned_on', false]])
  })

  it('has no lower limit without `from`, and returns [] for no rows', async () => {
    const sb = makeSupabase()
    await expect(loadPlannedHistory(sb, USER, { before: '2026-12-20' })).resolves.toEqual([])
    expect(sb.calls[0].filters.some(([op]) => op === 'gte')).toBe(false)
  })

  it('throws when the read fails', async () => {
    const sb = makeSupabase({ 'planned_meals.select': fail('offline') })
    await expect(loadPlannedHistory(sb, USER, { before: '2026-12-20' })).rejects.toEqual({ message: 'offline' })
  })
})

describe('lastCookedMap', () => {
  it('takes the later of the log and the plan, whatever the row order', () => {
    const m = lastCookedMap(
      [{ vault_id: 'a', eaten_on: '2026-11-02' }, { vault_id: 'c', eaten_on: '2026-12-15' }],
      [
        { vault_id: 'a', planned_on: '2026-12-01' },
        { vault_id: 'a', planned_on: '2026-12-10' },
        { vault_id: 'b', planned_on: '2026-12-01' },
        { vault_id: 'c', planned_on: '2026-12-03' },
      ],
    )
    expect(Object.fromEntries(m)).toEqual({ a: '2026-12-10', b: '2026-12-01', c: '2026-12-15' })
  })

  it('skips rows with no recipe', () => {
    expect(lastCookedMap([{ vault_id: null, eaten_on: '2026-12-01' }], []).size).toBe(0)
  })
})

describe('loadUpcomingMeals', () => {
  it('asks for uncooked meals dated today or later — so no Maybes and no past meals', async () => {
    const sb = makeSupabase({ 'planned_meals.select': ok([]) })
    await loadUpcomingMeals(sb, USER, '2026-11-06')
    const q = sb.calls[0]
    expect(q.filters).toEqual([
      ['eq', 'household_id', HH], ['eq', 'cooked', false], ['gte', 'planned_on', '2026-11-06'],
    ])
    // A Maybe has planned_on NULL, which `planned_on >= today` never matches.
    expect(q.columns).toMatch(/vault:vault_id \(cuisine_type.*dietary_tags\)/)
  })

  it("flattens the recipe's tags onto each meal (object or one-item array)", async () => {
    const sb = makeSupabase({
      'planned_meals.select': ok([
        { id: 'm1', planned_on: '2026-11-09', name: 'Pork chops', vault_id: 'v1', vault: { proteins: ['pork'], dietary_tags: [] } },
        { id: 'm2', planned_on: '2026-11-10', name: 'Pizza out', vault_id: null, vault: null },
        { id: 'm3', planned_on: '2026-11-11', name: 'Curry', vault_id: 'v3', vault: [{ cuisine_type: 'Indian' }] },
      ]),
    })
    const out = await loadUpcomingMeals(sb, USER, '2026-11-06')
    expect(out[0]).toMatchObject({ id: 'm1', name: 'Pork chops', proteins: ['pork'], cuisine_type: null })
    expect(out[1]).toMatchObject({ id: 'm2', vault_id: null, proteins: null })
    expect(out[2]).toMatchObject({ id: 'm3', cuisine_type: 'Indian' })
  })
})

describe('removeMeals', () => {
  it('deletes exactly those meals', async () => {
    const sb = makeSupabase({ 'planned_meals.delete': ok(null) })
    await removeMeals(sb, ['m1', 'm2'])
    expect(sb.calls[0].op).toBe('delete')
    expect(sb.calls[0].filters).toEqual([['in', 'id', ['m1', 'm2']]])
  })

  it('nothing to remove: no call', async () => {
    const sb = makeSupabase()
    await removeMeals(sb, [])
    expect(sb.calls).toEqual([])
  })
})

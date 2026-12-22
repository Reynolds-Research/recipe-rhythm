import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useVault } from '../useVault'
import { supabase } from '../../../lib/supabase'

// PRD-009 phase 1: "Last cooked" counts a past planned dinner (ticked or not)
// as well as the old meal log, and never today's or a future dinner.

vi.mock('../../../lib/supabase', () => ({ supabase: { from: vi.fn() } }))
vi.mock('../../../lib/household', () => ({ getHouseholdId: vi.fn(async () => 'hh-1') }))
vi.mock('../../../lib/vaultOptions', () => ({
  fetchVaultOptions: vi.fn(async () => ({})),
  addVaultOption: vi.fn(),
  migrateLocalStorageExtras: vi.fn(async () => ({ migrated: 0 })),
}))

let tables
/** A chain that answers from `tables`, applying the planned_on "before" limit. */
function chain(table) {
  let before = null
  const c = {
    then: (resolve, reject) => {
      const r = tables[table]
      const data = r.data && before ? r.data.filter((row) => row.planned_on < before) : r.data
      return Promise.resolve({ ...r, data }).then(resolve, reject)
    },
  }
  for (const m of ['select', 'eq', 'is', 'not', 'gte', 'order']) c[m] = () => c
  c.lt = (_col, v) => { before = v; return c }
  return c
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-22T12:00:00'))
  tables = {
    vault: { data: ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id })), error: null },
    meals: { data: [{ vault_id: 'a', eaten_on: '2026-11-02' }, { vault_id: 'd', eaten_on: '2026-11-01' }], error: null },
    planned_meals: {
      data: [
        { vault_id: 'a', planned_on: '2026-12-20' },
        { vault_id: 'b', planned_on: '2026-12-22' },
        { vault_id: 'c', planned_on: '2026-12-24' },
      ],
      error: null,
    },
  }
  supabase.from.mockImplementation(chain)
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

const lastCooked = async () => {
  const { result } = renderHook(() => useVault('user-1'))
  await waitFor(() => expect(result.current.loading).toBe(false))
  return Object.fromEntries(result.current.recipes.map((r) => [r.id, r.last_cooked_on]))
}

describe('useVault — last cooked', () => {
  it('uses past planned dinners and the log; not today or later', async () => {
    expect(await lastCooked()).toEqual({ a: '2026-12-20', b: null, c: null, d: '2026-11-01' })
  })

  it('falls back to the log when the plan cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    tables.planned_meals = { data: null, error: { message: 'offline' } }
    expect(await lastCooked()).toEqual({ a: '2026-11-02', b: null, c: null, d: '2026-11-01' })
  })
})

/**
 * A small STATEFUL fake of Supabase's REST API (PostgREST) for Playwright.
 *
 * The other E2E specs answer each request with a canned response, which can't
 * follow a plan across several days: the app writes a plan, then reads it back
 * tomorrow. This fake keeps tables in memory, so writes are visible to later
 * reads — including after page reloads — and it enforces the one database rule
 * the planner depends on: two meal_plans in the same household may not overlap
 * (the real `meal_plans_no_period_overlap` EXCLUDE constraint → error 23P01).
 *
 * Households (PRD-008): the signed-in user belongs to HOUSEHOLD. Like the real
 * database, every kitchen row gets household_id = the caller's household when
 * an insert leaves it out (the column default), and seed rows without one are
 * put in HOUSEHOLD.
 *
 * The new Prep Table's tables (PRD-008 2c) are here too: planned_meals,
 * week_confirmations and week_days, with the database's "changed since
 * confirmed" trigger (a meal added, moved or removed inside a confirmed week
 * stamps that week's changed_at). Phase 3: cook_nights (whose night a date is).
 *
 * "Who's ready": week_ready (who said "I'm done picking") works like any other
 * table. week_changes is always empty: the real database writes those notes
 * itself when someone who said they're done changes a meal, and this fake
 * doesn't copy that trigger. Such a change is refused with an error in the log
 * (see refuseChangeAfterDone) until the trigger is added here.
 *
 * Two accounts (phase 3c): pass the first install's result as `db` and a
 * different `user` (e.g. MATT) to a second page, and both pages share one
 * database, each signed in as its own person — like two phones on one
 * household. `members` seeds household_members (default: just the user).
 *
 * It only understands the query shapes this app sends (eq/neq/gt/gte/lt/lte, ilike,
 * is.null, not.is.null, in.(), order, limit, single/maybeSingle, insert,
 * upsert, update, delete). Anything else fails loudly (HTTP 500 + a log entry)
 * so a test can't quietly pass against a wrong fake.
 */

import { randomUUID } from 'node:crypto'

// Both have said yes to the AI question; e2e/friends-ready.spec.js covers being asked.
const USER = { id: 'test-user', email: 'test@example.com', user_metadata: { ai_allowed: true } }
/** A second account in the same household (two-phone tests). */
export const MATT = { id: 'matt-user', email: 'matt@example.com', user_metadata: { ai_allowed: true } }
export const HER = USER
export const HOUSEHOLD = 'test-household'
const KITCHEN = ['vault', 'meals', 'meal_plans', 'meal_plan_items', 'household_preferences',
  'plan_drafts', 'grocery_lists', 'vault_options', 'planned_meals', 'week_confirmations', 'week_days',
  'cook_nights', 'week_ready', 'week_changes']

export function ymd(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysYmd(isoYmd, n) {
  const [y, m, d] = isoYmd.split('-').map(Number)
  return ymd(new Date(y, m - 1, d + n))
}

// --- PostgREST filter parsing ----------------------------------------------

function parseValue(raw) {
  if (raw === 'null') return null
  if (raw === 'true') return true
  if (raw === 'false') return false
  return raw
}

function makeFilter(col, expr) {
  let negate = false
  if (expr.startsWith('not.')) {
    negate = true
    expr = expr.slice(4)
  }
  const dot = expr.indexOf('.')
  const op = expr.slice(0, dot)
  const raw = expr.slice(dot + 1)
  const present = (v) => v !== null && v !== undefined
  let test
  switch (op) {
    case 'eq': test = (v) => v === parseValue(raw) || String(v) === raw; break
    case 'neq': test = (v) => !(v === parseValue(raw) || String(v) === raw); break
    case 'gt': test = (v) => present(v) && String(v) > raw; break
    case 'gte': test = (v) => present(v) && String(v) >= raw; break
    case 'lt': test = (v) => present(v) && String(v) < raw; break
    case 'lte': test = (v) => present(v) && String(v) <= raw; break
    // No wildcards: the app only uses ilike as "same name, any case".
    case 'ilike': test = (v) => present(v) && String(v).toLowerCase() === raw.toLowerCase(); break
    case 'is': {
      const want = parseValue(raw)
      test = (v) => (want === null ? !present(v) : v === want)
      break
    }
    case 'in': {
      const list = raw.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, ''))
      test = (v) => list.includes(String(v))
      break
    }
    default:
      throw new Error(`unsupported filter operator "${op}" on ${col}`)
  }
  return (row) => (negate ? !test(row[col]) : test(row[col]))
}

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'])

function parseQuery(url) {
  const filters = []
  let order = []
  let limit = null
  let onConflict = null
  for (const [key, value] of url.searchParams.entries()) {
    if (key === 'order') {
      order = value.split(',').map((part) => {
        const [col, dir = 'asc', nulls] = part.split('.')
        const desc = dir === 'desc'
        // Postgres default: NULLS LAST for ASC, NULLS FIRST for DESC.
        return { col, desc, nullsFirst: nulls ? nulls === 'nullsfirst' : desc }
      })
    } else if (key === 'limit') {
      limit = Number(value)
    } else if (key === 'on_conflict') {
      onConflict = value.split(',')
    } else if (key === 'or' || key === 'and') {
      throw new Error(`"${key}" filters are not supported`)
    } else if (!RESERVED.has(key)) {
      filters.push(makeFilter(key, value))
    }
  }
  return { filters, order, limit, onConflict }
}

function applyOrder(rows, order) {
  if (!order.length) return rows
  return [...rows].sort((a, b) => {
    for (const { col, desc, nullsFirst } of order) {
      const av = a[col]
      const bv = b[col]
      const aNull = av === null || av === undefined
      const bNull = bv === null || bv === undefined
      if (aNull || bNull) {
        if (aNull && bNull) continue
        return aNull === nullsFirst ? -1 : 1
      }
      if (av === bv) continue
      const c = String(av) < String(bv) ? -1 : 1
      return desc ? -c : c
    }
    return 0
  })
}

// --- The fake --------------------------------------------------------------

export async function installFakeSupabase(page, { now, seed = {}, db = null, user = USER, members = null } = {}) {
  // A second page joins the first one's database (same tables, same log).
  if (db) return attach(page, { ...db, user })
  const tables = {
    vault: [],
    meals: [],
    meal_plans: [],
    meal_plan_items: [],
    household_preferences: [],
    plan_drafts: [],
    grocery_lists: [],
    grocery_list_items: [],
    vault_options: [],
    planned_meals: [],
    week_confirmations: [],
    week_days: [],
    cook_nights: [],
    week_ready: [],
    week_changes: [],
    households: [{ id: HOUSEHOLD, name: 'Our kitchen', look: 'for-my-wife' }],
    ...structuredClone(seed),
    household_members: (members ?? [{ user_id: user.id }]).map((m) => ({ household_id: HOUSEHOLD, display_name: null, ...m })),
  }
  for (const t of KITCHEN) {
    for (const row of tables[t]) row.household_id ??= HOUSEHOLD
  }
  const log = [] // every write and every fake error, for debugging a run
  return attach(page, { tables, log, now, user })
}

/** Serve one page from a database (`tables` + `log`), signed in as `user`. */
async function attach(page, { tables, log, now, user }) {

  const defaults = {
    meal_plans: () => ({
      id: randomUUID(), user_id: user.id, served_at: now().toISOString(),
      finalized_at: null, served_feedback: null, days: null, items: null, week_label: null,
      created_at: now().toISOString(),
    }),
    meal_plan_items: () => ({
      id: randomUUID(), user_id: user.id, position: 0, vault_id: null, is_wildcard: false,
      source_url: null, cooked: false, cooked_at: null, is_shortlisted: false,
      created_at: now().toISOString(),
    }),
    planned_meals: () => ({
      id: randomUUID(), user_id: user.id, planned_on: null, position: 0, vault_id: null,
      is_wildcard: false, source_url: null, cooked: false, cooked_at: null,
      assigned_to: null, assigned_at: null,
      created_at: now().toISOString(), updated_at: now().toISOString(),
    }),
    week_confirmations: () => ({
      id: randomUUID(), user_id: user.id, confirmed_at: now().toISOString(), changed_at: null,
      grocery_list_id: null, created_at: now().toISOString(), updated_at: now().toISOString(),
    }),
    grocery_lists: () => ({ id: randomUUID(), user_id: user.id, share_token: null, created_at: now().toISOString() }),
    grocery_list_items: () => ({ id: randomUUID(), is_bought: false, created_at: now().toISOString() }),
  }

  // The "changed since confirmed" trigger (rr_mark_week_changed): any meal
  // write touching a date inside a confirmed week stamps that week.
  function markWeekChanged(...dates) {
    for (const w of tables.week_confirmations) {
      if (dates.some((d) => d && d >= w.starts_on && d <= w.ends_on)) w.changed_at = now().toISOString()
    }
  }

  // The real database writes a week_changes note here (rr_week_change_before /
  // _after). Not copied, so say so instead of letting a test see no note.
  function refuseChangeAfterDone(...dates) {
    for (const r of tables.week_ready) {
      if (r.user_id === user.id && dates.some((d) => d && d >= r.starts_on && d <= addDaysYmd(r.starts_on, 6))) {
        throw new Error('a meal changed after "I\'m done picking": week_changes notes are not supported')
      }
    }
  }

  function overlapViolation(candidate) {
    if (!candidate.period_start || !candidate.period_end) return false
    return tables.meal_plans.some(
      (p) =>
        p.id !== candidate.id &&
        p.household_id === candidate.household_id &&
        p.period_start && p.period_end &&
        candidate.period_start <= p.period_end &&
        p.period_start <= candidate.period_end,
    )
  }

  // current_leftovers view: uncooked, scheduled items from FINALIZED periods
  // that ended within the last 14 days (mirrors the SQL view's intent).
  function currentLeftovers() {
    const today = ymd(now())
    const cutoff = addDaysYmd(today, -14)
    return tables.meal_plan_items
      .filter((i) => !i.cooked && !i.is_shortlisted && i.scheduled_date)
      .map((i) => ({ i, p: tables.meal_plans.find((p) => p.id === i.meal_plan_id) }))
      .filter(({ p }) => p && p.finalized_at && p.period_end && p.period_end < today && p.period_end >= cutoff)
      .map(({ i, p }) => ({
        ...i,
        source_period_start: p.period_start,
        source_period_end: p.period_end,
        source_finalized_at: p.finalized_at,
      }))
  }

  // One level of embedding, the shape the grocery list reads:
  // planned_meals?select=name,vault_id,vault(cols) → each row gets `vault`
  // (the row its vault_id points at, or null), like PostgREST's join.
  function embed(rows, select) {
    for (const [, table] of (select ?? '').matchAll(/(?:^|,)\s*(\w+)\(/g)) {
      if (!tables[table]) throw new Error(`unknown embedded table "${table}"`)
      for (const row of rows) {
        const id = row[`${table}_id`]
        row[table] = id ? { ...(tables[table].find((r) => r.id === id) ?? null) } : null
        if (row[table] && !Object.keys(row[table]).length) row[table] = null
      }
    }
    return rows
  }

  const json = (route, status, body) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      body: body === undefined ? '' : JSON.stringify(body),
    })

  const pgError = (route, status, code, message) =>
    json(route, status, { code, message, details: null, hint: null })

  const overlapError = (route) =>
    pgError(route, 409, '23P01',
      'conflicting key value violates exclusion constraint "meal_plans_no_period_overlap"')

  await page.route('**/rest/v1/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const name = url.pathname.split('/rest/v1/')[1]
    const method = req.method()
    const headers = await req.allHeaders()
    const wantsObject = (headers.accept || '').includes('vnd.pgrst.object')
    const prefer = headers.prefer || ''
    const returnRows = prefer.includes('return=representation')

    try {
      if (name.startsWith('rpc/')) return json(route, 200, [])

      const source = name === 'current_leftovers' ? currentLeftovers() : tables[name]
      if (!source) throw new Error(`unknown table "${name}"`)
      const { filters, order, limit, onConflict } = parseQuery(url)
      const matches = (row) => filters.every((f) => f(row))

      const respond = (rows, status = 200) => {
        if (wantsObject) {
          if (rows.length !== 1) {
            return pgError(route, 406, 'PGRST116', 'JSON object requested, multiple (or no) rows returned')
          }
          return json(route, status, rows[0])
        }
        return json(route, status, rows)
      }
      const copy = (rows) => rows.map((r) => ({ ...r }))

      if (method === 'GET' || method === 'HEAD') {
        let rows = applyOrder(source.filter(matches), order)
        if (limit !== null) rows = rows.slice(0, limit)
        return respond(embed(copy(rows), url.searchParams.get('select')))
      }

      if (method === 'POST') {
        const body = JSON.parse(req.postData() || '{}')
        const incoming = Array.isArray(body) ? body : [body]
        const upsert = prefer.includes('resolution=merge-duplicates')
        const written = []
        for (const raw of incoming) {
          if (upsert && onConflict) {
            const existing = tables[name].find((r) => onConflict.every((c) => r[c] === raw[c]))
            if (existing) {
              Object.assign(existing, raw)
              written.push(existing)
              continue
            }
          }
          const row = { ...(defaults[name]?.() ?? {}), ...raw }
          if (KITCHEN.includes(name)) row.household_id ??= HOUSEHOLD // column default
          if (name === 'meal_plans' && overlapViolation(row)) {
            log.push({ at: ymd(now()), method, name, rejected: 'overlap', period: [row.period_start, row.period_end] })
            return overlapError(route)
          }
          if (name === 'planned_meals') refuseChangeAfterDone(row.planned_on)
          tables[name].push(row)
          written.push(row)
          if (name === 'planned_meals') markWeekChanged(row.planned_on)
        }
        log.push({ at: ymd(now()), method, name, rows: written.length })
        return returnRows ? respond(copy(written), 201) : json(route, 201, undefined)
      }

      if (method === 'PATCH') {
        const patch = JSON.parse(req.postData() || '{}')
        const targets = tables[name].filter(matches)
        for (const row of targets) {
          if (name === 'meal_plans' && overlapViolation({ ...row, ...patch })) return overlapError(route)
          const before = row.planned_on
          if (name === 'planned_meals' && ['planned_on', 'name', 'add_on'].some((c) => c in patch && patch[c] !== row[c])) {
            refuseChangeAfterDone(before, patch.planned_on)
          }
          Object.assign(row, patch)
          if (name === 'planned_meals' && ('planned_on' in patch || 'name' in patch || 'vault_id' in patch)) {
            markWeekChanged(before, row.planned_on)
          }
        }
        log.push({ at: ymd(now()), method, name, rows: targets.length, patch: Object.keys(patch) })
        return returnRows ? respond(copy(targets)) : json(route, 204, undefined)
      }

      if (method === 'DELETE') {
        const removed = tables[name].filter(matches)
        if (name === 'planned_meals') refuseChangeAfterDone(...removed.map((r) => r.planned_on))
        tables[name] = tables[name].filter((r) => !matches(r))
        if (name === 'meal_plans') {
          // ON DELETE CASCADE from meal_plan_items.meal_plan_id
          const ids = new Set(removed.map((r) => r.id))
          tables.meal_plan_items = tables.meal_plan_items.filter((i) => !ids.has(i.meal_plan_id))
        }
        if (name === 'planned_meals') markWeekChanged(...removed.map((r) => r.planned_on))
        if (name === 'grocery_lists') {
          const ids = new Set(removed.map((r) => r.id))
          tables.grocery_list_items = tables.grocery_list_items.filter((i) => !ids.has(i.list_id))
        }
        log.push({ at: ymd(now()), method, name, rows: removed.length })
        return returnRows ? respond(copy(removed)) : json(route, 204, undefined)
      }

      throw new Error(`unsupported method ${method}`)
    } catch (err) {
      log.push({ at: ymd(now()), method, name, error: err.message })
      return pgError(route, 500, 'FAKE', `fakeSupabase: ${err.message}`)
    }
  })

  // The app's own API server (AI suggestions etc.) isn't running in E2E.
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ names: [] }) }),
  )

  await page.route('**/auth/v1/user*', (route) => route.fulfill({ json: user }))

  return { tables, log, now, user }
}

/** Put a fake signed-in session in localStorage (same as new-period-flow.spec.js). */
export async function signIn(page, user = USER) {
  await page.evaluate((user) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify({
      access_token: 'mock-token',
      refresh_token: 'mock-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 3600 * 24 * 365,
      expires_in: 3600,
      token_type: 'bearer',
      user,
    }))
  }, user)
}

export const SEED_VAULT = [
  'Chicken Tacos', 'Salmon Rice Bowls', 'Veggie Curry', 'Turkey Chili', 'Pesto Pasta',
  'Beef Stir Fry', 'Black Bean Burgers', 'Shrimp Fried Rice', 'Lemon Chicken', 'Mushroom Risotto',
].map((name, i) => ({
  id: `00000000-0000-4000-8000-0000000000${i + 10}`,
  user_id: USER.id,
  name,
  cuisine_type: ['Mexican', 'Japanese', 'Indian', 'American', 'Italian'][i % 5],
  flavor_profile: ['Savory'],
  is_wildcard: false,
  proteins: [], cooking_method: [], main_carb: [], vegetables: [], dairy_components: [], fruits: [],
  family_rating: 4,
  prep_time_minutes: 30,
  ingredients_classified: null,
  ingredients: [],
  deleted_at: null,
  created_at: `2026-01-0${(i % 9) + 1}T00:00:00Z`,
}))

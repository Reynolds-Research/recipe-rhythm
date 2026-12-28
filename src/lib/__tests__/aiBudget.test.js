/**
 * Monthly AI cap, server side (ADR-006): api/_lib/aiBudget.js.
 * The database half (what fits under $2 and $20) is checked in
 * supabase/rehearsal/10_ai_cap_checks.sql; here the database is a stand-in.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  AiCapError, EVERYONE_CAP_MICROS, HOUSEHOLD_CAP_MICROS, MODEL_PRICES,
  createAiMeter, maxCostMicros, realCostMicros,
} from '../../../api/_lib/aiBudget.js'
import { createAnalyzeRecipeHandler } from '../../../api/_lib/analyzeRecipeHandler.js'
import { createClassifyIngredientsHandler } from '../../../api/_lib/classifyHandler.js'
import { createGroceryListHandler } from '../../../api/_lib/groceryListHandler.js'
import { createNormalizeMealNameHandler } from '../../../api/_lib/normalizeMealNameHandler.js'

const SONNET = 'claude-sonnet-4-6'
const PARAMS = { model: SONNET, max_tokens: 1000, messages: [{ role: 'user', content: 'x'.repeat(3000) }] }
const RESERVED = (100 + 3000) * 3 + 1000 * 15 // 100 of wrapping + 3000 bytes in, 1000 tokens out
const REQ = { user: { id: 'u1' } }
const TAB = { allowed: true, household_id: 'hh-1', month: '2026-12-01' }

/** A stand-in database: `reserve` is what ai_budget_reserve answers. */
const makeSupabase = (reserve = { data: TAB, error: null }) => ({
  rpc: vi.fn(async (name) => (name === 'ai_budget_reserve' ? reserve : { data: null, error: null })),
})
const makeAnthropic = (usage = { input_tokens: 900, output_tokens: 200 }, text = '{}') => ({
  messages: { create: vi.fn(async () => ({ content: [{ type: 'text', text }], usage })) },
})
const settled = (supabase) => supabase.rpc.mock.calls.filter(([n]) => n === 'ai_budget_settle').map(([, a]) => a)
const capped = (reason = 'household') => makeSupabase({ data: { allowed: false, reason, resets_on: '2027-01-01' }, error: null })

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => vi.restoreAllMocks())

describe('the limits', () => {
  it('are $2 a household and $20 for everyone', () => {
    expect(HOUSEHOLD_CAP_MICROS).toBe(2_000_000)
    expect(EVERYONE_CAP_MICROS).toBe(20_000_000)
  })
})

describe('what a call costs', () => {
  it('real cost: tokens in and out at the model\'s price', () => {
    // 2,000 in at $3 + 1,000 out at $15 per million = $0.021
    expect(realCostMicros(SONNET, { input_tokens: 2000, output_tokens: 1000 })).toBe(21_000)
  })
  it('the most it could cost: images and the system prompt count', () => {
    const image = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'A'.repeat(900_000) } }
    expect(maxCostMicros({
      model: SONNET, max_tokens: 100, system: 'y'.repeat(30),
      messages: [{ role: 'user', content: [image, { type: 'text', text: 'x'.repeat(30) }] }],
    })).toBe((100 + 30 + 1600 + 30) * 3 + 100 * 15)
  })
  it('the most it could cost: text that packs a token into every byte is still covered', () => {
    const emoji = '🥑'.repeat(500) // 4 bytes each
    const cost = maxCostMicros({ model: SONNET, max_tokens: 0, messages: [{ role: 'user', content: emoji }] })
    expect(cost).toBeGreaterThanOrEqual(realCostMicros(SONNET, { input_tokens: 2000, output_tokens: 0 }))
  })
  it('a model with no price is charged as an expensive one, not as free', () => {
    expect(realCostMicros('claude-new', { input_tokens: 1000, output_tokens: 1000 })).toBe(60_000)
  })
  it('every model the server calls has a price', () => {
    const files = ['api-server.mjs', ...readdirSync('api/_lib').map((f) => `api/_lib/${f}`),
      ...readdirSync('api').filter((f) => f.endsWith('.js')).map((f) => `api/${f}`),
      'src/lib/classifyIngredients.js', 'src/lib/groceryList.js']
    const used = new Set(files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(?:model:|MODEL =)\s*'(claude-[^']+)'/g)].map((m) => m[1])))
    expect(used.size).toBeGreaterThan(0)
    for (const model of used) expect(MODEL_PRICES).toHaveProperty(model)
  })
})

describe('the tab', () => {
  it('reserves the most the call could cost, then corrects it to the real cost', async () => {
    const supabase = makeSupabase()
    const anthropic = makeAnthropic()
    const client = createAiMeter({ supabase, endpoint: 'grocery-list' })(anthropic, REQ)
    const msg = await client.messages.create(PARAMS)
    expect(msg.usage.output_tokens).toBe(200)
    expect(supabase.rpc).toHaveBeenNthCalledWith(1, 'ai_budget_reserve', {
      p_user_id: 'u1', p_endpoint: 'grocery-list', p_cost_micros: RESERVED,
      p_household_cap_micros: 2_000_000, p_total_cap_micros: 20_000_000,
    })
    expect(settled(supabase)).toEqual([{
      p_household_id: 'hh-1', p_month: '2026-12-01', p_endpoint: 'grocery-list',
      p_delta_micros: (900 * 3 + 200 * 15) - RESERVED,
    }])
  })

  it.each(['household', 'everyone'])('over the %s limit: Anthropic is never called', async (reason) => {
    const anthropic = makeAnthropic()
    const client = createAiMeter({ supabase: capped(reason), endpoint: 'x' })(anthropic, REQ)
    const err = await client.messages.create(PARAMS).catch((e) => e)
    expect(err).toBeInstanceOf(AiCapError)
    expect(err).toMatchObject({ scope: reason, resetsOn: '2027-01-01', status: 429 })
    expect(anthropic.messages.create).not.toHaveBeenCalled()
  })

  it('Anthropic answers with an error: it isn\'t billed, so it comes off the tab', async () => {
    const supabase = makeSupabase()
    const anthropic = { messages: { create: vi.fn().mockRejectedValue(Object.assign(new Error('bad request'), { status: 400 })) } }
    await expect(createAiMeter({ supabase, endpoint: 'x' })(anthropic, REQ).messages.create(PARAMS)).rejects.toThrow('bad request')
    expect(anthropic.messages.create).toHaveBeenCalledOnce()
    expect(settled(supabase)[0].p_delta_micros).toBe(-RESERVED)
  })

  it('Anthropic is busy: asks again, on one reservation', async () => {
    vi.useFakeTimers()
    try {
      const supabase = makeSupabase()
      const anthropic = makeAnthropic()
      anthropic.messages.create.mockRejectedValueOnce(Object.assign(new Error('overloaded'), { status: 529 }))
      const call = createAiMeter({ supabase, endpoint: 'x' })(anthropic, REQ).messages.create(PARAMS)
      await vi.runAllTimersAsync()
      await expect(call).resolves.toBeTruthy()
      expect(anthropic.messages.create).toHaveBeenCalledTimes(2)
      expect(supabase.rpc.mock.calls.filter(([n]) => n === 'ai_budget_reserve')).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('the connection drops: it may have been billed, so it stays on the tab', async () => {
    const supabase = makeSupabase()
    const anthropic = { messages: { create: vi.fn().mockRejectedValue(new Error('socket hang up')) } }
    await expect(createAiMeter({ supabase, endpoint: 'x' })(anthropic, REQ).messages.create(PARAMS)).rejects.toThrow('socket')
    // Never repeated, by us or by the SDK: each try could be billed.
    expect(anthropic.messages.create).toHaveBeenCalledOnce()
    expect(anthropic.messages.create).toHaveBeenCalledWith(PARAMS, { maxRetries: 0 })
    expect(settled(supabase)).toEqual([])
  })

  it('correcting the tab fails: she still gets her answer', async () => {
    const supabase = { rpc: vi.fn().mockResolvedValueOnce({ data: TAB, error: null }).mockRejectedValueOnce(new Error('db down')) }
    await expect(createAiMeter({ supabase, endpoint: 'x' })(makeAnthropic(), REQ).messages.create(PARAMS)).resolves.toBeTruthy()
  })
})

describe('when the tab can\'t be checked', () => {
  it.each([
    ['database error', { data: null, error: { code: '57014', message: 'timeout' } }],
    ['no household', { data: { allowed: false, reason: 'no_household' }, error: null }],
    ['empty answer', { data: null, error: null }],
  ])('%s: the call is refused, not made for free', async (_label, reserve) => {
    const anthropic = makeAnthropic()
    const client = createAiMeter({ supabase: makeSupabase(reserve), endpoint: 'x' })(anthropic, REQ)
    await expect(client.messages.create(PARAMS)).rejects.toThrow(/AI budget check/)
    expect(anthropic.messages.create).not.toHaveBeenCalled()
  })

  it('migration not applied yet: works as before, and says so in the log', async () => {
    const supabase = makeSupabase({ data: null, error: { code: 'PGRST202', message: 'not found' } })
    const anthropic = makeAnthropic()
    await createAiMeter({ supabase, endpoint: 'x' })(anthropic, REQ).messages.create(PARAMS)
    expect(anthropic.messages.create).toHaveBeenCalledOnce()
    expect(settled(supabase)).toEqual([])
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('NOT capped'))
  })

  it('no Supabase keys (local dev): the plain client', () => {
    const anthropic = makeAnthropic()
    expect(createAiMeter({ supabase: null, endpoint: 'x' })(anthropic, REQ)).toBe(anthropic)
  })
})

function mockRes() {
  const res = { statusCode: 200, body: undefined }
  res.status = vi.fn((code) => { res.statusCode = code; return res })
  res.json = vi.fn((payload) => { res.body = payload; return res })
  return res
}

describe('endpoints at the cap', () => {
  const cases = [
    ['analyze-recipe', createAnalyzeRecipeHandler, { name: 'Tacos' }],
    ['classify-ingredients', createClassifyIngredientsHandler, { recipeName: 'Tacos', ingredients: ['beef'] }],
    ['grocery-list', createGroceryListHandler, { recipes: [{ name: 'Tacos', ingredients: ['beef'] }] }],
    ['normalize-meal-name', createNormalizeMealNameHandler, { name: 'tacoz' }],
  ]
  it.each(cases)('%s says so, with the date it comes back', async (endpoint, create, body) => {
    const anthropic = makeAnthropic()
    const res = mockRes()
    await create({ anthropic, meter: createAiMeter({ supabase: capped(), endpoint }) })({ ...REQ, body }, res)
    expect(res.statusCode).toBe(429)
    expect(res.body).toEqual({ error: 'ai_cap_reached', scope: 'household', resets_on: '2027-01-01' })
    expect(anthropic.messages.create).not.toHaveBeenCalled()
  })

  it('an answer from our own cache still works', async () => {
    const supabase = capped()
    const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { corrected: 'Tacos' }, error: null }) }
    supabase.from = () => query
    const res = mockRes()
    await createNormalizeMealNameHandler({
      anthropic: makeAnthropic(), supabase, meter: createAiMeter({ supabase, endpoint: 'normalize-meal-name' }),
    })({ ...REQ, body: { name: 'tacos' } }, res)
    expect(res.body).toEqual({ corrected: 'Tacos' })
  })

  it('reading a recipe puts both its AI calls on the tab', async () => {
    const supabase = makeSupabase()
    const anthropic = makeAnthropic(undefined, JSON.stringify({ name: 'Tacos', ingredients_structured: [{ name: 'beef' }], classifications: [{ name: 'beef', essentiality: 'essential' }] }))
    await createAnalyzeRecipeHandler({ anthropic, meter: createAiMeter({ supabase, endpoint: 'analyze-recipe' }) })({ ...REQ, body: { name: 'Tacos' } }, mockRes())
    expect(anthropic.messages.create).toHaveBeenCalledTimes(2)
    expect(supabase.rpc.mock.calls.filter(([n]) => n === 'ai_budget_reserve')).toHaveLength(2)
  })
})

describe('every AI route is on the tab', () => {
  const NOT_AI = ['delete-account']
  const ALL = readdirSync('api').filter((f) => f.endsWith('.js')).map((f) => f.replace('.js', ''))
  const ENDPOINTS = ALL.filter((e) => !NOT_AI.includes(e))
  const server = readFileSync('api-server.mjs', 'utf8')
  it.each(ENDPOINTS)('%s: on Vercel and on the local server', (endpoint) => {
    expect(readFileSync(`api/${endpoint}.js`, 'utf8')).toContain(`createAiMeter({ supabase: supabaseAdmin, endpoint: '${endpoint}' })`)
    expect(server).toContain(`meterFor('${endpoint}')`)
  })
  it('the routes left out really have no AI in them', () => {
    for (const file of ['api/delete-account.js', 'api/_lib/deleteAccountHandler.js']) {
      expect(readFileSync(file, 'utf8')).not.toMatch(/anthropic/i)
    }
  })
  it('no route calls Anthropic around it', () => {
    const files = [server, ...ALL.map((e) => readFileSync(`api/${e}.js`, 'utf8')),
      ...readdirSync('api/_lib').filter((f) => f !== 'aiBudget.js').map((f) => readFileSync(`api/_lib/${f}`, 'utf8'))]
    for (const text of files) expect(text).not.toMatch(/\banthropic\.messages\.create|anthropicClient: anthropic\b/)
  })
})

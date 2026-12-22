/**
 * Monthly AI spending cap (ADR-006).
 *
 * Mental model: a bar tab. Before each AI call, the most it could cost goes on
 * the household's tab; if that doesn't fit under the limit, the call isn't
 * made. When the answer comes back, the tab is corrected to the real cost,
 * from the token counts Anthropic returns. The tab lives in Postgres
 * (ai_usage, supabase/migrations/20261222000001_ai_monthly_cap.sql).
 *
 * The check sits inside the Anthropic client the handlers use, not at the
 * door of each endpoint, so an answer that comes from our own cache still
 * works when the month's AI is used up.
 *
 *   const meter = createAiMeter({ supabase: supabaseAdmin, endpoint: 'grocery-list' })
 *   const client = meter(anthropic, req)   // same .messages.create, on the tab
 *
 * When the tab can't be checked:
 *   - no Supabase client (local dev without keys): not capped.
 *   - the functions aren't there (migration not applied): not capped, logged.
 *   - any other database error: the call is refused. Unlike the rate limiter,
 *     this one guards money, and sign-in needs the same database anyway.
 */

const DOLLAR = 1_000_000 // costs are in millionths of a dollar

export const HOUSEHOLD_CAP_MICROS = 2 * DOLLAR
/** All households together, except the exempt ones (ai_cap_exempt). */
export const EVERYONE_CAP_MICROS = 20 * DOLLAR

/**
 * Dollars per million tokens, which is also millionths of a dollar per token.
 * https://platform.claude.com/docs/en/about-claude/pricing (checked 2026-12-22)
 * Changing a model means adding it here; aiBudget.test.js fails until you do.
 */
export const MODEL_PRICES = {
  'claude-sonnet-4-6':         { input: 3, output: 15 },
  'claude-haiku-4-5-20251001': { input: 1, output: 5 },
}
// A model we have no price for is charged as an expensive one, never as free.
const UNKNOWN_MODEL_PRICE = { input: 10, output: 50 }

// The most tokens one image can use on these models.
const IMAGE_TOKENS = 1600
// Tokens Anthropic adds around the messages.
const WRAPPER_TOKENS = 100

// Waits before asking again when Anthropic is busy or down.
const RETRY_WAITS_MS = [500, 1500]

export class AiCapError extends Error {
  /** @param {'household'|'everyone'} scope  @param {string} resetsOn 'YYYY-MM-DD' */
  constructor(scope, resetsOn) {
    super('ai_cap_reached')
    this.name = 'AiCapError'
    this.status = 429
    this.scope = scope
    this.resetsOn = resetsOn
  }
}

/** If `err` is the cap, answers the request and returns true. */
export function sendIfCapReached(res, err) {
  if (!(err instanceof AiCapError)) return false
  res.status(429).json({ error: 'ai_cap_reached', scope: err.scope, resets_on: err.resetsOn })
  return true
}

function priceOf(model) {
  if (MODEL_PRICES[model]) return MODEL_PRICES[model]
  console.error(`[aiBudget] no price for model ${model}; charging it as an expensive one`)
  return UNKNOWN_MODEL_PRICE
}

// A token is at least one byte, so the byte count is the most tokens a text can
// be. Usually it's nearer a quarter of that; the tab is corrected afterwards.
function maxTextTokens(value) {
  return Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value ?? ''))
}

/** The most a messages.create call could cost, before making it. */
export function maxCostMicros(params) {
  const price = priceOf(params.model)
  let input = WRAPPER_TOKENS + (params.system ? maxTextTokens(params.system) : 0)
  for (const message of params.messages) {
    const blocks = Array.isArray(message.content) ? message.content : [message.content]
    for (const block of blocks) {
      input += block?.type === 'image' ? IMAGE_TOKENS : maxTextTokens(block?.text ?? block)
    }
  }
  return Math.ceil(input * price.input + params.max_tokens * price.output)
}

/** What a call really cost, from the `usage` in Anthropic's answer. */
export function realCostMicros(model, usage) {
  const price = priceOf(model)
  const input = (usage.input_tokens ?? 0)
    + (usage.cache_creation_input_tokens ?? 0) * 1.25
    + (usage.cache_read_input_tokens ?? 0) * 0.1
  return Math.ceil(input * price.input + (usage.output_tokens ?? 0) * price.output)
}

/**
 * One call, tried again only when Anthropic answered that it's busy or down
 * (not billed). The SDK's own retries are off: they also repeat a call whose
 * connection dropped, which may have been billed, and we'd record only one.
 */
async function callAnthropic(anthropic, params) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await anthropic.messages.create(params, { maxRetries: 0 })
    } catch (err) {
      const busy = err?.status === 429 || err?.status >= 500
      if (!busy || attempt >= RETRY_WAITS_MS.length) throw err
      await new Promise((resolve) => setTimeout(resolve, RETRY_WAITS_MS[attempt]))
    }
  }
}

export function createAiMeter({ supabase, endpoint }) {
  async function reserve(userId, cost) {
    const { data, error } = await supabase.rpc('ai_budget_reserve', {
      p_user_id:              userId,
      p_endpoint:             endpoint,
      p_cost_micros:          cost,
      p_household_cap_micros: HOUSEHOLD_CAP_MICROS,
      p_total_cap_micros:     EVERYONE_CAP_MICROS,
    })
    if (error?.code === 'PGRST202') {
      console.error('[aiBudget] ai_budget_reserve is missing: apply 20261222000001_ai_monthly_cap.sql. AI is NOT capped.')
      return null
    }
    if (error) throw new Error(`AI budget check failed: ${error.message}`)
    if (data?.allowed === true) return data
    if (data?.reason === 'household' || data?.reason === 'everyone') throw new AiCapError(data.reason, data.resets_on)
    throw new Error(`AI budget check refused: ${data?.reason ?? 'no answer'}`)
  }

  // Never fails the request: the higher, reserved amount just stays on the tab.
  async function settle(tab, delta) {
    if (!tab || delta === 0) return
    try {
      const { error } = await supabase.rpc('ai_budget_settle', {
        p_household_id: tab.household_id,
        p_month:        tab.month,
        p_endpoint:     endpoint,
        p_delta_micros: delta,
      })
      if (error) console.error('[aiBudget] settle failed:', error.message)
    } catch (err) {
      console.error('[aiBudget] settle threw:', err?.message || err)
    }
  }

  return function meter(anthropic, req) {
    if (!anthropic || !supabase) return anthropic
    return {
      messages: {
        async create(params) {
          const reserved = maxCostMicros(params)
          const tab = await reserve(req.user?.id, reserved)
          let msg
          try {
            msg = await callAnthropic(anthropic, params)
          } catch (err) {
            // Anthropic answered with an error: not billed, so take it off.
            // No answer at all (a dropped connection) may have been billed.
            if (typeof err?.status === 'number') await settle(tab, -reserved)
            throw err
          }
          if (msg?.usage) await settle(tab, realCostMicros(params.model, msg.usage) - reserved)
          return msg
        },
      },
    }
  }
}

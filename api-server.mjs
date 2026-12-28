/**
 * Recipe Rhythm — server-side Anthropic proxy (LOCAL DEV ONLY).
 *
 * Exists so the Anthropic API key never reaches the browser. The client
 * posts to /api/* and this process forwards to Anthropic.
 *
 * Production (Vercel) uses the serverless functions under `api/` instead.
 * If you change a prompt, model, or response shape here, update the
 * matching file in `api/` too.
 *
 * Every AI route needs a signed-in user (verifyAuth), a per-minute limit
 * (rateLimit) and the household's monthly cap (aiBudget).
 */

import express from 'express'
import cors from 'cors'
import Anthropic from '@anthropic-ai/sdk'
import 'dotenv/config'
import { createAnalyzeRecipeHandler } from './api/_lib/analyzeRecipeHandler.js'
import { createClassifyIngredientsHandler } from './api/_lib/classifyHandler.js'
import { createGroceryListHandler } from './api/_lib/groceryListHandler.js'
import { createNormalizeMealNameHandler } from './api/_lib/normalizeMealNameHandler.js'
import { createDeleteAccountHandler } from './api/_lib/deleteAccountHandler.js'
// ADR-004: server-side AI response cache. Null when SUPABASE_* env vars
// aren't set — endpoints still work; they just skip cache reads/writes.
import { supabaseAdmin } from './api/_lib/supabaseAdmin.js'
import { requireAuthMiddleware } from './api/_lib/verifyAuth.js'
import { createRateLimiter, ENDPOINT_LIMITS, RateLimitError } from './api/_lib/rateLimit.js'
import { createAiMeter, sendIfCapReached } from './api/_lib/aiBudget.js'

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY
const API_PORT = Number(process.env.API_PORT || 3001)

// Dev-only CORS: Vite serves the client on :5173. In production the
// proxy and client would share an origin (or this list would be replaced
// with the deployed client origin).
const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173'

if (!ANTHROPIC_API_KEY) {
  console.warn('[api-server] ANTHROPIC_API_KEY is not set — AI endpoints will return 503.')
}

const anthropic = ANTHROPIC_API_KEY ? new Anthropic({ apiKey: ANTHROPIC_API_KEY }) : null

const app = express()
app.use(cors({ origin: corsOrigin }))
app.use(express.json({ limit: '10mb' }))

// Request logger — logs one line per request with method, path, status, duration.
app.use((req, res, next) => {
  const start = Date.now()
  res.on('finish', () => {
    const ms = Date.now() - start
    console.log(`[api-server] ${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`)
  })
  next()
})

// Builds an Express middleware that enforces per-user rate limits.
// The limiter is created once at startup (module scope) and reused.
function makeRateLimitMiddleware(endpoint) {
  const checkLimit = createRateLimiter({ supabase: supabaseAdmin, maxRequests: ENDPOINT_LIMITS[endpoint] })
  return async (req, res, next) => {
    try {
      await checkLimit(req.user.id, endpoint)
      next()
    } catch (err) {
      if (err instanceof RateLimitError) {
        return res
          .status(429)
          .setHeader('Retry-After', String(err.retryAfter))
          .json({ error: 'rate_limited', retry_after_seconds: err.retryAfter })
      }
      next(err)
    }
  }
}

// Puts an endpoint's AI calls on the household's monthly tab (ADR-006).
const meterFor = (endpoint) => createAiMeter({ supabase: supabaseAdmin, endpoint })
const meterSwap = meterFor('swap-suggestions')

function parseJsonLoose(text, fallbackPattern) {
  try {
    return JSON.parse(text)
  } catch {
    const match = text.match(fallbackPattern)
    if (!match) return null
    try { return JSON.parse(match[0]) } catch { return null }
  }
}

function sendUpstreamError(res, err, tag) {
  // Log the real error internally; return a generic one to the client.
  console.error(`[api-server] ${tag} upstream error:`, err?.status || '', err?.message || err)
  return res.status(502).json({ error: 'upstream_failed' })
}

app.get('/health', (req, res) => {
  res.json({ status: 'ok' })
})

// PRD-006 P0.2: logic lives in api/_lib/analyzeRecipeHandler.js so this route
// and the Vercel mirror in api/analyze-recipe.js stay in lockstep.
app.post('/api/analyze-recipe', requireAuthMiddleware, makeRateLimitMiddleware('analyze-recipe'), createAnalyzeRecipeHandler({ anthropic, supabase: supabaseAdmin, meter: meterFor('analyze-recipe') }))

// PRD-002 P0.3: render the household preferences as a structured prompt block.
// Returns '' when the field is missing or every sub-list is empty/null, so the
// upstream prompt is byte-for-byte unchanged for users without preferences.
// MUST stay in lockstep with api/swap-suggestions.js.
function buildPreferencesBlock(preferences) {
  if (!preferences || typeof preferences !== 'object') return ''
  const dietary = Array.isArray(preferences.dietary_restrictions)
    ? preferences.dietary_restrictions.filter(s => typeof s === 'string' && s.trim())
    : []
  const cuisines = Array.isArray(preferences.excluded_cuisines)
    ? preferences.excluded_cuisines.filter(s => typeof s === 'string' && s.trim())
    : []
  const ingredients = Array.isArray(preferences.excluded_ingredients)
    ? preferences.excluded_ingredients.filter(s => typeof s === 'string' && s.trim())
    : []
  const maxPrep = preferences.max_prep_time_minutes
  const hasMaxPrep = typeof maxPrep === 'number' && Number.isFinite(maxPrep) && maxPrep > 0
  if (
    dietary.length === 0 &&
    cuisines.length === 0 &&
    ingredients.length === 0 &&
    !hasMaxPrep
  ) {
    return ''
  }
  const fmt = (arr) => (arr.length ? arr.join(', ') : 'none')
  return `\nUser preferences (do not suggest recipes that violate any of these):
- Dietary restrictions: ${fmt(dietary)}
- Excluded cuisines: ${fmt(cuisines)}
- Excluded ingredients: ${fmt(ingredients)}
- Maximum prep time: ${hasMaxPrep ? `${maxPrep} minutes` : 'none'}\n`
}

app.post('/api/swap-suggestions', requireAuthMiddleware, makeRateLimitMiddleware('swap-suggestions'), async (req, res) => {
  if (!anthropic) return res.status(503).json({ error: 'api_key_missing' })

  // PRD-002 P0.9: `count` is optional. Single-day swaps still send no count
  // (default 1); the full-grid recommender sends count=AI_CANDIDATE_COUNT to
  // pull a small batch of AI candidates. Clamp to [1, 5] so a runaway client
  // can't ask for an unbounded number.
  const {
    planNames = '',
    recentNames = '',
    excludeNames = [],
    count = 1,
    preferences = null,
  } = req.body || {}
  const requestedCount = Math.max(1, Math.min(5, Number(count) || 1))

  // PRD-002 P0.8: excludeNames is the canonical string[] form. Accept a
  // comma-separated string for back-compat with older clients.
  const excludeArr = Array.isArray(excludeNames)
    ? excludeNames
    : String(excludeNames).split(',')
  const excludeList = excludeArr.map(n => String(n).trim()).filter(Boolean)
  const excludeBullets = excludeList.length
    ? `\nDo not suggest any of the following recipes (the user has just seen them):\n${excludeList.map(n => `- ${n}`).join('\n')}\n`
    : ''

  const preferencesBlock = buildPreferencesBlock(preferences)

  const exampleArr = Array.from({ length: requestedCount }, (_, i) => `"Recipe ${i + 1}"`).join(', ')
  const noun = requestedCount === 1 ? 'recipe' : 'recipes'
  const arrNoun = requestedCount === 1 ? 'recipe name string' : 'recipe name strings'
  const prompt = `Suggest ${requestedCount} specific, well-known dinner ${noun} different from what's already planned. Return ONLY a JSON array of ${requestedCount} ${arrNoun}, no markdown.

Already in plan: ${planNames || 'none'}
Recently eaten: ${recentNames || 'none'}
${excludeBullets}${preferencesBlock}
[${exampleArr}]`

  try {
    const msg = await meterSwap(anthropic, req).messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 60 + 40 * requestedCount,
      messages: [{ role: 'user', content: prompt }],
    })
    const text = msg.content?.[0]?.text ?? ''
    const parsed = parseJsonLoose(text, /\[[\s\S]*\]/)
    if (!Array.isArray(parsed)) return res.status(502).json({ error: 'parse_failed' })

    // PRD-002 P0.8 belt-and-suspenders: drop any name the LLM still echoes back.
    const excludeSet = new Set(excludeList.map(n => n.toLowerCase()))
    const filtered = parsed.filter(
      n => typeof n === 'string' && !excludeSet.has(n.trim().toLowerCase()),
    )
    return res.json({ names: filtered.slice(0, requestedCount) })
  } catch (err) {
    if (sendIfCapReached(res, err)) return
    return sendUpstreamError(res, err, 'swap-suggestions')
  }
})

// PRD-004 Phase A (P0.2): /api/classify-ingredients (Haiku 4.5).
// Validation + prompt + parse logic lives in api/_lib/classifyHandler.js so
// this route + the Vercel mirror in api/classify-ingredients.js stay in
// lockstep. Reuses the module-scoped `anthropic` client.
app.post('/api/classify-ingredients', requireAuthMiddleware, makeRateLimitMiddleware('classify-ingredients'), createClassifyIngredientsHandler({ anthropic, supabase: supabaseAdmin, meter: meterFor('classify-ingredients') }))

// PRD-003 P0.3 (Bite B): /api/grocery-list (Haiku 4.5). Validation + prompt
// + parse logic lives in api/_lib/groceryListHandler.js so this route + the
// Vercel mirror in api/grocery-list.js stay in lockstep.
app.post('/api/grocery-list', requireAuthMiddleware, makeRateLimitMiddleware('grocery-list'), createGroceryListHandler({ anthropic, meter: meterFor('grocery-list') }))

// Spell-check + title-case a single meal/recipe name. Used by Forage
// (src/pages/AddRecipe) to standardize names before they're persisted. Haiku 4.5 —
// cheap, fast, and good enough for this kind of light correction. Validation
// + prompt + cache logic live in api/_lib/normalizeMealNameHandler.js so
// this route + the Vercel mirror in api/normalize-meal-name.js stay in
// lockstep automatically.
app.post('/api/normalize-meal-name', requireAuthMiddleware, makeRateLimitMiddleware('normalize-meal-name'), createNormalizeMealNameHandler({ anthropic, supabase: supabaseAdmin, meter: meterFor('normalize-meal-name') }))

// PRD-010 2.2: delete my account. No AI, so no AI limits.
app.post('/api/delete-account', requireAuthMiddleware, createDeleteAccountHandler({ supabase: supabaseAdmin }))

app.listen(API_PORT, () => {
  console.log(`[api-server] listening on :${API_PORT} (CORS origin: ${corsOrigin})`)
})

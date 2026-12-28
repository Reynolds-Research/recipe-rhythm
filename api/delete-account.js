/**
 * POST /api/delete-account — Vercel serverless port of the Express route in
 * api-server.mjs. Both delegate to api/_lib/deleteAccountHandler.js.
 */
import { supabaseAdmin } from './_lib/supabaseAdmin.js'
import { createDeleteAccountHandler } from './_lib/deleteAccountHandler.js'
import { requireAuth, AuthError } from './_lib/verifyAuth.js'

const handle = createDeleteAccountHandler({ supabase: supabaseAdmin })

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'method_not_allowed' })
  }
  try {
    const { user } = await requireAuth(req)
    req.user = user
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500
    return res.status(status).json({ error: err.message })
  }
  return handle(req, res)
}

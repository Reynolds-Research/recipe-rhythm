import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { DEFAULT_LOOK, PENDING_LOOK, applyLookToPage, loadLook, rememberedLook } from '../lib/looks'

/** Carries the look to every screen, so none of them has to look it up. */
export const LookContext = createContext(DEFAULT_LOOK)

/** The look in use: `const { name } = useLook()`. */
export const useLook = () => useContext(LookContext)

/**
 * Works out the look for whoever is using the app. App.jsx calls this once.
 * @param {string | undefined} userId the signed-in account, if any
 */
export function useHouseholdLook(userId) {
  const [loaded, setLoaded] = useState(null) // { userId, look }

  useEffect(() => {
    if (!userId) return
    let stopped = false
    loadLook(supabase, userId)
      .catch((err) => {
        console.error('[look] could not read the household look:', err?.message || err)
        return rememberedLook(userId) ?? DEFAULT_LOOK
      })
      .then((look) => { if (!stopped) setLoaded({ userId, look }) })
    return () => { stopped = true }
  }, [userId])

  let look
  if (!userId) look = rememberedLook() ?? DEFAULT_LOOK
  else if (loaded?.userId === userId) look = loaded.look
  else look = rememberedLook(userId) ?? PENDING_LOOK

  useEffect(() => { applyLookToPage(look) }, [look])
  return look
}

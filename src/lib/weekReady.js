/**
 * weekReady.js — "Who's ready" (partner ready indicator, design A, decided by
 * Matt 2026-11-29). Builds on Matt's nights (cookNights.js).
 *
 * Mental model: a sign-in sheet per week (`week_ready`). When the person
 * whose nights were handed over has picked, they tap "I'm done picking":
 * one row (household + week + person, with done_at). "Not done yet" deletes
 * it. Nothing here ever blocks Confirm (Matt: never blocking).
 *
 * Change notes (`week_changes`) are written by the database, not the app:
 * once you've said you're done, a change you make to a day's meals in that
 * week is recorded as "what the day had" → "what it has now". The ready card
 * (before Confirm) and the "changed since you confirmed" banner (after) both
 * read the same rows, so they can't disagree. The app only reads them and
 * clears them once the grocery list has caught up (Confirm, Update list,
 * Keep as is).
 */

import { getHouseholdId } from './household'
import { memberName } from './cookNights'

const WEEKDAY = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })
/** 'YYYY-MM-DD' → 'Thu' (built in UTC so it never drifts a day). */
function weekday(date) {
  const [y, m, d] = date.split('-').map(Number)
  return WEEKDAY.format(new Date(Date.UTC(y, m - 1, d)))
}

export const READY_COLUMNS = 'user_id, done_at'
export const CHANGE_COLUMNS = 'planned_on, user_id, before_meals, after_meals, changed_at'

/** Who has said they're done for the week starting `weekStart` (a Sunday). */
export async function loadReady(supabase, userId, weekStart) {
  const householdId = await getHouseholdId(supabase, userId)
  const { data, error } = await supabase
    .from('week_ready')
    .select(READY_COLUMNS)
    .eq('household_id', householdId)
    .eq('starts_on', weekStart)
  if (error) throw error
  return data ?? []
}

/** "I'm done picking": your own row, stamped now. Saying it again restarts it. */
export async function markDone(supabase, userId, weekStart, now = new Date()) {
  const householdId = await getHouseholdId(supabase, userId)
  const { error } = await supabase
    .from('week_ready')
    .upsert(
      { household_id: householdId, starts_on: weekStart, user_id: userId, done_at: now.toISOString() },
      { onConflict: 'household_id,starts_on,user_id' },
    )
  if (error) throw error
}

/** "Not done yet": remove your own row (the database clears your notes). */
export async function markNotDone(supabase, userId, weekStart) {
  const householdId = await getHouseholdId(supabase, userId)
  const { error } = await supabase
    .from('week_ready')
    .delete()
    .eq('household_id', householdId)
    .eq('starts_on', weekStart)
    .eq('user_id', userId)
  if (error) throw error
}

/** The week's change notes, by day. */
export async function loadChanges(supabase, userId, weekStart) {
  const householdId = await getHouseholdId(supabase, userId)
  const { data, error } = await supabase
    .from('week_changes')
    .select(CHANGE_COLUMNS)
    .eq('household_id', householdId)
    .eq('starts_on', weekStart)
    .order('planned_on', { ascending: true })
  if (error) throw error
  return data ?? []
}

/** The grocery list has caught up with the week: clear its notes. */
export async function clearChanges(supabase, userId, weekStart) {
  const householdId = await getHouseholdId(supabase, userId)
  const { error } = await supabase
    .from('week_changes')
    .delete()
    .eq('household_id', householdId)
    .eq('starts_on', weekStart)
  if (error) throw error
}

// ---- Labels and the card (pure) ---------------------------------------------

/** "just now", "2 min ago", "3 hr ago", or "Tue" for older. */
export function timeAgo(iso, now = new Date()) {
  const mins = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 24 * 60) return `${Math.floor(mins / 60)} hr ago`
  return new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(new Date(iso))
}

/**
 * One note as a sentence, from the viewer's side:
 * "Thu: Matt swapped Shrimp fried rice for Chicken curry."
 * "Fri: Matt added Tacos." / "Thu: Matt removed Shrimp fried rice."
 */
export function changeText(change, members = [], viewerId) {
  const who = change.user_id === viewerId ? 'You' : memberName(members, change.user_id)
  const day = weekday(change.planned_on)
  const { before_meals: before, after_meals: after } = change
  if (before && after) return `${day}: ${who} swapped ${before} for ${after}.`
  if (after) return `${day}: ${who} added ${after}.`
  return `${day}: ${who} removed ${before}.`
}

/**
 * After Confirm: "Matt changed Thu after you confirmed: Shrimp fried rice is
 * now Chicken curry." (the "changed since you confirmed" banner).
 */
export function afterConfirmText(change, members = []) {
  const who = memberName(members, change.user_id)
  const day = weekday(change.planned_on)
  const { before_meals: before, after_meals: after } = change
  if (before && after) return `${who} changed ${day} after you confirmed: ${before} is now ${after}.`
  if (after) return `${who} added ${after} on ${day} after you confirmed.`
  return `${who} removed ${before} from ${day} after you confirmed.`
}

/**
 * Who planned the week: the person who handed nights over (most often).
 * Their own nights are every shown day not handed to someone else.
 */
function plannerOf(nights, members, viewerId) {
  const count = {}
  for (const n of nights) {
    if (n.user_id && n.user_id !== n.cook_id) count[n.user_id] = (count[n.user_id] ?? 0) + 1
  }
  const best = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0]
  if (best) return best
  // Nights with no other hander: the person who isn't cooking them.
  const cooks = new Set(nights.map((n) => n.cook_id))
  return members.find((m) => !cooks.has(m.user_id))?.user_id ?? viewerId
}

/**
 * The "Who's ready" card, as plain data.
 *
 *   show       only when someone has a handed-over night this week, or
 *              someone already said they're done (a one-person week has
 *              nothing to wait for)
 *   people     the viewer first, then the other: label ("You" / "Matt"),
 *              picked / total nights, status 'done' | 'picking' | 'waiting'
 *              ('waiting' = "Waiting on you": they're waiting for the viewer),
 *              and a one-line sub ("2 of 2 nights picked", "Done 2 min ago",
 *              "Done, then changed 1 night")
 *   canMarkDone  the viewer has nights handed to them this week
 *   viewerDone   the viewer has said they're done
 *   waitingOn    the name of someone with nights who isn't done yet, or null
 *   othersDone   the names of other people who are done
 */
export function readyCard({
  members = [], viewerId, dates = [], nightsByDate = {}, mealsByDate = {}, ready = [], changes = [], now = new Date(),
}) {
  const nights = Object.values(nightsByDate)
  const empty = { show: false, people: [], canMarkDone: false, viewerDone: false, waitingOn: null, othersDone: [] }
  if (members.length < 2 || (nights.length === 0 && ready.length === 0)) return empty

  const planner = plannerOf(nights, members, viewerId)
  const cookOf = (d) => nightsByDate[d]?.cook_id ?? planner
  const doneBy = Object.fromEntries(ready.map((r) => [r.user_id, r.done_at]))
  const hasNights = (uid) => nights.some((n) => n.cook_id === uid && n.cook_id !== planner)
  const viewerWaits = hasNights(viewerId) && !doneBy[viewerId]

  const ordered = [
    ...members.filter((m) => m.user_id === viewerId),
    ...members.filter((m) => m.user_id !== viewerId),
  ]
  const people = ordered.map(({ user_id: uid }) => {
    const mine = dates.filter((d) => cookOf(d) === uid)
    const picked = mine.filter((d) => mealsByDate[d]?.length).length
    const label = uid === viewerId ? 'You' : memberName(members, uid)
    const initial = memberName(members, uid).charAt(0).toUpperCase()
    const changed = new Set(changes.filter((c) => c.user_id === uid).map((c) => c.planned_on)).size
    let status = 'picking'
    let sub = `${picked} of ${mine.length} ${mine.length === 1 ? 'night' : 'nights'} picked`
    if (doneBy[uid]) {
      status = 'done'
      sub = changed
        ? `Done, then changed ${changed} ${changed === 1 ? 'night' : 'nights'}`
        : `Done ${timeAgo(doneBy[uid], now)}`
    } else if (uid !== viewerId && uid === planner && viewerWaits) {
      status = 'waiting'
    }
    return { userId: uid, label, initial, picked, total: mine.length, status, sub }
  })

  const waiter = members.find((m) => m.user_id !== viewerId && hasNights(m.user_id) && !doneBy[m.user_id])
  return {
    show: true,
    people,
    canMarkDone: hasNights(viewerId),
    viewerDone: Boolean(doneBy[viewerId]),
    waitingOn: waiter ? memberName(members, waiter.user_id) : null,
    othersDone: members.filter((m) => m.user_id !== viewerId && doneBy[m.user_id])
      .map((m) => memberName(members, m.user_id)),
  }
}

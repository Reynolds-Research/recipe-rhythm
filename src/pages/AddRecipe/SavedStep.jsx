import { useRef, useState } from 'react'
import { Bookmark, CalendarPlus, Check, ChevronRight } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { formatLocalDate } from '../../lib/dateUtils'
import { addMeal, loadMaybeList, loadWeek } from '../../lib/plannedMeals'
import { shiftWeek, shownDates } from '../../lib/weekRange'
import { dateLabel } from '../PrepTable/labels'
import DayChoiceSheet from '../PrepTable/DayChoiceSheet'

const ROW = 'w-full min-h-[44px] flex items-center gap-4 px-5 py-4 text-left disabled:opacity-50'

/** After the last meal already there, so both stay and the new one comes second. */
const nextPosition = (meals) => meals.reduce((max, m) => Math.max(max, (m.position ?? 0) + 1), 0)

/** Step 3: it's in the Cookbook. Cook it soon? */
export default function SavedStep({ userId, active, recipe, onAnother }) {
  const [nights, setNights] = useState(null) // { dates, meals, today } while the sheet is open
  const [planned, setPlanned] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const working = useRef(false)

  // One tap at a time: a second tap while the first is saving does nothing.
  const run = async (action) => {
    if (working.current) return
    working.current = true
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      console.error('[AddRecipe] planning failed:', err?.message || err)
      setError('Couldn’t add it to the plan. Try again.')
    } finally {
      working.current = false
      setBusy(false)
    }
  }

  const openNights = () => run(async () => {
    const today = formatLocalDate()
    const weeks = await Promise.all([today, shiftWeek(today, 1)].map((d) => loadWeek(supabase, userId, d)))
    const dates = weeks.flatMap((w) => shownDates({ ...w, mealDates: w.meals.map((m) => m.planned_on) }))
    setNights({ today, dates: dates.filter((d) => d >= today), meals: weeks.flatMap((w) => w.meals) })
  })

  // `others`: the meals already there. `where`: how to say it once it's added.
  const add = async (plannedOn, others, where) => {
    await addMeal(supabase, userId, { plannedOn, name: recipe.name, vaultId: recipe.id, position: nextPosition(others) })
    setPlanned(where)
  }

  const chooseNight = (date) => {
    const { weekday, monthDay } = dateLabel(date)
    const others = nights.meals.filter((m) => m.planned_on === date)
    setNights(null)
    return run(() => add(date, others, `on ${weekday}, ${monthDay}`))
  }

  const chooseMaybe = () =>
    run(async () => add(null, await loadMaybeList(supabase, userId), 'on the Maybe list'))

  return (
    <div className="space-y-5">
      <div role="status" className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-2xl py-4 px-5 text-green-700">
        <Check size={18} aria-hidden="true" className="shrink-0" />
        <span className="font-semibold">
          {recipe.name} is {planned ? planned : 'in your Cookbook'}
        </span>
      </div>

      {!planned && (
        <div className="space-y-2">
          <h2 className="section-heading">Cook it soon?</h2>
          <div className="card !p-0 divide-y divide-cream-100 overflow-hidden">
            <button type="button" onClick={openNights} disabled={busy} className={ROW}>
              <CalendarPlus size={22} aria-hidden="true" className="text-brand-600 shrink-0" />
              <span className="flex-1">
                <span className="block font-semibold text-gray-900">Pick a night</span>
                <span className="helper-text block">This week or next</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" className="text-gray-500 shrink-0" />
            </button>
            <button type="button" onClick={chooseMaybe} disabled={busy} className={ROW}>
              <Bookmark size={22} aria-hidden="true" className="text-brand-600 shrink-0" />
              <span className="flex-1">
                <span className="block font-semibold text-gray-900">Put it on the Maybe list</span>
                <span className="helper-text block">It waits on the Prep Table</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" className="text-gray-500 shrink-0" />
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}

      <button type="button" onClick={onAnother} className="btn-secondary">Add another recipe</button>

      <DayChoiceSheet
        meal={active && nights ? { name: recipe.name } : null}
        dates={nights?.dates ?? []}
        today={nights?.today ?? ''}
        onChoose={chooseNight}
        onClose={() => setNights(null)}
      />
    </div>
  )
}

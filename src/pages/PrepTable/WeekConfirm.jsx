import { useState } from 'react'
import { Check, Clock, Loader2, ShoppingCart } from 'lucide-react'
import { formatLocalDate } from '../../lib/dateUtils'
import { dateLabel } from './labels'

/** "Tue Nov 10", "Tue Nov 10 and Thu Nov 12", "Mon, Tue and Thu" style list. */
function listDays(dates) {
  const names = dates.map((d) => `${dateLabel(d).weekday} ${dateLabel(d).monthDay}`)
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/**
 * "Changed since you confirmed" — shown at the top of a confirmed week after
 * a meal in it was added, removed, renamed or moved (PRD-008 §4.5). An offer,
 * never a block: she can update the list or keep it.
 */
export function ChangedBanner({ busy, notes = [], onUpdate, onKeep }) {
  // Who's ready: when the other person changed a day after saying done, the
  // banner says who changed what (the same note her ready card showed).
  return (
    <section aria-label="Changed since you confirmed"
      className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3">
      {notes.length > 0 ? (
        <p className="text-sm font-semibold text-amber-900">
          {notes.join(' ')} Update the grocery list?
        </p>
      ) : (
        <p className="text-sm font-semibold text-amber-900">
          This week changed since you confirmed it. Update the grocery list?
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={onUpdate} disabled={busy} className="btn-primary flex-1 py-3">
          Update list
        </button>
        <button type="button" onClick={onKeep} disabled={busy} className="btn-secondary flex-1 py-3">
          Keep as is
        </button>
      </div>
    </section>
  )
}

/**
 * The end of the week: "Confirm the week" (her final say, PRD-008 goal 3),
 * then the confirmed stamp and the grocery list.
 *
 * Empty nights are told, never blocking (§4.4): with an empty day still
 * showing, the first tap explains and offers "Confirm anyway" / "Not yet".
 */
/** "Matt" / "Matt and Sam" */
function names(list) {
  return list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
}

export default function WeekConfirm({
  confirmation, canConfirm, emptyDays = [], emptyDetails = null, busy, making, notice,
  waitingOn = null, othersDone = [], listWillUse = [],
  onConfirm, onMakeList, onOpenList,
}) {
  const [asking, setAsking] = useState(false)

  if (making) {
    return (
      <div role="status" className="card p-4 flex items-center justify-center gap-2 text-gray-900">
        <Loader2 size={18} className="animate-spin text-brand-600" aria-hidden="true" />
        <span className="font-medium">Making the grocery list…</span>
      </div>
    )
  }

  if (confirmation) {
    const on = dateLabel(formatLocalDate(new Date(confirmation.confirmed_at)))
    return (
      <section aria-label="Week confirmed" className="card p-4 space-y-3">
        <p className="flex items-center gap-2 font-semibold text-gray-900">
          <span className="w-6 h-6 rounded-full bg-brand-600 text-white flex items-center justify-center shrink-0">
            <Check size={14} strokeWidth={3} aria-hidden="true" />
          </span>
          Confirmed {on.weekday} {on.monthDay}
        </p>
        {notice && <p className="helper-text">{notice}</p>}
        {confirmation.grocery_list_id ? (
          <button type="button" onClick={onOpenList} disabled={busy}
            className="btn-secondary py-3 flex items-center justify-center gap-2">
            <ShoppingCart size={18} aria-hidden="true" /> Grocery list
          </button>
        ) : (
          <button type="button" onClick={onMakeList} disabled={busy}
            className="btn-secondary py-3 flex items-center justify-center gap-2">
            <ShoppingCart size={18} aria-hidden="true" /> Make the grocery list
          </button>
        )}
      </section>
    )
  }

  if (!canConfirm) return null

  if (asking && emptyDays.length > 0) {
    // Phase 3: someone's empty night is named as theirs ("Tue is Matt's
    // night. Nothing picked yet."); ordinary empty days read as before.
    const details = emptyDetails ?? emptyDays.map((date) => ({ date, who: null }))
    const plain = details.filter((d) => !d.who).map((d) => d.date)
    const nights = details.filter((d) => d.who)
    const one = emptyDays.length === 1
    const waitFor = nights.find((d) => d.who !== 'you')?.who
    return (
      <section aria-label="Confirm the week" className="card p-4 space-y-3">
        {nights.length > 0 && (
          <ul className="text-sm text-gray-900 space-y-1">
            {nights.map(({ date, who }) => (
              <li key={date}>
                <strong>{dateLabel(date).weekday} {dateLabel(date).monthDay}</strong> is {who === 'you' ? 'your' : `${who}’s`} night. Nothing picked yet.
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-gray-900">
          {plain.length > 0 && <>{listDays(plain)} {plain.length === 1 ? 'has' : 'have'} no meal yet. </>}
          The grocery list will skip {one ? 'it' : 'them'}.
        </p>
        <div className="flex gap-2">
          <button type="button" disabled={busy} className="btn-primary flex-1 py-3"
            onClick={() => { setAsking(false); onConfirm() }}>
            Confirm anyway
          </button>
          <button type="button" onClick={() => setAsking(false)} className="btn-secondary flex-1 py-3">
            {waitFor ? `Wait for ${waitFor}` : 'Not yet'}
          </button>
        </div>
      </section>
    )
  }

  const start = () => (emptyDays.length > 0 ? setAsking(true) : onConfirm())

  // Who's ready: someone with handed-over nights hasn't said done yet. Say
  // so, and keep Confirm one tap away (never blocking, Matt 2026-11-29).
  if (waitingOn) {
    return (
      <div className="flex flex-col items-center gap-1">
        <p role="status"
          className="w-full min-h-[48px] rounded-2xl bg-cream-100 text-gray-700 font-semibold flex items-center justify-center gap-2">
          <Clock size={18} aria-hidden="true" /> Waiting on {waitingOn}
        </p>
        <button type="button" disabled={busy} onClick={start}
          className="min-h-[44px] px-3 text-sm font-semibold uppercase tracking-wider text-brand-600">
          Confirm anyway
        </button>
      </div>
    )
  }

  // Everyone else is done (or changed something since): say what Confirm will use.
  const note = listWillUse.length
    ? `The grocery list will use ${names(listWillUse)}.`
    : othersDone.length
      ? `${names(othersDone)} ${othersDone.length === 1 ? 'is' : 'are'} done. Confirming makes the grocery list.`
      : null

  return (
    <div className="flex flex-col gap-2">
      <button type="button" disabled={busy} className="btn-primary py-3 flex items-center justify-center gap-2"
        onClick={start}>
        <Check size={18} aria-hidden="true" /> Confirm the week
      </button>
      {note && <p className="helper-text text-center">{note}</p>}
    </div>
  )
}

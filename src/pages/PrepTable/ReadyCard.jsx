import { ArrowRightLeft, Check, Clock } from 'lucide-react'

/**
 * "Who's ready" (design A, Matt 2026-11-29). A small card at the top of the
 * week: one row per person, with how many of their nights are picked and a
 * status pill — Picking (dashed), Waiting on you, or Done. The person with
 * handed-over nights gets "I'm done picking"; once done, "Not done yet"
 * undoes it. A change the other person made after saying done shows as a
 * note under the rows ("Thu: Matt swapped Shrimp fried rice for Chicken
 * curry."). It never blocks anything: Confirm stays available.
 *
 * `ready` is readyCard() from src/lib/weekReady.js.
 */
function Pill({ status }) {
  if (status === 'done') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-brand-500 px-3 py-1 text-sm font-semibold text-white whitespace-nowrap">
        <Check size={14} strokeWidth={3} aria-hidden="true" /> Done
      </span>
    )
  }
  if (status === 'waiting') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-600 whitespace-nowrap">
        <Clock size={14} aria-hidden="true" /> Waiting on you
      </span>
    )
  }
  return (
    <span className="inline-flex items-center rounded-full border-2 border-dashed border-gray-500 px-3 py-1 text-sm font-semibold text-gray-700 whitespace-nowrap">
      Picking
    </span>
  )
}

export default function ReadyCard({ ready, notes = [], busy = false, onDone, onNotDone }) {
  if (!ready?.show) return null
  const other = ready.people.find((p) => p.label !== 'You')?.label ?? 'Your partner'
  return (
    <section aria-label="Who's ready" className="card p-3 space-y-2">
      <h2 className="section-heading">Who’s ready</h2>
      <ul className="space-y-2">
        {ready.people.map((p) => (
          <li key={p.userId} className="flex items-center gap-3" data-testid={`ready-${p.label}`}>
            <span aria-hidden="true"
              className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-sm font-semibold ${
                p.label === 'You' ? 'bg-brand-50 text-brand-600' : 'bg-cream-100 text-gray-900'}`}>
              {p.initial}
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-900">{p.label}</p>
              <p className="text-sm text-gray-700">{p.sub}</p>
            </div>
            <Pill status={p.status} />
          </li>
        ))}
      </ul>

      {notes.length > 0 && (
        <ul role="status" className="space-y-1">
          {notes.map((text) => (
            <li key={text} className="flex items-start gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-gray-900">
              <ArrowRightLeft size={16} className="mt-0.5 shrink-0 text-brand-600" aria-hidden="true" />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      )}

      {ready.canMarkDone && !ready.viewerDone && (
        <>
          <button type="button" onClick={onDone} disabled={busy}
            className="btn-primary py-3 flex items-center justify-center gap-2">
            <Check size={18} strokeWidth={2.5} aria-hidden="true" /> I’m done picking
          </button>
          <p className="helper-text text-center">{other} sees you’re done. You can still swap a meal after.</p>
        </>
      )}
      {ready.canMarkDone && ready.viewerDone && (
        <button type="button" onClick={onNotDone} disabled={busy}
          className="w-full min-h-[44px] text-sm font-semibold text-brand-600">
          Not done yet
        </button>
      )}
    </section>
  )
}

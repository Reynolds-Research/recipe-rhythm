import { useState } from 'react'
import { Check, ShoppingBag } from 'lucide-react'
import { WHOLE_FOODS_LIST_URL, amazonIngredients, wholeFoodsPageUrl } from '../../lib/amazonHandoff'
import { isNativeApp } from '../../lib/nativeApp'

// Which list was sent, and when. Kept on this phone because Amazon opens over
// the app and the phone may close it meanwhile; without this she would come
// back to a fresh "Send" button and could fill her cart twice.
const SENT_KEY = 'rr_whole_foods_sent'

function readSentAt(listId) {
  try {
    const saved = JSON.parse(localStorage.getItem(SENT_KEY))
    const at = saved?.listId === listId ? new Date(saved.at) : null
    return at && !Number.isNaN(at.getTime()) ? at : null
  } catch {
    return null
  }
}

function saveSentAt(listId, at) {
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify({ listId, at: at.toISOString() }))
  } catch { /* private browsing or full storage: it is only a reminder */ }
}

/** "at 11:40 AM" today; "on Tue at 11:40 AM" any other day. */
function sentWhen(at) {
  const time = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  if (at.toDateString() === new Date().toDateString()) return `at ${time}`
  return `on ${at.toLocaleDateString('en-US', { weekday: 'short' })} at ${time}`
}

/**
 * "Send to Whole Foods": hands the list to Amazon, which fills her Whole Foods
 * cart in a new tab. A plain web form, so it runs in her own signed-in
 * browser. We can't see what Amazon found, hence the "Item not found" note.
 *
 * One form for both looks, on purpose: if React swapped the form out as it is
 * being sent, the browser would drop the send.
 *
 * In the iPhone app a form can't leave for Safari with its contents, so there
 * the list goes through our own page (wholeFoodsPageUrl) instead.
 *
 * Mount with key={listId}, so a new list starts unsent.
 */
export default function WholeFoodsBar({ listId, items, disabled = false }) {
  const [sentAt, setSentAt] = useState(() => readSentAt(listId))

  const onSubmit = (e) => {
    if (isNativeApp()) {
      e.preventDefault()
      window.open(wholeFoodsPageUrl(items), '_blank')
    }
    const now = new Date()
    saveSentAt(listId, now)
    setSentAt(now)
  }

  return (
    <form
      method="POST" action={WHOLE_FOODS_LIST_URL} target="_blank" rel="noopener"
      onSubmit={onSubmit}
      className="bg-white border-t border-cream-200 px-6 pt-4"
    >
      <input type="hidden" name="ingredients" value={amazonIngredients(items)} />
      {sentAt ? (
        <div className="flex gap-3 pb-2">
          <Check size={20} className="text-brand-600 shrink-0 mt-1" aria-hidden="true" />
          <div role="status">
            <p className="font-semibold text-gray-900">Sent to Whole Foods {sentWhen(sentAt)}</p>
            <p className="helper-text">If Amazon says “Item not found”, search for that item there.</p>
            <button
              type="submit" disabled={disabled}
              className="inline-flex items-center min-h-[44px] text-sm font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50"
            >
              Send again
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 pb-4">
          <button type="submit" disabled={disabled} className="btn-primary flex items-center justify-center gap-2">
            <ShoppingBag size={20} aria-hidden="true" />
            Send to Whole Foods
          </button>
          <p className="helper-text text-center">Opens your cart on Amazon. Nothing is ordered yet.</p>
        </div>
      )}
    </form>
  )
}

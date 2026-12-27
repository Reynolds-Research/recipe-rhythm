import { useState } from 'react'
import { Check, Plus, Sparkles, X, ArrowRightLeft, RefreshCw, GripVertical, User } from 'lucide-react'
import { useDndContext, useDraggable, useDroppable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { dateLabel } from './labels'
import { dayDropId, mealDragId, slotDropId } from './dragDrop'
import { ADD_ON_MAX } from '../../lib/constants'
import { isNightOff } from '../../lib/groceryRecipes'
import NightOffIcon from './NightOffIcon'

// Keep a press inside the add-on field from starting a drag of the card
// (dnd-kit's mouse sensor listens to mousedown, the touch sensor to touchstart).
const stop = (e) => e.stopPropagation()
const stayPut = { onPointerDown: stop, onMouseDown: stop, onTouchStart: stop }

/**
 * The add-on on a recipe meal ("Meal shapes", 2026-11-14): a quiet text action
 * under the name — "+ add something" — that opens one small field. Shown as
 * "+ shrimp" once saved (tap it to change or clear it). Only `add_on` is
 * saved; the recipe link stays as it is, and nothing goes in the cookbook.
 * Kept small on purpose (Matt): a text action, no big button, no dashed box.
 */
function AddOn({ meal, canEdit, busy, onSave }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const open = () => { setText(meal.add_on ?? ''); setEditing(true) }
  const save = async () => {
    const ok = await onSave(meal, text)
    if (ok !== false) setEditing(false)
  }

  if (editing) {
    return (
      <form
        {...stayPut}
        onSubmit={(e) => { e.preventDefault(); save() }}
        className="mt-1 flex items-center gap-1"
      >
        <span className="text-sm font-normal text-gray-700" aria-hidden="true">+</span>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') setEditing(false) }}
          maxLength={ADD_ON_MAX}
          placeholder="shrimp, garlic bread…"
          aria-label={`Add something to ${meal.name}`}
          autoFocus
          // 16px on phones: iPhone zooms the whole page into any text box under
          // 16px and stays zoomed — her sheet ran off the screen (2026-11-15).
          // Same rule as the app's .input-base (text-base sm:text-sm).
          className="flex-1 min-w-0 min-h-[36px] rounded-lg border border-cream-200 bg-white px-2 text-base sm:text-sm font-normal text-gray-900"
        />
        <button type="submit" disabled={busy} aria-label="Save"
          className="w-11 h-11 shrink-0 flex items-center justify-center text-brand-600">
          <Check size={18} strokeWidth={2.5} />
        </button>
        <button type="button" onClick={() => setEditing(false)} aria-label="Cancel"
          className="w-11 h-11 shrink-0 flex items-center justify-center text-gray-700">
          <X size={16} />
        </button>
      </form>
    )
  }

  if (meal.add_on) {
    if (!canEdit) return <span className="block text-sm font-normal text-gray-700">+ {meal.add_on}</span>
    return (
      <button type="button" onClick={open} disabled={busy}
        aria-label={`Change ${meal.add_on} on ${meal.name}`}
        className="block -my-2 min-h-[44px] text-left text-sm font-normal text-gray-700">
        + {meal.add_on}
      </button>
    )
  }

  // Offered only on a cookbook recipe: a one-off meal is already whatever she typed.
  if (!canEdit || !meal.vault_id) return null
  return (
    <button type="button" onClick={open} disabled={busy}
      className="block -my-2 min-h-[44px] text-left text-sm font-normal text-brand-600">
      + add something
    </button>
  )
}

/**
 * One planned meal, which can be picked up and dropped on another day — and
 * is itself a drop target: drop another meal on it and the two swap.
 * The whole card is the handle for mouse and touch (press and hold), like
 * the old Prep Table. Keyboard dragging starts only from the grip, so Space
 * / Enter on the buttons inside still press those buttons.
 * A night off ("Eating out", "Leftovers") is the same card, quieter: outlined,
 * with an icon, and nothing about cooking.
 */
function DraggableMeal({ meal, isPast, isToday, busy, pickedBy, onToggleCooked, onMove, onRemove, onSaveAddOn }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: mealDragId(meal.id),
    disabled: busy,
  })
  const nightOff = isNightOff(meal)
  const { onKeyDown, ...pointerListeners } = listeners ?? {}
  // The card is also a drop target: dropping another meal here swaps the two.
  const { setNodeRef: setDropRef, isOver: swapHere } = useDroppable({ id: slotDropId(meal.id) })
  const setRefs = (node) => { setNodeRef(node); setDropRef(node) }
  const style = {
    transform: CSS.Translate.toString(transform),
    zIndex: isDragging ? 50 : undefined,
    WebkitTouchCallout: 'none', // long-press drags; no iOS callout menu
  }
  return (
    <div
      ref={setRefs}
      style={style}
      {...pointerListeners}
      data-testid={`meal-${meal.id}`}
      data-swap-target={(swapHere && !isDragging) || undefined}
      className={`relative flex items-center gap-1 rounded-xl px-1 py-1 min-h-[48px] select-none cursor-grab active:cursor-grabbing border-2 transition-[background-color,border-color,box-shadow] ${
        isDragging ? 'border-brand-500 bg-brand-50 shadow-lg'
          : swapHere ? 'border-transparent bg-brand-100'
          : nightOff ? 'border-cream-200 bg-white'
          : 'border-transparent bg-cream-50'
      }`}
    >
      <span
        {...attributes}
        onKeyDown={onKeyDown}
        aria-label={`Drag ${meal.name} to another day`}
        className="w-11 h-11 shrink-0 flex items-center justify-center text-gray-700 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      >
        <GripVertical size={20} strokeWidth={2.25} />
      </span>
      {nightOff && <NightOffIcon name={meal.name} className="text-gray-700 mr-1" />}
      {(isPast || isToday) && !nightOff && (
        <button
          type="button"
          role="checkbox"
          aria-checked={meal.cooked}
          aria-label={`Cooked ${meal.name}`}
          disabled={busy}
          onClick={() => onToggleCooked(meal)}
          className="w-11 h-11 shrink-0 flex items-center justify-center"
        >
          <span className={`w-8 h-8 rounded-full border-2 flex items-center justify-center ${
            meal.cooked ? 'bg-brand-600 border-brand-600 text-white' : 'border-cream-200 bg-white text-transparent'
          }`}>
            <Check size={16} strokeWidth={3} />
          </span>
        </button>
      )}
      <span className={`flex-1 min-w-0 font-medium ${nightOff || (isPast && !meal.cooked) ? 'text-gray-700' : 'text-gray-900'}`}>
        {meal.name}
        <AddOn meal={meal} canEdit={!isPast && Boolean(onSaveAddOn)} busy={busy} onSave={onSaveAddOn} />
        {isPast && !meal.cooked && !nightOff && <span className="block text-xs text-gray-700">Not cooked</span>}
        {pickedBy && <span className="block text-sm font-normal text-gray-700">{pickedBy}</span>}
      </span>
      <button type="button" onClick={() => onMove(meal)} disabled={busy} aria-label={`Move ${meal.name}`}
        className="w-11 h-11 flex items-center justify-center text-gray-700 hover:text-brand-600">
        <ArrowRightLeft size={16} />
      </button>
      <button type="button" onClick={() => onRemove(meal)} disabled={busy} aria-label={`Remove ${meal.name}`}
        className="w-11 h-11 flex items-center justify-center text-gray-700 hover:text-red-700">
        <X size={18} />
      </button>
    </div>
  )
}

/**
 * While a meal is dragged over this day: the name of the meal it would swap
 * with (the card under the pointer, or the day's only meal), else null. Shown
 * in the day's header because the dragged card covers the target card itself.
 */
function swapTargetName({ active, over }, date, meals) {
  if (!active || !over) return null
  const dragged = String(active.id).replace(/^meal:/, '')
  const target = String(over.id)
  if (target.startsWith('slot:')) {
    const m = meals.find((x) => x.id === target.slice(5))
    return m && m.id !== dragged ? m.name : null
  }
  if (target === dayDropId(date) && meals.length === 1 && meals[0].id !== dragged) return meals[0].name
  return null
}

/**
 * Whose night it is, in the day's header (phase 3): a filled chip when the
 * night is handed over (tap to take it back), else "Give to Matt" on days
 * from today on. Nothing when there's nobody to give it to.
 */
function NightButton({ label, giveLabel, isPast, busy, weekday, onToggle }) {
  // A past night is history: shown, not changed.
  if (label && isPast) {
    return (
      <span className="min-h-[44px] px-3 rounded-full bg-cream-100 text-gray-700 text-sm font-semibold inline-flex items-center gap-1.5">
        <User size={14} strokeWidth={2.5} aria-hidden="true" /> {label}
      </span>
    )
  }
  if (label) {
    return (
      <button type="button" onClick={onToggle} disabled={busy}
        aria-label={`${label} on ${weekday}. Tap to take it back`}
        className="min-h-[44px] px-3 rounded-full bg-brand-600 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
        <User size={14} strokeWidth={2.5} aria-hidden="true" /> {label}
      </button>
    )
  }
  if (!giveLabel || isPast) return null
  return (
    <button type="button" onClick={onToggle} disabled={busy}
      aria-label={`${giveLabel}: ${weekday}`}
      className="min-h-[44px] px-3 rounded-full border border-cream-200 bg-white text-gray-700 text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
      <User size={14} strokeWidth={2.5} aria-hidden="true" /> {giveLabel}
    </button>
  )
}

/**
 * One day of the week: its meals, or for an empty day "+ add" and "✨ suggest".
 * Must sit inside the page's <DndContext>: meals can be dragged onto any day.
 * A ✨ proposal shows dashed with ✓ (save it) / ↻ (another) / ✕ (not this) —
 * it isn't saved until ✓ (D3). Past days read as history: cooked or not.
 */
export default function DayRow({
  date,
  today,
  meals = [],
  proposal = null,
  canSuggest = true,
  busy = false,
  onAdd,
  onSuggest,
  onAccept,
  onDismiss,
  onToggleCooked,
  onMove,
  onRemove,
  onSaveAddOn,           // (meal, text) → saves "+ shrimp" on that meal ('' clears it)
  nightLabel = null,     // "Matt's night" / "Your night" / null (phase 3)
  giveLabel = null,      // "Give to Matt" / null
  onToggleNight,
  pickedBy = () => null, // meal → "Matt picked this" / null
  highlight = null,      // 'changed' (the other person changed it after "done") | 'last' (your last pick) | null
}) {
  const { weekday, monthDay } = dateLabel(date)
  const mine = nightLabel === 'Your night'
  const theirs = Boolean(nightLabel) && !mine
  const isPast = date < today
  const isToday = date === today
  const empty = meals.length === 0
  // The whole day is a drop target; a soft tint shows it while a meal hovers
  // over it (kept subtle on purpose — Matt, 2026-11-04).
  const { setNodeRef, isOver } = useDroppable({ id: dayDropId(date) })
  const swapName = swapTargetName(useDndContext(), date, meals)

  return (
    <section
      ref={setNodeRef}
      aria-label={`${weekday} ${monthDay}`}
      data-date={date}
      data-drop-over={isOver || undefined}
      data-highlight={highlight || undefined}
      className={`card p-3 space-y-2 transition-colors ${isOver ? 'bg-brand-50' : ''} ${(mine && empty && !isPast) || highlight ? 'border-2 border-brand-600' : ''}`}
    >
      <header className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-gray-900">
          {weekday} <span className="font-medium text-gray-700">{monthDay}</span>
          {isToday && <span className="ml-2 text-xs font-bold uppercase tracking-wider text-brand-600">Today</span>}
        </h3>
        {swapName && (
          <span className="text-sm font-semibold text-brand-600" data-testid="swap-hint">⇄ Swap with {swapName}</span>
        )}
        {!swapName && (
          <span className="flex items-center gap-1">
            <NightButton label={nightLabel} giveLabel={giveLabel} isPast={isPast} busy={busy}
              weekday={weekday} onToggle={onToggleNight} />
            {!empty && (
              <button type="button" onClick={onAdd} disabled={busy} aria-label={`Add another meal on ${weekday}`}
                className="btn-icon shadow-none">
                <Plus size={18} />
              </button>
            )}
          </span>
        )}
      </header>

      {meals.map((meal) => (
        <DraggableMeal key={meal.id} meal={meal} isPast={isPast} isToday={isToday} busy={busy}
          pickedBy={pickedBy(meal)} onToggleCooked={onToggleCooked} onMove={onMove} onRemove={onRemove}
          onSaveAddOn={onSaveAddOn} />
      ))}

      {empty && mine && !isPast && <p className="font-semibold text-gray-900">Pick something</p>}
      {empty && !mine && highlight === 'last' && <p className="font-semibold text-gray-900">Your last pick</p>}

      {empty && theirs && !isPast && (
        <div className="rounded-xl border-2 border-dashed border-cream-200 px-3 py-2 min-h-[48px] flex flex-col justify-center">
          <span className="font-medium text-gray-900">{nightLabel.replace(/'s night$/, '')}’s picking</span>
          <span className="text-sm text-gray-700">It shows on their phone too. Tap “{nightLabel}” to take it back.</span>
        </div>
      )}

      {empty && proposal && !(theirs && !isPast) && (
        <div className="flex items-center gap-2 rounded-xl border-2 border-dashed border-brand-200 bg-brand-50 px-3 py-2 min-h-[48px]">
          <Sparkles size={16} className="shrink-0 text-brand-600" aria-hidden="true" />
          <span className="flex-1 min-w-0 font-medium text-gray-900">
            {proposal.name}
            <span className="block text-xs text-gray-700">Suggestion · not saved yet</span>
          </span>
          <button type="button" onClick={onAccept} disabled={busy} aria-label={`Keep ${proposal.name}`}
            className="w-11 h-11 rounded-full bg-brand-500 text-white flex items-center justify-center">
            <Check size={18} strokeWidth={3} />
          </button>
          <button type="button" onClick={onSuggest} disabled={busy} aria-label="Suggest something else"
            className="w-11 h-11 flex items-center justify-center text-gray-700 hover:text-brand-600">
            <RefreshCw size={16} />
          </button>
          <button type="button" onClick={onDismiss} disabled={busy} aria-label={`Not ${proposal.name}`}
            className="w-11 h-11 flex items-center justify-center text-gray-700 hover:text-red-700">
            <X size={18} />
          </button>
        </div>
      )}

      {empty && !proposal && !(theirs && !isPast) && (
        <div className="flex gap-2">
          <button type="button" onClick={onAdd} disabled={busy}
            className="flex-1 min-h-[44px] rounded-xl border-2 border-dashed border-cream-200 text-brand-600 font-semibold text-sm">
            + add
          </button>
          {!isPast && (
            <button type="button" onClick={onSuggest} disabled={busy || !canSuggest}
              className="flex-1 min-h-[44px] rounded-xl border-2 border-dashed border-cream-200 text-brand-600 font-semibold text-sm disabled:text-gray-500">
              ✨ suggest
            </button>
          )}
        </div>
      )}
    </section>
  )
}

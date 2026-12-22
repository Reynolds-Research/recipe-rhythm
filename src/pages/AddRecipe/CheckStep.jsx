import { useState } from 'react'
import { ScanText } from 'lucide-react'
import { PREP_TIME_BUCKETS, bucketForMinutes } from '../../lib/constants'
import { ingredientLine, shortLink } from '../Vault/recipeSourceHelpers'
import RecipeDetailsFields from '../Vault/RecipeDetailsFields'
import { FileInput } from './FindStep'

const SHOWN = 5

/** The tags filled in for her, as short labels. */
function tagsOf(draft) {
  const time = PREP_TIME_BUCKETS.find((b) => b.id === bucketForMinutes(draft.prepTimeMinutes))?.label
  return [
    draft.cuisineType, draft.flavorProfile, ...draft.proteins, draft.cookingMethod, draft.mainCarb,
    ...draft.dietaryTags, time,
  ].filter(Boolean)
}

function AddScreenshots({ onFiles }) {
  return (
    <label className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-semibold text-brand-600 cursor-pointer rounded-lg focus-within:ring-2 focus-within:ring-brand-300">
      <ScanText size={16} aria-hidden="true" />
      Add screenshots
      <FileInput label="Add screenshots" multiple onFiles={onFiles} />
    </label>
  )
}

function Ingredients({ ingredients, onFiles }) {
  const [all, setAll] = useState(false)
  const list = ingredients?.ingredients_structured ?? []
  const guess = ingredients?.ingredients_source === 'estimated'

  if (list.length === 0) {
    return (
      <div className="card">
        <p className="font-semibold text-gray-900">No ingredients yet</p>
        <AddScreenshots onFiles={onFiles} />
      </div>
    )
  }
  return (
    <div className="card space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold text-gray-900">{list.length} {list.length === 1 ? 'ingredient' : 'ingredients'}</p>
        {ingredients.servings && <p className="text-sm text-gray-900">Serves {ingredients.servings}</p>}
      </div>
      {guess && <p className="text-sm text-amber-800">Amounts are a guess</p>}
      <ul className="list-disc pl-5 text-sm text-gray-900 space-y-1">
        {(all ? list : list.slice(0, SHOWN)).map((i, n) => <li key={n}>{ingredientLine(i)}</li>)}
      </ul>
      <div className="flex flex-wrap gap-x-5">
        {list.length > SHOWN && (
          <button type="button" onClick={() => setAll((a) => !a)} className="min-h-[44px] text-sm font-semibold text-brand-600">
            {all ? 'Show fewer' : `Show all ${list.length}`}
          </button>
        )}
        {guess && <AddScreenshots onFiles={onFiles} />}
      </div>
    </div>
  )
}

/** Step 2: what was read. Nothing is saved until she taps Save. */
export default function CheckStep({
  draft, message, error, duplicate, busy, extrasByCategory, onAddExtra, photoUrl,
  onPhoto, onChange, onFiles, onSave, onPlanDuplicate, onBack,
}) {
  const [details, setDetails] = useState(false)
  const tags = tagsOf(draft)

  return (
    // While it saves, nothing here can be changed.
    <fieldset disabled={busy} className="space-y-5 min-w-0">
      {message && <p role="status" className="text-sm text-amber-800">{message}</p>}

      <div className="space-y-2">
        <label htmlFor="recipe-name" className="section-heading block">Name</label>
        <input
          id="recipe-name"
          type="text"
          value={draft.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="What’s it called?"
          className="input-base"
        />
        {draft.recipeUrl && <p className="helper-text truncate">From {shortLink(draft.recipeUrl)}</p>}
      </div>

      <Ingredients ingredients={draft.ingredients} onFiles={onFiles} />

      <div className="space-y-2">
        {tags.length > 0 && !details && (
          <>
            <h2 className="section-heading">Filled in for you</h2>
            <ul className="flex flex-wrap gap-2">
              {tags.map((t) => (
                <li key={t} className="px-3 py-1 rounded-full bg-white border border-cream-200 text-sm text-gray-900">{t}</li>
              ))}
            </ul>
          </>
        )}
        <button
          type="button"
          onClick={() => setDetails((d) => !d)}
          aria-expanded={details}
          className="min-h-[44px] text-sm font-semibold text-brand-600"
        >
          {details ? 'Hide details' : 'Edit details'}
        </button>
        {details && (
          <RecipeDetailsFields
            value={draft}
            onChange={onChange}
            extrasByCategory={extrasByCategory}
            onAddExtra={onAddExtra}
            photoUrl={photoUrl}
            onPhoto={onPhoto}
          />
        )}
      </div>

      {duplicate && (
        <div role="alert" className="card space-y-3">
          <p className="text-gray-900">{duplicate.name} is already in your Cookbook</p>
          <button type="button" onClick={onPlanDuplicate} className="btn-secondary">Plan this one</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}

      <button type="button" onClick={onSave} disabled={!draft.name.trim()} className="btn-primary">
        {busy ? 'Saving…' : 'Save to Cookbook'}
      </button>
      <div className="text-center">
        <button type="button" onClick={onBack} className="btn-text">Back</button>
      </div>
    </fieldset>
  )
}

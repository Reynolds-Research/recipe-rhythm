import { X, Image as ImageIcon } from 'lucide-react'
import ChipPicker from './ChipPicker'
import {
  CUISINE_OPTIONS, FLAVOR_OPTIONS, PROTEIN_OPTIONS,
  COOKING_METHOD_OPTIONS, CARB_OPTIONS, DIETARY_OPTIONS,
  DAIRY_OPTIONS, VEGETABLE_OPTIONS, FRUIT_OPTIONS,
  PREP_TIME_BUCKETS, bucketForMinutes,
} from '../../lib/constants'

const PREP_TIME_LABELS = PREP_TIME_BUCKETS.map(b => b.label)
const labelToStoredValue = (label) =>
  PREP_TIME_BUCKETS.find(b => b.label === label)?.storedValue ?? null
const labelForMinutes = (minutes) => {
  const id = bucketForMinutes(minutes)
  return id == null ? null : PREP_TIME_BUCKETS.find(b => b.id === id)?.label ?? null
}

function FieldSection({ label, children }) {
  return (
    <div className="space-y-2">
      <p className="section-heading">{label}</p>
      {children}
    </div>
  )
}

/**
 * RecipeDetailsFields — a new recipe's tags, prep time, notes and dish photo.
 * It keeps no state of its own ("controlled"): the page owns the draft, and
 * each change comes back as a small patch, e.g. `{ mainCarb: 'Rice' }`.
 *
 * @param {{
 *   value: object,                      a draft (src/lib/recipeDraft.js)
 *   onChange: (patch: object) => void,
 *   extrasByCategory: object, onAddExtra: (category: string, tag: string) => void,
 *   photoUrl: string|null, onPhoto: (file: File|null) => void,
 * }} props
 */
export default function RecipeDetailsFields({ value, onChange, extrasByCategory, onAddExtra, photoUrl, onPhoto }) {
  return (
    <div className="space-y-5">
      {/* Cuisine + Flavor row */}
      <div className="grid grid-cols-2 gap-3">
        <select aria-label="Cuisine" value={value.cuisineType} onChange={(e) => onChange({ cuisineType: e.target.value })} className="input-base text-sm">
          <option value="">Cuisine…</option>
          {CUISINE_OPTIONS.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select aria-label="Flavor" value={value.flavorProfile} onChange={(e) => onChange({ flavorProfile: e.target.value })} className="input-base text-sm">
          <option value="">Flavor…</option>
          {FLAVOR_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
        </select>
      </div>

      <FieldSection label="Protein">
        <ChipPicker options={PROTEIN_OPTIONS} value={value.proteins} onChange={(v) => onChange({ proteins: v })} multi category="proteins" extras={extrasByCategory.proteins || []} onExtraAdded={onAddExtra} />
      </FieldSection>

      <FieldSection label="Cooking method">
        <ChipPicker options={COOKING_METHOD_OPTIONS} value={value.cookingMethod} onChange={(v) => onChange({ cookingMethod: v })} multi={false} category="cooking_method" extras={extrasByCategory.cooking_method || []} onExtraAdded={onAddExtra} />
      </FieldSection>

      <FieldSection label="Main carb">
        <ChipPicker options={CARB_OPTIONS} value={value.mainCarb} onChange={(v) => onChange({ mainCarb: v })} multi={false} category="main_carb" extras={extrasByCategory.main_carb || []} onExtraAdded={onAddExtra} />
      </FieldSection>

      <FieldSection label="Dietary tags">
        <ChipPicker options={DIETARY_OPTIONS} value={value.dietaryTags} onChange={(v) => onChange({ dietaryTags: v })} multi category="dietary_tags" extras={extrasByCategory.dietary_tags || []} onExtraAdded={onAddExtra} />
      </FieldSection>

      <FieldSection label="Dairy">
        <ChipPicker options={DAIRY_OPTIONS} value={value.dairyComponents} onChange={(v) => onChange({ dairyComponents: v })} multi category="dairy_components" extras={extrasByCategory.dairy_components || []} onExtraAdded={onAddExtra} />
      </FieldSection>

      <FieldSection label="Vegetables">
        <ChipPicker options={VEGETABLE_OPTIONS} value={value.vegetables} onChange={(v) => onChange({ vegetables: v })} multi category="vegetables" extras={extrasByCategory.vegetables || []} onExtraAdded={onAddExtra} />
      </FieldSection>

      <FieldSection label="Fruit">
        <ChipPicker options={FRUIT_OPTIONS} value={value.fruits} onChange={(v) => onChange({ fruits: v })} multi category="fruits" extras={extrasByCategory.fruits || []} onExtraAdded={onAddExtra} />
      </FieldSection>

      <FieldSection label="Prep time">
        <ChipPicker
          options={PREP_TIME_LABELS}
          value={labelForMinutes(value.prepTimeMinutes)}
          onChange={(label) => onChange({ prepTimeMinutes: label ? labelToStoredValue(label) : null })}
          multi={false}
          allowCustom={false}
        />
      </FieldSection>

      <FieldSection label="Notes">
        <textarea
          value={value.notes}
          onChange={(e) => onChange({ notes: e.target.value })}
          placeholder="e.g. add more lime next time"
          aria-label="Notes"
          rows={3}
          className="input-base resize-none"
        />
      </FieldSection>

      {/* The dish's photo: optional. Screenshots of the recipe are read before this. */}
      <label className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-semibold text-gray-700 hover:text-gray-900 cursor-pointer">
        <ImageIcon size={14} aria-hidden="true" />
        {photoUrl ? 'Change the photo' : 'Add a photo of the dish (optional)'}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Upload recipe image"
          onChange={(e) => { if (e.target.files?.[0]) onPhoto(e.target.files[0]) }}
        />
      </label>
      {photoUrl && (
        <div className="relative w-fit">
          <img src={photoUrl} alt="The dish" className="h-32 w-32 object-cover rounded-xl shadow-sm border border-cream-200" />
          <button type="button" onClick={() => onPhoto(null)} aria-label="Remove image" className="btn-icon absolute -top-3 -right-3">
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  )
}

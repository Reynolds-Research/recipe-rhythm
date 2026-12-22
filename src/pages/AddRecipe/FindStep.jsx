import { useState } from 'react'
import { Camera, ChevronRight, Link as LinkIcon, Mic, ScanText } from 'lucide-react'
import { REAL_SOURCES } from '../../lib/recipeIngredients'

const TILE = 'flex flex-col items-start gap-1 rounded-2xl bg-brand-600 text-white p-5 text-left shadow-sm active:scale-95 transition-all cursor-pointer focus-within:ring-2 focus-within:ring-brand-300'
const ROW = 'w-full min-h-[44px] flex items-center gap-4 px-5 py-4 text-left cursor-pointer focus-within:bg-cream-50'

/** A file input inside its own label. The value is cleared so the same picture can be picked twice. */
export function FileInput({ label, onFiles, ...props }) {
  return (
    <input
      type="file"
      accept="image/*"
      className="sr-only"
      aria-label={label}
      onChange={(e) => {
        const files = Array.from(e.target.files ?? [])
        e.target.value = ''
        if (files.length) onFiles(files)
      }}
      {...props}
    />
  )
}

function RowText({ title, hint }) {
  return (
    <span className="flex-1 min-w-0">
      <span className="block font-semibold text-gray-900">{title}</span>
      <span className="helper-text block">{hint}</span>
    </span>
  )
}

function amountsLabel(source) {
  if (REAL_SOURCES.includes(source)) return <span className="text-sm text-green-700 shrink-0">Real amounts</span>
  if (source === 'estimated') return <span className="text-sm text-amber-800 shrink-0">Amounts are a guess</span>
  return null
}

/** Step 1: how did she find it? Plus the last few recipes added. */
export default function FindStep({ error, recent, onFiles, onWords, onLink, onOpenRecipe }) {
  const [linkOpen, setLinkOpen] = useState(false)
  const [link, setLink] = useState('')

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}

      <div className="grid grid-cols-2 gap-3">
        <label className={TILE}>
          <ScanText size={28} aria-hidden="true" className="mb-2" />
          <span className="font-semibold">Screenshots</span>
          <span className="text-sm">Instagram, NYT Cooking, anywhere</span>
          <FileInput label="Screenshots" multiple onFiles={onFiles} />
        </label>
        <button type="button" onClick={onWords} className={TILE}>
          <Mic size={28} aria-hidden="true" className="mb-2" />
          <span className="font-semibold">From my head</span>
          <span className="text-sm">Say or type what goes in it</span>
        </button>
      </div>

      <div className="card !p-0 divide-y divide-cream-100 overflow-hidden">
        <div>
          <button type="button" onClick={() => setLinkOpen((o) => !o)} aria-expanded={linkOpen} className={ROW}>
            <LinkIcon size={22} aria-hidden="true" className="text-brand-600 shrink-0" />
            <RowText title="Paste a link" hint="Reads the recipe from the page" />
            <ChevronRight size={18} aria-hidden="true" className={`text-gray-500 shrink-0 transition-transform ${linkOpen ? 'rotate-90' : ''}`} />
          </button>
          {linkOpen && (
            <form
              className="px-5 pb-5 space-y-3"
              onSubmit={(e) => { e.preventDefault(); if (link.trim()) onLink(link) }}
            >
              <input
                type="text"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                autoFocus
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://…"
                aria-label="Recipe link"
                className="input-base"
              />
              <button type="submit" disabled={!link.trim()} className="btn-primary">Next</button>
            </form>
          )}
        </div>
        <label className={ROW}>
          <Camera size={22} aria-hidden="true" className="text-brand-600 shrink-0" />
          <RowText title="Photograph a page" hint="A cookbook, a magazine, a card" />
          <ChevronRight size={18} aria-hidden="true" className="text-gray-500 shrink-0" />
          <FileInput label="Photograph a page" capture="environment" onFiles={onFiles} />
        </label>
      </div>

      {recent.length > 0 && (
        <div className="space-y-2">
          <h2 className="section-heading">Recently added</h2>
          <div className="card !p-0 divide-y divide-cream-100 overflow-hidden">
            {recent.map((r) => (
              <button key={r.id} type="button" onClick={() => onOpenRecipe(r.id)} className={`${ROW} justify-between`}>
                <span className="font-semibold text-gray-900 min-w-0">{r.name}</span>
                {amountsLabel(r.ingredients_source)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

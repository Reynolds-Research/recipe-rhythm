import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import Logo from '../../components/Logo'
import { useLook } from '../../hooks/useLook'
import MealNameConfirmSheet from '../../components/MealNameConfirmSheet'
import { useHaptics } from '../../hooks/useHaptics'
import { normalizeMealName, toTitleCase } from '../../lib/mealNameNormalize'
import {
  EMPTY_DRAFT, clearDraft, draftFromLink, draftFromScreenshots, draftFromWords, loadDraft, saveDraft,
} from '../../lib/recipeDraft'
import { useVault } from '../Vault/useVault'
import FindStep from './FindStep'
import WordsStep from './WordsStep'
import CheckStep from './CheckStep'
import SavedStep from './SavedStep'

/**
 * AddRecipe: add a recipe as she finds it (PRD-009).
 *
 * Mental model: a short hallway with three rooms. Find (how did you find it?),
 * Check (does this look right?), Saved (cook it soon?). Between Find and Check
 * the AI reads what she gave it into a draft (src/lib/recipeDraft.js). Only
 * Save writes to the Cookbook.
 *
 * App keeps this screen running, hidden, while she's on another tab (`active`
 * false), so a reading or a save carries on and she comes back to the same
 * spot. The draft is also kept on the phone, for when iOS closes the app while
 * she's in Instagram.
 *
 * `shared` is something she sent from the iPhone Share menu (readShared in
 * src/lib/nativeApp.js). It's read right away, unless she's partway through
 * another recipe: then she's asked first, so nothing she typed is lost.
 *
 * @param {{ userId: string, active?: boolean, onOpenRecipe: (id: string) => void, shared?: object | null, onSharedDone?: () => void }} props
 */
export default function AddRecipe({ userId, active = true, onOpenRecipe, shared = null, onSharedDone }) {
  const { name: lookName } = useLook()
  const { recipes, addRecipe, extrasByCategory, addExtra, refresh } = useVault(userId)
  const { trigger } = useHaptics()

  const [draft, setDraft] = useState(() => loadDraft(userId))
  const [step, setStep] = useState(draft ? 'check' : 'find') // find | words | check | saved
  const [words, setWords] = useState('')
  const [reading, setReading] = useState(false)
  const [message, setMessage] = useState(null)     // Check: what couldn't be read
  const [error, setError] = useState(null)
  const [readName, setReadName] = useState(null)   // the name as read; edited names get a spelling check
  const [duplicate, setDuplicate] = useState(null) // { id, name } already in the Cookbook
  const [nameConfirm, setNameConfirm] = useState(null) // { original, corrected }
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(null)         // { id, name, existing }
  const [photo, setPhoto] = useState(null)         // { file, url }

  const readSeq = useRef(0)   // Back while reading: the late answer is ignored
  const saving = useRef(false)

  // Leaving after a save: next time starts at Find. (A save that finishes while
  // she's away still says so when she returns.) "Already in your Cookbook" goes
  // too, since she may be off to remove that one.
  const [wasActive, setWasActive] = useState(active)
  if (active !== wasActive) {
    setWasActive(active)
    if (!active && step === 'saved') setStep('find')
    if (!active) setDuplicate(null)
  }

  // Coming back: the newest recipes may have changed in the Cookbook.
  const shownBefore = useRef(false)
  const onScreen = useRef(active)
  useEffect(() => {
    onScreen.current = active
    if (active && shownBefore.current) refresh()
    if (active) shownBefore.current = true
  }, [active, refresh])
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])

  const goTo = (next) => {
    setError(null)
    setMessage(null)
    setDuplicate(null)
    setStep(next)
    if (onScreen.current) window.scrollTo?.(0, 0)
  }

  // `fresh`: a different recipe, so what belonged to the last one goes too.
  const read = async (makeDraft, { fresh = false } = {}) => {
    const seq = ++readSeq.current
    setReading(true)
    setError(null)
    const result = await makeDraft()
    if (seq !== readSeq.current) return
    setReading(false)
    if (!result.ok) {
      if (step === 'words') setStep('find') // the only one of the two that shows errors
      setError(result.message)
      return
    }
    if (fresh) setPhoto(null)
    saveDraft(userId, result.draft)
    // A name the reader gave needs no spelling check; one she typed does.
    if (result.draft.name !== draft?.name) setReadName(result.message ? null : result.draft.name)
    setDraft(result.draft)
    goTo('check')
    setMessage(result.message)
  }

  const cancelReading = () => {
    readSeq.current++
    setReading(false)
  }

  const readSharedItem = () => {
    onSharedDone?.()
    setWords(shared.kind === 'words' ? shared.text : '')
    read(() => ({
      images: () => draftFromScreenshots(shared.files),
      link: () => draftFromLink(shared.url),
      words: () => draftFromWords(shared.text),
    })[shared.kind](), { fresh: true })
  }

  const midRecipe = step === 'check' || step === 'words'
  const freeToRead = !reading && !busy && !midRecipe
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (shared && freeToRead) readSharedItem()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shared, freeToRead])

  const changeDraft = (patch) => {
    const next = { ...draft, ...patch }
    setDraft(next)
    saveDraft(userId, next)
    if ('name' in patch) setDuplicate(null)
  }

  const startOver = (next) => {
    clearDraft(userId)
    setDraft(null)
    setReadName(null)
    setPhoto(null)
    goTo(next)
  }

  const finish = (recipe) => {
    startOver('saved')
    setWords('')
    setSaved(recipe)
  }

  const persist = async (name) => {
    setError(null)
    const result = await addRecipe({ ...draft, name, imageFile: photo?.file ?? null })
    if (result.ok) {
      trigger('success')
      finish({ id: result.id, name: result.name })
    } else if (result.reason === 'duplicate') {
      setDuplicate({ id: result.id, name: result.name })
    } else {
      setError('Couldn’t save it. Your recipe is still here. Try again.')
    }
  }

  // One save at a time, however many times the button is tapped.
  const once = async (action) => {
    if (saving.current) return
    saving.current = true
    setBusy(true)
    try {
      await action()
    } catch (err) {
      console.error('[AddRecipe] save failed:', err?.message || err)
      setError('Couldn’t save it. Your recipe is still here. Try again.')
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  const handleSave = () => once(async () => {
    const name = draft.name.trim()
    if (!name) return
    if (name !== readName) {
      const { corrected, hasChanges } = await normalizeMealName(name)
      if (hasChanges) {
        setNameConfirm({ original: name, corrected })
        return
      }
    }
    await persist(name)
  })

  const confirmName = (name) => {
    setNameConfirm(null)
    return once(() => persist(name))
  }
  const keepName = () => nameConfirm && confirmName(toTitleCase(nameConfirm.original))

  const title = {
    find: 'Found something good?',
    words: 'What goes in it?',
    check: 'Does this look right?',
    saved: saved?.existing ? 'You have this one' : 'Saved',
  }[step]

  return (
    <div className="mobile-screen">
      <div className="bg-cream-100/30 border-b border-cream-100 px-5 py-5 text-center flex flex-col items-center">
        <Logo className="w-8 h-8 mb-2" />
        <h1 className="text-sm text-brand-600 font-bold tracking-widest uppercase">{lookName}</h1>
        <p className="text-lg text-gray-900 mt-1 font-serif italic">{title}</p>
      </div>

      <div className="flex-1 px-5 py-5 pb-28">
        {reading ? (
          <div className="flex flex-col items-center gap-3 py-16">
            <Loader2 size={28} aria-hidden="true" className="animate-spin text-brand-600" />
            <p role="status" className="body-text">Reading…</p>
            <button type="button" onClick={cancelReading} className="btn-text">Back</button>
          </div>
        ) : (
          <>
            {shared && midRecipe && (
              <div role="region" aria-label="Shared recipe" className="card mb-5 space-y-3">
                <p className="body-text">You shared another recipe. Reading it replaces this one, which isn’t saved yet.</p>
                <button type="button" onClick={readSharedItem} disabled={busy} className="btn-primary">Read the new one</button>
                <div className="text-center">
                  <button type="button" onClick={onSharedDone} className="btn-text">Keep this one</button>
                </div>
              </div>
            )}
            {step === 'find' && (
              <FindStep
                error={error}
                recent={recipes.slice(0, 5)}
                onFiles={(files) => read(() => draftFromScreenshots(files))}
                onWords={() => goTo('words')}
                onLink={(url) => read(() => draftFromLink(url))}
                onOpenRecipe={onOpenRecipe}
              />
            )}
            {step === 'words' && (
              <WordsStep
                initialText={words}
                onNext={(text) => { setWords(text); read(() => draftFromWords(text)) }}
                onBack={() => { setWords(''); goTo('find') }}
              />
            )}
            {step === 'check' && (
              <CheckStep
                draft={draft}
                message={message}
                error={error}
                duplicate={duplicate}
                busy={busy}
                extrasByCategory={extrasByCategory}
                onAddExtra={addExtra}
                photoUrl={photo?.url ?? null}
                onPhoto={(file) => setPhoto(file && { file, url: URL.createObjectURL(file) })}
                onChange={changeDraft}
                onFiles={(files) => read(() => draftFromScreenshots(files, { base: draft ?? EMPTY_DRAFT }))}
                onSave={handleSave}
                onPlanDuplicate={() => finish({ ...duplicate, existing: true })}
                onBack={() => startOver(words ? 'words' : 'find')}
              />
            )}
            {step === 'saved' && (
              <SavedStep userId={userId} active={active} recipe={saved} onAnother={() => goTo('find')} />
            )}
          </>
        )}
      </div>

      <MealNameConfirmSheet
        isOpen={active && !!nameConfirm}
        original={nameConfirm?.original || ''}
        corrected={nameConfirm?.corrected || ''}
        onAccept={() => confirmName(nameConfirm.corrected)}
        onReject={keepName}
        onClose={keepName}
      />
    </div>
  )
}

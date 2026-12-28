import { useState } from 'react'
import { Sheet } from 'react-modal-sheet'
import { Loader2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { loadMembers, otherMember } from '../../lib/cookNights'
import { deleteMyAccount } from '../../lib/account'

const WORD = 'DELETE'

/** What happens to the kitchen. `members` is null when it couldn't be read. */
function whatHappens(members, userId) {
  if (!members) return 'If you share your kitchen, it stays with the other person, without your name on it. If you don’t, your recipes, photos, plans and grocery lists are deleted.'
  const other = otherMember(members, userId)
  if (!other) return 'Your recipes, photos, plans, grocery lists and preferences will all be deleted.'
  const name = other.display_name?.trim() || 'the other person in your household'
  return `The kitchen stays with ${name}: recipes, plans and grocery lists, including the ones you added, without your name on them. Your sign-in, your name and your nights to cook will be deleted.`
}

/** Settings → "Delete my account" (PRD-010 2.2). */
export default function DeleteAccount({ user, onDeleted }) {
  const [open, setOpen] = useState(false)
  const [members, setMembers] = useState(undefined) // undefined: still looking
  const [typed, setTyped] = useState('')
  const [status, setStatus] = useState(null) // 'deleting' | 'error' | null
  const deleting = status === 'deleting'

  const start = async () => {
    setTyped('')
    setStatus(null)
    setMembers(undefined)
    setOpen(true)
    setMembers(await loadMembers(supabase, user.id).catch(() => null))
  }

  const close = () => { if (!deleting) setOpen(false) }

  const remove = async (e) => {
    e.preventDefault()
    if (deleting || typed.trim().toUpperCase() !== WORD) return
    setStatus('deleting')
    try {
      await deleteMyAccount()
      onDeleted()
    } catch (err) {
      console.error('[Settings] delete account failed', err)
      setStatus('error')
    }
  }

  return (
    <>
      <button type="button" onClick={start} className="min-h-[44px] text-base font-semibold text-red-700 underline">
        Delete my account
      </button>
      <Sheet isOpen={open} onClose={close} disableDrag={deleting} detent="content">
        <Sheet.Container className="!rounded-t-3xl !bg-cream-50 shadow-2xl border-t border-cream-200">
          <Sheet.Header />
          <Sheet.Content>
            <form onSubmit={remove} className="px-6 pt-2 pb-safe" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
              <div className="space-y-4 pb-6">
                <h2 id="delete-account-title" className="text-xl font-semibold text-gray-900">Delete your account?</h2>
                {user.email && <p className="helper-text">{user.email}</p>}
                {members === undefined
                  ? <Loader2 size={20} className="animate-spin text-brand-600" aria-label="Checking your kitchen" />
                  : <p className="body-text">{whatHappens(members, user.id)}</p>}
                <p className="body-text font-semibold">It happens right away and can’t be undone.</p>
                <label className="block space-y-2">
                  <span className="helper-text">Type {WORD} to confirm</span>
                  <input
                    type="text" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={deleting}
                    autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck="false" className="input-base"
                  />
                </label>
                {status === 'error' && (
                  <p role="alert" className="text-sm text-red-700">Couldn’t delete your account. Check your connection and try again.</p>
                )}
                <button
                  type="submit"
                  disabled={deleting || members === undefined || typed.trim().toUpperCase() !== WORD}
                  className="w-full min-h-[52px] rounded-2xl bg-red-700 text-white font-semibold text-base flex items-center justify-center gap-2 hover:bg-red-800 disabled:bg-gray-200 disabled:text-gray-600 disabled:cursor-not-allowed"
                >
                  {deleting ? <><Loader2 size={18} className="animate-spin" /> Deleting…</> : 'Delete my account'}
                </button>
                <button type="button" onClick={close} disabled={deleting} className="btn-secondary">Keep my account</button>
              </div>
            </form>
          </Sheet.Content>
        </Sheet.Container>
        <Sheet.Backdrop onClick={close} />
      </Sheet>
    </>
  )
}

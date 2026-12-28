import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { AuthScreen, ErrorNote, PasswordField, SubmitButton } from './AuthParts'

/** The last step of "Forgot password": they're signed in, and choose a new one. */
export default function NewPassword({ email, onDone }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy]         = useState(false)
  const [problem, setProblem]   = useState('')

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setProblem('')
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    // "Same as before" means they remembered it: nothing left to do.
    if (!error || error.code === 'same_password') return onDone()
    // Supabase's own words here, because the rules are a setting there.
    setProblem(error.code === 'weak_password' ? error.message : 'We couldn’t save your new password. Try again.')
  }

  return (
    <AuthScreen intro="Choose a new password">
      <form onSubmit={save} className="space-y-4">
        {/* Not shown: tells the phone's password manager which account this is for. */}
        <input type="email" value={email ?? ''} readOnly hidden autoComplete="username" />
        <PasswordField label="New password" value={password} onChange={setPassword} isNew />
        <ErrorNote>{problem}</ErrorNote>
        <SubmitButton busy={busy} busyLabel="Saving…" disabled={!password}>Save new password</SubmitButton>
      </form>
      <div className="text-center pt-2 border-t border-cream-100">
        {/* Only this device: their other phone stays signed in. */}
        <button type="button" onClick={() => supabase.auth.signOut({ scope: 'local' })} className="btn-text mt-4">
          Back to sign in
        </button>
      </div>
    </AuthScreen>
  )
}

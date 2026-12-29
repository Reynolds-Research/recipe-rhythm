import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { pendingReset } from '../lib/passwordReset'
import { AuthScreen, EmailField, ErrorNote, GoodNote, PasswordField, SubmitButton } from './AuthParts'
import ForgotPassword from './ForgotPassword'
import Privacy from './Privacy'

export default function Auth({ accountDeleted = false }) {
  const [loading, setLoading] = useState(false)
  const [email, setEmail]     = useState('')
  const [password, setPassword] = useState('')
  const [isSignUp, setIsSignUp] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [showPrivacy, setShowPrivacy] = useState(false)
  const [forgot, setForgot] = useState(() => Boolean(pendingReset().email))

  const handleAuth = async (e) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg('')
    
    if (isSignUp) {
      const { error } = await supabase.auth.signUp({ email, password })
      if (error) setErrorMsg(error.message)
      else {
        setSuccessMsg('Success! You may now sign in.')
        setIsSignUp(false)
        setPassword('')
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setErrorMsg(error.message)
    }
    
    setLoading(false)
  }

  if (showPrivacy) return <Privacy onBack={() => setShowPrivacy(false)} />
  if (forgot) return <ForgotPassword startEmail={email} onBack={() => setForgot(false)} />

  return (
    <AuthScreen intro="Login to sync your meal plan safely">
      <GoodNote>{accountDeleted && 'Your account has been deleted.'}</GoodNote>

      <form onSubmit={handleAuth} className="space-y-4">
        <div className="space-y-3">
          <EmailField value={email} onChange={setEmail} />
          <PasswordField value={password} onChange={setPassword} isNew={isSignUp} />
        </div>
        {!isSignUp && (
          <div className="text-right">
            <button type="button" onClick={() => setForgot(true)} className="min-h-[44px] text-sm text-brand-600 underline">
              Forgot password?
            </button>
          </div>
        )}

        <ErrorNote>{errorMsg}</ErrorNote>
        <GoodNote>{successMsg}</GoodNote>

        <SubmitButton busy={loading} busyLabel="Authenticating…" disabled={!email || !password}>
          {isSignUp ? 'Create account' : 'Sign In'}
        </SubmitButton>
      </form>

      <div className="text-center pt-2 border-t border-cream-100">
        <button
          type="button"
          onClick={() => { setIsSignUp(!isSignUp); setErrorMsg(''); }}
          className="btn-text mt-4 mx-auto"
        >
          {isSignUp ? 'Already have an account? Sign In' : 'Need an account? Sign Up'}
        </button>
        <p className="helper-text">
          {isSignUp && 'By creating an account, you agree to the '}
          <button type="button" onClick={() => setShowPrivacy(true)} className="min-h-[44px] text-brand-600 underline">
            {isSignUp ? 'privacy policy' : 'Privacy policy'}
          </button>
        </p>
      </div>
    </AuthScreen>
  )
}

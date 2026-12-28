import { useState } from 'react'
import { supabase } from '../lib/supabase'
import Logo from './Logo'
import Privacy from './Privacy'
import { useLook } from '../hooks/useLook'
import { Mail, Lock, Loader2, ArrowRight } from 'lucide-react'

export default function Auth({ accountDeleted = false }) {
  const { name: lookName } = useLook()
  const [loading, setLoading] = useState(false)
  const [email, setEmail]     = useState('')
  const [password, setPassword] = useState('')
  const [isSignUp, setIsSignUp] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showPrivacy, setShowPrivacy] = useState(false)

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

  return (
    <div className="mobile-screen items-center justify-center p-5 bg-gradient-to-b from-cream-50 to-white">
      <div className="w-full max-w-sm space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
        
        <div className="text-center space-y-2">
          <Logo className="w-16 h-16 mx-auto mb-4" />
          <h1 className="text-xl text-brand-600 font-bold tracking-widest uppercase">{lookName}</h1>
          <p className="text-sm text-gray-700 font-serif italic">Login to sync your meal plan safely</p>
        </div>

        {accountDeleted && (
          <p role="status" className="text-sm text-green-700 font-medium text-center bg-green-50 rounded-xl py-2 px-3 border border-green-100">
            Your account has been deleted.
          </p>
        )}

        <form onSubmit={handleAuth} className="space-y-4">
          <div className="space-y-3">
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-700" size={18} />
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Email address"
                required
                autoComplete="email"
                className="input-base pl-11"
              />
            </div>

            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-700" size={18} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Password"
                required
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                className="input-base pl-11 pr-16"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-3 min-h-[44px] text-sm font-bold text-gray-700 uppercase tracking-widest hover:text-brand-600 transition-colors"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {errorMsg && (
            <p className="text-sm text-red-700 font-medium text-center bg-red-50 rounded-xl py-2 px-3 border border-red-100">
              {errorMsg}
            </p>
          )}

          {successMsg && (
            <p className="text-sm text-green-700 font-medium text-center bg-green-50 rounded-xl py-2 px-3 border border-green-100">
              {successMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !email || !password}
            className="btn-primary flex items-center justify-center gap-2 group w-full"
          >
            {loading ? (
              <><Loader2 size={18} className="animate-spin" /> Authenticating…</>
            ) : (
              <>
                {isSignUp ? 'Create account' : 'Sign In'}
                <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
              </>
            )}
          </button>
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
      </div>
    </div>
  )
}

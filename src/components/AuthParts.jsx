import { useState } from 'react'
import { Mail, Lock, Loader2, ArrowRight } from 'lucide-react'
import Logo from './Logo'
import { useLook } from '../hooks/useLook'

/** The pieces the sign-in, "Forgot password" and "New password" pages share. */

export function AuthScreen({ intro, children }) {
  const { name } = useLook()
  return (
    <div className="mobile-screen items-center justify-center p-5 bg-gradient-to-b from-cream-50 to-white">
      <div className="w-full max-w-sm space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <div className="text-center space-y-2">
          <Logo className="w-16 h-16 mx-auto mb-4" />
          <h1 className="text-xl text-brand-600 font-bold tracking-widest uppercase">{name}</h1>
          <p className="text-sm text-gray-700 font-serif italic">{intro}</p>
        </div>
        {children}
      </div>
    </div>
  )
}

export function EmailField({ value, onChange }) {
  return (
    <div className="relative">
      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-700" size={18} />
      <input
        type="email"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder="Email address"
        required
        autoComplete="email"
        className="input-base pl-11"
      />
    </div>
  )
}

export function PasswordField({ value, onChange, label = 'Password', isNew = false }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-700" size={18} />
      <input
        type={shown ? 'text' : 'password'}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={label}
        aria-label={label}
        required
        autoComplete={isNew ? 'new-password' : 'current-password'}
        className="input-base pl-11 pr-16"
      />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-3 min-h-[44px] text-sm font-bold text-gray-700 uppercase tracking-widest hover:text-brand-600 transition-colors"
      >
        {shown ? 'Hide' : 'Show'}
      </button>
    </div>
  )
}

export function ErrorNote({ children }) {
  if (!children) return null
  return (
    <p role="alert" className="text-sm text-red-700 font-medium text-center bg-red-50 rounded-xl py-2 px-3 border border-red-100">
      {children}
    </p>
  )
}

export function GoodNote({ children }) {
  if (!children) return null
  return (
    <p role="status" className="text-sm text-green-700 font-medium text-center bg-green-50 rounded-xl py-2 px-3 border border-green-100">
      {children}
    </p>
  )
}

export function SubmitButton({ busy, busyLabel, disabled, children }) {
  return (
    <button type="submit" disabled={busy || disabled} className="btn-primary flex items-center justify-center gap-2 group w-full">
      {busy ? (
        <><Loader2 size={18} className="animate-spin" /> {busyLabel}</>
      ) : (
        <>{children}<ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" /></>
      )}
    </button>
  )
}

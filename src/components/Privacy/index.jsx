import { ChevronLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import Logo from '../Logo'
import { useLook } from '../../hooks/useLook'
import PolicyText from './PolicyText'

/** The privacy policy as a page. App.jsx opens it from Settings and sign-in. */
export default function Privacy({ onBack }) {
  const { name } = useLook()
  return (
    <div className="min-h-screen bg-cream-50 pb-32 max-w-md mx-auto relative">
      <button
        type="button"
        onClick={onBack}
        className="btn-icon absolute top-[max(20px,env(safe-area-inset-top))] left-[max(20px,env(safe-area-inset-left))] z-10"
        aria-label="Back"
      >
        <ChevronLeft size={18} />
      </button>
      <header className="bg-cream-100/30 border-b border-cream-100 px-5 py-5 text-center flex flex-col items-center pt-[max(20px,env(safe-area-inset-top))]">
        <Logo className="w-8 h-8 mb-2" />
        <h1 className="text-sm text-brand-600 font-bold tracking-widest uppercase">{name}</h1>
        <h2 className="text-lg text-gray-900 mt-1 font-serif italic">Privacy policy</h2>
      </header>
      <div className="px-5 pt-5"><PolicyText /></div>
    </div>
  )
}

/** The same page at its own address, /privacy, for Apple and for anyone not signed in. */
export function PrivacyRoute() {
  const navigate = useNavigate()
  return <Privacy onBack={() => navigate('/')} />
}

import { useState, useEffect } from 'react'
import { BookOpen, CirclePlus, Loader2, Menu, CalendarDays } from 'lucide-react'
import ChefKnife from './components/ChefKnife'
import { supabase } from './lib/supabase'
import { clearHouseholdCache } from './lib/household'
import { LookContext, useHouseholdLook } from './hooks/useLook'
import { onSharedRecipe } from './lib/nativeApp'
import { forgetReset, pendingReset, rememberReset } from './lib/passwordReset'
import Auth from './components/Auth'
import NewPassword from './components/NewPassword'
import AddRecipe from './pages/AddRecipe'
import PrepTable from './pages/PrepTable'
import Vault from './pages/Vault'
import CalendarView from './components/CalendarView'
import Preferences from './components/Preferences'
import AppMenuSheet from './components/AppMenuSheet'
import ErrorBoundary from './components/ErrorBoundary'
import About from './components/About'
import MothersDayCard from './components/MothersDayCard'
import InstallPrompt from './components/InstallPrompt'
import AiConsentSheet from './components/AiConsentSheet'
import Privacy from './components/Privacy'

// Opened from a password reset link? Read now: Supabase clears the address as it signs them in.
const fromResetLink = /[#&]type=recovery(&|$)/.test(window.location.hash)

export default function App() {
  const [session, setSession]         = useState(null)
  const [loadingSession, setLoadingSession] = useState(true)
  const [page, setPage]               = useState('brainstorm')
  const [addOpened, setAddOpened]     = useState(false)
  const [menuOpen, setMenuOpen]       = useState(false)
  const [accountDeleted, setAccountDeleted] = useState(false)
  // The account that used a reset code or link and still has to choose a new password.
  const [resettingId, setResettingId] = useState(() => pendingReset().userId)
  const [shared, setShared]           = useState(null) // from the iPhone Share menu, for Forage

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      // PASSWORD_RECOVERY comes a moment later; don't show the app until then.
      if (fromResetLink && session) setResettingId(session.user.id)
      setSession(session)
      setLoadingSession(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // A different account may be signing in: forget the remembered household.
      const cameIn = event === 'SIGNED_IN' || event === 'PASSWORD_RECOVERY'
      if (cameIn || event === 'SIGNED_OUT') clearHouseholdCache()
      if (cameIn) setAccountDeleted(false)
      if (event === 'PASSWORD_RECOVERY') {
        rememberReset({ userId: session.user.id })
        setResettingId(session.user.id)
      }
      if (event === 'SIGNED_OUT') {
        forgetReset()
        setResettingId(null)
      }
      setSession(session)
    })
    return () => subscription.unsubscribe()
  }, [])

  // Wait for sign-in before collecting: until then it stays safe in the iPhone app.
  const signedInId = session?.user.id
  const look = useHouseholdLook(signedInId)
  const canCollect = signedInId && resettingId !== signedInId
  useEffect(() => {
    if (!canCollect) return
    const stop = onSharedRecipe((item) => {
      setShared(item)
      setMenuOpen(false)
      setAddOpened(true)
      setPage('add')
    })
    return () => {
      stop()
      setShared(null) // signed out: the next person isn't offered it
    }
  }, [signedInId, canCollect])

  if (loadingSession) {
    return <div className="min-h-screen bg-cream-50 flex items-center justify-center"><Loader2 className="animate-spin text-brand-500" size={32} /></div>
  }

  if (!session) {
    return <LookContext value={look}><Auth accountDeleted={accountDeleted} /></LookContext>
  }

  const userId = session.user.id

  if (resettingId === userId) {
    const done = () => { forgetReset(); setResettingId(null) }
    return <LookContext value={look}><NewPassword email={session.user.email} onDone={done} /></LookContext>
  }

  const openPage = (id) => {
    if (id === 'add') setAddOpened(true)
    setPage(id)
  }

  // The Cookbook opens whichever card this key names.
  const openRecipe = (id) => {
    sessionStorage.setItem('vault-expanded-id', id)
    setPage('vault')
  }

  return (
    <LookContext value={look}>
    <div className="max-w-md mx-auto relative">
      {look.letter && <MothersDayCard />}
      <button
        onClick={() => setMenuOpen(true)}
        className="btn-icon absolute top-[max(20px,env(safe-area-inset-top))] right-[max(20px,env(safe-area-inset-right))] z-50"
        title="Menu"
        aria-label="Open menu"
      >
        <Menu size={18} />
      </button>

      <ErrorBoundary>
      <main>
        {page === 'brainstorm' && (
          <PrepTable userId={userId} />
        )}
        {page === 'calendar' && (
          <CalendarView userId={userId} />
        )}
        {page === 'vault' && (
          <Vault userId={userId} onAddRecipe={() => openPage('add')} />
        )}
        {/* TODO: convert page-state routing to <NavLink> + <Route> (react-router is already installed). */}
        {(page === 'settings' || (page === 'about' && !look.letter)) && (
          <Preferences
            userId={userId}
            user={session.user}
            onOpenAbout={() => setPage('about')}
            onOpenPrivacy={() => setPage('privacy')}
            onAccountDeleted={() => { setAccountDeleted(true); setPage('brainstorm'); setSession(null) }}
          />
        )}
        {page === 'privacy' && <Privacy onBack={() => setPage('settings')} />}
        {page === 'about' && look.letter && (
          <About onBack={() => setPage('settings')} />
        )}
        {/* Once opened, Forage stays running (hidden) on other tabs, so a recipe
            being read or saved isn't interrupted. */}
        {addOpened && (
          <div hidden={page !== 'add'}>
            <AddRecipe key={userId} userId={userId} active={page === 'add'} onOpenRecipe={openRecipe} shared={shared} onSharedDone={() => setShared(null)} />
          </div>
        )}
      </main>
      </ErrorBoundary>
      {/* TODO: convert nav entries to <NavLink>. */}
      <nav className="max-w-md mx-auto fixed bottom-0 left-0 right-0 bg-cream-50/80 backdrop-blur-md border-t border-cream-100 flex pb-safe z-50">
        {[
          { id: 'add',        label: 'Forage',      Icon: CirclePlus  },
          { id: 'vault',      label: 'Cookbook',    Icon: BookOpen  },
          { id: 'brainstorm', label: 'Prep Table',  Icon: ChefKnife  },
          { id: 'calendar',   label: 'Calendar',    Icon: CalendarDays  },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => openPage(id)}
            className={`flex-1 flex flex-col items-center gap-1 py-3 text-xs font-medium tracking-wide uppercase transition-all
              ${page === id ? 'text-brand-500 scale-110' : 'text-gray-500 hover:text-gray-600'}`}
          >
            <Icon size={20} strokeWidth={page === id ? 2.5 : 2} />
            {label}
          </button>
        ))}
      </nav>
      <AppMenuSheet
        isOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
        onOpenSettings={() => setPage('settings')}
        onSignOut={() => supabase.auth.signOut()}
      />
      <InstallPrompt />
      <AiConsentSheet userId={userId} />
    </div>
    </LookContext>
  )
}

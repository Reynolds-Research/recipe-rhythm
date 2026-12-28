import { useLook } from '../hooks/useLook'

/** The logo for the look in use (src/lib/looks.js). Empty while that isn't known yet. */
export default function Logo({ className = "w-6 h-6" }) {
  const { logo } = useLook()
  return (
    <div className={`relative flex items-center justify-center ${className}`} data-logo={logo ?? undefined}>
      {logo === 'heart' && <Heart />}
      {logo === 'simmer' && <Simmer />}
    </div>
  )
}

/** For My Wife: an orange heart with an S, for Sara. */
function Heart() {
  return (
    <>
      <svg viewBox="0 0 24 24" fill="#f97316" className="w-full h-full">
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-white font-serif font-bold text-[0.45em] pb-[0.05em]">S</span>
    </>
  )
}

/** Recipe Rhythm: a bowl whose steam is drawn as a beat. Same drawing as SIMMER in scripts/generate-pwa-icons.mjs. */
function Simmer() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-full h-full text-brand-500" aria-hidden="true">
      <rect x="5.6" y="6.6" width="2.4" height="4.4" rx="1.2" />
      <rect x="9.2" y="3" width="2.4" height="8" rx="1.2" />
      <rect x="12.8" y="5" width="2.4" height="6" rx="1.2" />
      <rect x="16.4" y="7.6" width="2.4" height="3.4" rx="1.2" />
      <path d="M2.6 12.8h18.8a.9.9 0 0 1 .9.95A9.3 9.3 0 0 1 13 22h-2a9.3 9.3 0 0 1-9.3-8.25.9.9 0 0 1 .9-.95Z" />
    </svg>
  )
}

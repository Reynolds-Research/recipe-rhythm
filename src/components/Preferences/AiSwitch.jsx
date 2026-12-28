import { useState } from 'react'
import { savedAiAnswer, saveAiAnswer } from '../../lib/aiConsent'

/** Settings → "AI help": see or change the answer given to AiConsentSheet. */
export default function AiSwitch({ user }) {
  const [choice, setChoice] = useState(null) // what they just tapped, until it's saved
  const [status, setStatus] = useState(null) // 'saving' | 'error' | null
  const on = choice ?? savedAiAnswer(user) === true

  const change = async () => {
    const next = !on
    setChoice(next)
    setStatus('saving')
    try {
      await saveAiAnswer(user.id, next)
      setStatus(null)
    } catch (err) {
      console.error('[Settings] AI answer save failed', err)
      setStatus('error')
    }
    setChoice(null)
  }

  return (
    <section aria-labelledby="pref-ai-label">
      <h2 id="pref-ai-label" className="section-heading mb-2">AI help</h2>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby="pref-ai-text"
        disabled={status === 'saving'}
        onClick={change}
        className="w-full min-h-[44px] flex items-center justify-between gap-4 text-left"
      >
        <span id="pref-ai-text" className="body-text">Send recipes and grocery lists to Claude, an AI service from Anthropic</span>
        <span aria-hidden="true" className={`shrink-0 w-12 h-7 rounded-full p-1 transition-colors ${on ? 'bg-brand-500' : 'bg-gray-500'}`}>
          <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
        </span>
      </button>
      <p className="helper-text mt-2">
        {on ? 'It reads recipes and builds your grocery list.' : 'Off: you can still save recipes and plan meals by hand.'}
      </p>
      {status === 'error' && <p role="alert" className="text-sm text-red-700 mt-2">Couldn’t save that. Try again.</p>}
    </section>
  )
}

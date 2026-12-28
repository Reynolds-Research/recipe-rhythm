import { useEffect, useRef, useState } from 'react'
import { Sheet } from 'react-modal-sheet'
import { onAiQuestion, saveAiAnswer } from '../lib/aiConsent'
import { useLook } from '../hooks/useLook'
import PolicyText from './Privacy/PolicyText'

/**
 * "OK to use AI on your recipes?" Asked once, the first time something would be
 * sent (src/lib/aiConsent.js). There is no way to close it without answering,
 * because whatever they just tapped is waiting; saying no is one tap.
 */
export default function AiConsentSheet({ userId }) {
  const { name } = useLook()
  const [open, setOpen] = useState(false)
  const [showPolicy, setShowPolicy] = useState(false)
  const [status, setStatus] = useState(null) // 'saving' | 'error' | null
  const waiting = useRef(null)

  useEffect(() => {
    const stop = onAiQuestion(() => new Promise((resolve) => {
      waiting.current = resolve
      setStatus(null)
      setShowPolicy(false)
      setOpen(true)
    }))
    return () => {
      stop()
      waiting.current?.(false) // signed out while it was open
      waiting.current = null
    }
  }, [userId])

  const finish = (allowed) => {
    setOpen(false)
    waiting.current?.(allowed)
    waiting.current = null
  }

  const allow = async () => {
    setStatus('saving')
    try {
      await saveAiAnswer(userId, true)
      finish(true)
    } catch (err) {
      console.error('[aiConsent] could not save the answer:', err?.message || err)
      setStatus('error')
    }
  }

  const refuse = () => {
    finish(false)
    saveAiAnswer(userId, false).catch((err) =>
      console.error('[aiConsent] could not save the answer:', err?.message || err))
  }

  return (
    <Sheet isOpen={open} onClose={() => {}} disableDrag disableDismiss detent="content">
      <Sheet.Container className="!rounded-t-3xl !bg-cream-50 shadow-2xl border-t border-cream-200">
        <Sheet.Content>
          <div className="px-6 pt-6 pb-safe" role="dialog" aria-modal="true" aria-labelledby="ai-consent-title">
            {showPolicy ? (
              <div className="space-y-4 pb-6">
                <button type="button" onClick={() => setShowPolicy(false)} className="btn-text">Back</button>
                <h2 className="text-xl font-semibold text-gray-900">Privacy policy</h2>
                <PolicyText />
              </div>
            ) : (
              <div className="space-y-4 pb-6">
                <h2 id="ai-consent-title" className="text-xl font-semibold text-gray-900">OK to use AI on your recipes?</h2>
                <p className="body-text">
                  {name} uses Claude, an AI service from Anthropic, to read recipes and build your grocery list.
                </p>
                <p className="body-text">
                  <strong>What’s sent:</strong> the recipe names, links, text and pictures you add, what’s on the
                  week you’re shopping for, your pantry staples and how many you cook for. Not your email address or your name.
                </p>
                <p className="body-text">
                  Without it, you can still save recipes and plan meals by hand. Change your mind any time in Settings.
                </p>
                {status === 'error' && (
                  <p role="alert" className="text-sm text-red-700">Couldn’t save your answer. Check your connection and try again.</p>
                )}
                <div className="space-y-3 pt-2">
                  <button type="button" onClick={allow} disabled={status === 'saving'} className="btn-primary">Allow</button>
                  <button type="button" onClick={refuse} disabled={status === 'saving'} className="btn-secondary">Don’t allow</button>
                </div>
                <div className="text-center">
                  <button type="button" onClick={() => setShowPolicy(true)} className="btn-text">Privacy policy</button>
                </div>
              </div>
            )}
          </div>
        </Sheet.Content>
      </Sheet.Container>
      <Sheet.Backdrop />
    </Sheet>
  )
}

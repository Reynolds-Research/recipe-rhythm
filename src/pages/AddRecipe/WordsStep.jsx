import { useEffect, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'
import { useSpeech } from '../../hooks/useSpeech'

/** The speech hook's error, as something she can act on. Typing always works. */
function micMessage(error) {
  if (/no-speech|aborted/.test(error)) return 'Didn’t catch that. Tap to try again, or type it.'
  return 'The mic isn’t available here. Type it, or use the mic on your keyboard.'
}

/** "From my head": say or type the dish and what goes in it. */
export default function WordsStep({ initialText = '', onNext, onBack }) {
  const { transcript, isListening, error, toggleListening } = useSpeech()
  const [text, setText] = useState(initialText)

  // The mic stops at each pause, so what she says next is added to the end.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (transcript) setText((t) => (t.trim() ? `${t.trim()} ${transcript}` : transcript))
  }, [transcript])

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <label htmlFor="recipe-words" className="section-heading block">Say it or type it</label>
        <textarea
          id="recipe-words"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Mom’s chicken and rice. A pound of chicken thighs, rice, broccoli, lots of garlic. Feeds four."
          rows={6}
          maxLength={2000}
          className="input-base resize-none leading-relaxed"
        />
      </div>

      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={toggleListening}
          aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
          className={`w-20 h-20 rounded-full flex items-center justify-center transition-all shadow-lg ${
            isListening ? 'bg-brand-600 text-white scale-110' : 'bg-white border border-brand-100 text-brand-600'
          }`}
        >
          {isListening ? <MicOff size={28} /> : <Mic size={28} />}
        </button>
        <p className="helper-text text-center" role="status">
          {isListening
            ? 'Listening… tap to stop'
            : error ? micMessage(error) : 'Tap to talk. Just a name works too.'}
        </p>
      </div>

      <button type="button" onClick={() => onNext(text)} disabled={!text.trim() || isListening} className="btn-primary">
        Next
      </button>
      <div className="text-center">
        <button type="button" onClick={onBack} className="btn-text">Back</button>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { forgetReset, pendingReset, rememberReset } from '../lib/passwordReset'
import { AuthScreen, EmailField, ErrorNote, GoodNote, SubmitButton } from './AuthParts'

/**
 * "Forgot password": ask for the email, then for the code we sent there.
 *
 * A code instead of a link, because a link opens in the phone's browser, not
 * in the iPhone app or the home screen shortcut. A code works wherever they
 * are. When it's right, Supabase signs them in and announces
 * PASSWORD_RECOVERY; App.jsx hears that and shows NewPassword.
 */
const codeProblem = (error) => error.code === 'otp_expired'
  ? 'That code didn’t work. Check it against the newest email, or send a new code.'
  : 'We couldn’t check the code. Wait a moment and try again.'

export default function ForgotPassword({ startEmail, onBack }) {
  const [email, setEmail] = useState(() => pendingReset().email ?? startEmail)
  const [sent, setSent]   = useState(() => Boolean(pendingReset().email))
  const [code, setCode]   = useState('')
  const [busy, setBusy]   = useState(false)
  const [problem, setProblem] = useState('')
  const [resent, setResent]   = useState(false)

  const send = async () => {
    setBusy(true)
    setProblem('')
    setResent(false)
    const { error } = await supabase.auth.resetPasswordForEmail(email)
    setBusy(false)
    // "Too soon for another" only comes back for an email that has an account.
    // Saying so would give that away, so it looks the same as a sent code.
    if (error && error.code !== 'over_email_send_rate_limit') {
      return setProblem('We couldn’t send the email. Check your connection and try again in a few minutes.')
    }
    rememberReset({ email })
    setCode('')
    setResent(sent)
    setSent(true)
  }

  const check = async () => {
    setBusy(true)
    setProblem('')
    setResent(false)
    const { error } = await supabase.auth.verifyOtp({ email, token: code.replace(/\s/g, ''), type: 'recovery' })
    setBusy(false)
    if (error) setProblem(codeProblem(error))
  }

  const submit = (e) => {
    e.preventDefault()
    if (sent) check()
    else send()
  }

  const back = () => {
    forgetReset()
    onBack()
  }

  return (
    <AuthScreen intro={sent ? 'Check your email' : 'Let’s get you back in'}>
      <form onSubmit={submit} className="space-y-4">
        {sent ? (
          <>
            <p className="body-text text-center">
              If {email} has an account, a code is on its way. It can take a minute, and may land in spam.
            </p>
            <input
              value={code}
              onChange={e => setCode(e.target.value)}
              placeholder="Code from the email"
              aria-label="Code from the email"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              className="input-base text-center tracking-widest"
            />
          </>
        ) : (
          <>
            <p className="body-text text-center">We’ll email you a code. Then you can choose a new password.</p>
            <EmailField value={email} onChange={setEmail} />
          </>
        )}
        <ErrorNote>{problem}</ErrorNote>
        <GoodNote>{resent && 'Use the newest email you get. If none comes, wait a minute and send another.'}</GoodNote>
        <SubmitButton busy={busy} busyLabel="One moment…" disabled={sent ? !code.trim() : !email}>
          {sent ? 'Continue' : 'Email me a code'}
        </SubmitButton>
      </form>

      <div className="flex flex-col items-center pt-2 border-t border-cream-100">
        {sent && <button type="button" onClick={send} disabled={busy} className="btn-text mt-4">Send a new code</button>}
        <button type="button" onClick={back} className="btn-text">Back to sign in</button>
      </div>
    </AuthScreen>
  )
}

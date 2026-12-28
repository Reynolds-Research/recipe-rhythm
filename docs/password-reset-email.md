# The "Forgot password" email

One-time setup in Supabase, so the reset email reaches everyone. **Until it's done, only members of the Supabase team get reset emails** (Supabase's built-in sender refuses other addresses and sends just a few emails an hour).

Mental model: Supabase writes the letter; it needs a post office to deliver it. The post office is **Resend**, which already delivers for `indigoflow.dev`. The free plan covers 100 emails a day.

## 1. A key for Supabase

[Resend → API keys](https://resend.com/api-keys) → **Create API key**. Name it `Recipe Rhythm`, permission **Sending access**, domain `indigoflow.dev`. Copy it; Resend shows it once. It goes only into Supabase, never into this repo (the repo is public).

## 2. Connect it

[Supabase → SMTP settings](https://supabase.com/dashboard/project/mbhgornybnedsloqzdhz/auth/smtp) → turn on custom SMTP:

| Field | Value |
|---|---|
| Sender email | `recipe-rhythm@indigoflow.dev` |
| Sender name | `Recipe Rhythm` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | the key from step 1 |

Save. Supabase then allows 30 emails an hour.

## 3. Put the code in the email

[Supabase → Email templates](https://supabase.com/dashboard/project/mbhgornybnedsloqzdhz/auth/templates) → **Reset password**.

Subject: `Your Recipe Rhythm code`

Body (replace everything):

```html
<h2>Your code</h2>
<p>Enter this code in the app to choose a new password:</p>
<p style="font-size:28px;letter-spacing:4px"><strong>{{ .Token }}</strong></p>
<p>It works once, and only for a short time. If you didn't ask for it, you can ignore this email.</p>
```

Leave the link (`{{ .ConfirmationURL }}`) out: some email services open links to scan them, which uses up the code too.

## 4. Try it

Use an account whose email is **not** on the Supabase team, or the test proves nothing. Sign out → **Forgot password?** → enter the code → new password. Then do it once in the iPhone app.

If the app says it couldn't send the email, look at Resend → Emails, then Supabase → Logs → Auth.

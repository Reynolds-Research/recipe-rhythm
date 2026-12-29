# PRD-010: The iPhone app (Capacitor, TestFlight)

**Status:** Draft v1.0, 2026-12-22. Direction CONFIRMED by Matt the same day: wrap the app with Capacitor, test through TestFlight, build with GitHub Actions or Xcode.
**North Star criterion moved:** "Never unprepared". A recipe shared straight from Safari or Photos brings its real ingredients, with fewer steps.

CONFIRMED = Matt said it. INFERRED = Claude's design call, for Matt to correct.

> **North Star tension, for Matt.** "Building for other households or for growth" is under *Not now*. Phase 1 serves Sara and stands on its own. Phase 2 is for friends, so starting it means Matt has decided to move that line.

## 1. Problem

Sara finds recipes in other apps, but a home-screen web app can't appear in the iPhone Share menu. She has to screenshot or copy, switch apps, and find the right button. Friends are also likelier to accept an app than "add this website to your home screen". (CONFIRMED)

## 2. The approach

**A picture frame around the live website.** The iPhone app holds almost no code of its own. It opens `https://recipe-rhythm.vercel.app` inside a Capacitor frame.

| Option | For | Against |
|---|---|---|
| **A. Frame the live website (chosen)** | Every merge reaches phones with no new build. `/api/...` calls and sign-in work unchanged. Matt already runs another app this way. | Needs a connection to open. Capacitor's docs mean this setting for development, and Apple can reject "a repackaged website", so revisit before the public App Store. |
| B. Pack the website inside the app | Opens offline. Safer for full App Store review. | Every change needs a new build. API addresses, cross-origin rules and old versions in the wild all need handling. |
| C. Rewrite in Swift | Most native. | Two apps to maintain. |

Moving from A to B later is contained: it changes the config, `src/lib/apiClient.js` and the server's allowed origins. The Share menu work carries over.

**Capacitor 8, not 9.** Version 9 needs Node 24 and Xcode 27. This repo's CI and the Linux PC run Node 22, and Matt's other app is on 8 too. (INFERRED)

## 3. How the Share menu works

```mermaid
flowchart LR
  A[Safari, Photos, NYT Cooking] -->|Share| B[Recipe Rhythm in the Share menu]
  B -->|drops it in| C[(Shared mailbox on the phone)]
  B -->|opens| D[The app]
  C -->|collected after sign-in| D
  D --> E[Forage: Reading… then Check]
```

The Share menu entry is a separate small program. It can't talk to the website, so it leaves the item in a folder both can open, and the app collects it. It has no login and no internet use.

- Up to 3 pictures, one link, or text. A link sent as a link wins, because a picture beside it is usually its thumbnail; then pictures; then text.
- If she's partway through another recipe, Forage asks before replacing it.
- iOS has no official way for a Share menu entry to open its app. The usual workaround is used; if iOS refuses, the card says to open Recipe Rhythm, and the item waits.
- An Instagram post shares only its link, which Instagram won't let us read. Forage already says to add screenshots, and those can be shared directly.

## 4. What needed care inside the frame

| Part | In the frame | Handling |
|---|---|---|
| Send to Whole Foods | The app can hand Safari an address, not a filled-in form, so the list would be lost | `public/whole-foods.html` takes the list after the `#` and posts it from her own Safari |
| Camera and mic | iOS closes an app that asks without giving a reason | Reasons are in `Info.plist` |
| Voice input | May not work in a framed page | Check on a phone. Typing and the keyboard's mic still work |
| No connection | Blank screen | `public/offline.html` with Try again |

## 5. Phases and acceptance criteria

**Phase 1 · The app on Matt's and Sara's phones.** Internal testers only, so no Apple review.
- 1.1 The iPhone project builds on GitHub's Mac, includes the Share menu entry, and opens on a simulated iPhone.
- 1.2 A shared link, pictures or text opens Forage and is read without another tap.
- 1.3 Something shared while a recipe is unsaved asks first; "Keep this one" loses nothing.
- 1.4 In a browser, none of this runs and nothing changes.
- 1.5 In the app, Send to Whole Foods delivers the same list as on the web.
- 1.6 The TestFlight workflow runs only by hand, only on `main`, with no key in the repo and none readable from other branches.
- 1.7 On a real iPhone from TestFlight: sign in and stay signed in; share a Safari recipe, a screenshot and a Notes text; Send to Whole Foods fills the cart; take a photo; try the mic.

**Phase 2 · Ready for friends.** External testers, so Apple reviews the first build. Guideline 2.2 holds a TestFlight beta to the same rules as the App Store, so 2.2–2.4 are needed now, not later (checked against Apple's guidelines 2026-12-28: 5.1.1(i) and (v), 5.1.2(i)).
- 2.1 The household AI cap is live (separate work).
- 2.2 She can delete her account in the app; it says what happens to a shared kitchen. **Decided by Matt 2026-12-28:** a shared kitchen stays with the other person, without the leaver's name on it; when the last person leaves, everything is deleted.
  - Settings → Delete my account; nothing happens until DELETE is typed; it ends on the sign-in page saying it's done.
  - Alone: recipes, photos, plans, lists, preferences and the sign-in are gone. Shared: only the sign-in, name, own nights and own notes.
  - Only the signed-in person's own account, in one all-or-nothing database step. Photos go only after that step has worked, so a failure never costs photos. The trade-off: if removing the photos then fails twice, they stay until someone removes them by hand, and the server log lists them.
  - Deleting an account doesn't give back the shared $20 of AI (ADR-006).
- 2.3 Before the first AI call of any kind, the app says what is sent to Anthropic and asks. Nothing is sent before a yes, or after a no; everything that isn't AI keeps working. The answer is kept on the account and can be changed in Settings. A change made on one device can take up to an hour to reach another.
- 2.4 A privacy policy page, linked from sign-in and Settings, with its own address (`/privacy`) for App Store Connect. It names who gets data and how to delete it.
- 2.5 Sign-in doesn't say "For My Wife" to someone else's household. Done in #279 (two looks).
- 2.6 A public TestFlight link works for one friend with no help.
- 2.7 Someone who forgot their password can get back in without help, in the iPhone app and in a browser. Asked for by Matt 2026-12-28.
  - "Forgot password?" on sign-in emails a code; the right code leads to choosing a new password, then into the app. A code, not a link, because a link opens in the browser instead of the app. A reset link still works if one is sent.
  - It never says whether an email has an account. Asking for another code too soon looks like any other send, because Supabase only refuses that for real accounts. The one exception is an email that can't be sent at all: that shows an error, so a real outage isn't hidden. A wrong or old code, a refused email and a weak password each say what to do next.
  - If the phone restarts the app while they read the email, it opens at the same step.
  - The new password must be set (or the reset left) before the app opens. Leaving signs out this device only.
  - The privacy policy names the email service.
  - _(by hand)_ The email setup in `docs/password-reset-email.md` is done, and an account outside the Supabase team has reset its password in the iPhone app.

## 6. Not doing

Android, push notifications, the public App Store, payments.

## 7. Upkeep

TestFlight builds stop working after 90 days. Rerun the workflow before then, or whenever something under `ios/` or `capacitor.config.json` changes. Steps: [docs/ios-testflight.md](../ios-testflight.md).

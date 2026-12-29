# Getting the iPhone app onto TestFlight

GitHub's Mac builds, signs and uploads the app. You don't need Xcode. Setup is once; after that it's one button.

**This repo is public.** The key goes only into GitHub's secrets page. Never paste it into a file, a PR or a chat.

## Once: Apple

1. [Identifiers](https://developer.apple.com/account/resources/identifiers/list): register the **App Group** `group.com.recipe-rhythm`.
2. Same page: register two **App IDs**, `com.recipe-rhythm` and `com.recipe-rhythm.share`. The second is for the Share menu entry. On each, turn on **App Groups**, click **Configure** and pick the group from step 1. If either is missed, expect the upload to fail with `Authentication failed`.
3. [App Store Connect](https://appstoreconnect.apple.com/apps): **+ → New App**, iOS, name "Recipe Rhythm", bundle ID `com.recipe-rhythm`. App names are unique across the store, so you may need a variation. The name under the icon stays "Recipe Rhythm".
4. [Users and Access → Integrations](https://appstoreconnect.apple.com/access/integrations/api): create a **Team Key** with the **Admin** role (creating the signing certificate needs it). Download the `.p8` file; Apple offers it only once. Note the Key ID and Issuer ID.

The bundle ID can't change after step 3. To use a different one, change it first in `capacitor.config.json`, the Xcode project, both `.entitlements` files, `Info.plist` and `SharedMailbox.swift`. An Android version would need its own ID without the hyphen; Android and Capacitor's Android setup refuse one.

## Once: GitHub

1. [Settings → Environments](https://github.com/Reynolds-Research/recipe-rhythm/settings/environments) → **New environment**, named exactly `testflight`.
2. Under **Deployment branches and tags**, choose **Selected branches and tags** and add `main`. This is the lock: a changed workflow on any other branch can't read the key. Don't put these in the repository-wide secrets, which every branch can read.
3. In that same environment, add:

| Kind | Name | Value |
|---|---|---|
| Secret | `APP_STORE_CONNECT_KEY_P8` | the whole text of the `.p8` file |
| Secret | `APP_STORE_CONNECT_KEY_ID` | the Key ID |
| Secret | `APP_STORE_CONNECT_ISSUER_ID` | the Issuer ID |
| Variable | `APPLE_TEAM_ID` | your 10-character team ID |

## Each build

1. [Actions → iPhone app](https://github.com/Reynolds-Research/recipe-rhythm/actions/workflows/ios.yml) → **Run workflow**, on `main`.
2. Wait for Apple to finish processing; the build then appears in App Store Connect under TestFlight.
3. First time only: under **Internal Testing**, make a group and add yourself and Sara. Sara must first be added under Users and Access.

If **Send to TestFlight** fails, open that step. It asks Apple what the key can do and names anything missing: a refused key, a role other than Admin, an App ID, App Groups, or the app itself. It can't see which group is picked. If Xcode then says `Authentication failed` and `No profiles`, check that both App IDs have the group from step 1.

You need a new build only when something in `ios/` or `capacitor.config.json` changes, or before 90 days are up. Everything else reaches phones when `main` deploys.

## Inviting friends

Friends are "external testers", so Apple reviews the first build (PRD-010 phase 2). You need the internal group from above first.

0. Set up the "Forgot password" email: [`password-reset-email.md`](password-reset-email.md). Without it, friends never get the code.
1. In Vercel, set `VITE_CONTACT_EMAIL` (Production) to the address the privacy policy should show, then redeploy.
2. Make an account in the app for Apple's reviewer, and add a few recipes to it. Not yours: they'll see what's in it.
3. App Store Connect → TestFlight → **Test Information**: what the app does, a feedback email, your contact details, and the reviewer's sign-in. Where it asks for a privacy policy, use `https://recipe-rhythm.vercel.app/privacy`. In the notes, say that AI is optional and asks first, and that Delete my account is at the bottom of Settings.
4. **External Testing → +**: make a group, add the build, submit it for review.
5. Once it's approved, turn on the group's **public link**, set a tester limit, and send the link.

The risk to know about: Apple can turn down an app that is only a website in a frame (guideline 4.2). In the notes, point to the Share menu, which a website can't do.

## With Xcode instead

`npm ci && npm run ios:sync`, then open `ios/App/App.xcodeproj` and pick your team for both targets.

# Getting the iPhone app onto TestFlight

GitHub's Mac builds, signs and uploads the app. You don't need Xcode. Setup is once; after that it's one button.

**This repo is public.** The key goes only into GitHub's secrets page. Never paste it into a file, a PR or a chat.

## Once: Apple

1. [Identifiers](https://developer.apple.com/account/resources/identifiers/list): register the **App Group** `group.com.recipe-rhythm`.
2. Same page: register two **App IDs**, `com.recipe-rhythm` and `com.recipe-rhythm.share`. The second is for the Share menu entry. On each, turn on **App Groups**, click **Configure** and pick the group from step 1.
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

If **Send to TestFlight** fails, open that step. It names what's missing: a refused key, a role other than Admin, an App ID, the App Group, or the app itself.

Each upload makes its own signing certificate and two profiles in your Apple account, then removes them. Apple may email you about it. If a run is cut off halfway, a certificate can stay behind; you can revoke it under [Certificates](https://developer.apple.com/account/resources/certificates/list). Xcode's automatic signing isn't used because it can't look up an App Group with an API key.

You need a new build only when something in `ios/` or `capacitor.config.json` changes, or before 90 days are up. Everything else reaches phones when `main` deploys.

## With Xcode instead

`npm ci && npm run ios:sync`, then open `ios/App/App.xcodeproj` and pick your team for both targets.

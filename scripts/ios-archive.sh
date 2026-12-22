#!/bin/bash
# Builds the iPhone app for real iPhones: scripts/ios-archive.sh <out.xcarchive> [build number]
#
# The archive gets only a placeholder signature here. Apple's real one goes on
# in the upload step (.github/workflows/ios.yml). Signing twice would need a
# registered test phone and leave a new developer certificate behind each run.
# The placeholder still has to carry the App Group, or sharing would silently
# stop working, so that is checked at the end.
set -euo pipefail

OUT="$1"
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$OUT" \
  CURRENT_PROJECT_VERSION="${2:-1}" DEVELOPMENT_TEAM="${TEAM_ID:-}" \
  CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- AD_HOC_CODE_SIGNING_ALLOWED=YES \
  archive | { grep -E "error:|ARCHIVE" || true; }

APP="$OUT/Products/Applications/App.app"
for bundle in "$APP" "$APP/PlugIns/ShareExtension.appex"; do
  codesign -d --entitlements - --xml "$bundle" 2>/dev/null | grep -q "group.dev.reciperhythm.app" ||
    { echo "error: $bundle lost its App Group"; exit 1; }
done
echo "Archived, App Group present in the app and the Share menu entry."

#!/bin/bash
# Signs an archive from scripts/ios-archive.sh and sends it to TestFlight:
#   TEAM_ID=… KEY_ID=… ISSUER_ID=… KEY_P8=… scripts/ios-upload.sh <App.xcarchive>
# Run by .github/workflows/ios.yml. That log is public, so names and emails are masked.
set -euo pipefail

for name in TEAM_ID KEY_ID ISSUER_ID KEY_P8; do
  if [ -z "${!name:-}" ]; then echo "::error::$name is missing. See docs/ios-testflight.md."; exit 1; fi
done
# A stray space or line break from pasting would make Apple refuse the key.
TEAM_ID=$(tr -d '[:space:]' <<<"$TEAM_ID")
KEY_ID=$(tr -d '[:space:]' <<<"$KEY_ID")
ISSUER_ID=$(tr -d '[:space:]' <<<"$ISSUER_ID")

WORK=$(mktemp -d)
KEY_FILE="$WORK/AuthKey_$KEY_ID.p8"
(umask 077; printf '%s\n' "$KEY_P8" > "$KEY_FILE")
unset KEY_P8
export TEAM_ID KEY_ID ISSUER_ID KEY_FILE

clean_up() {
  node scripts/ios-sign.mjs remove "$WORK" || true
  security delete-keychain "$WORK/signing.keychain-db" 2>/dev/null || true
  rm -rf "$WORK"
}
trap clean_up EXIT

mask() { sed -E 's/[^ "]+@[^ "]+/[email]/g; s/(Apple|iPhone) (Distribution|Development): [^"]+/\1 \2: [name]/g'; }

node scripts/ios-check-key.mjs
node scripts/ios-sign.mjs make "$WORK"
scripts/ios-keychain.sh "$WORK"

xcodebuild -exportArchive -archivePath "$1" -exportOptionsPlist "$WORK/export.plist" -exportPath "$WORK/ipa" 2>&1 | mask

# altool looks for AuthKey_<KEY_ID>.p8 in this folder. It has been known to
# report a failure and still exit normally, so its words are checked too.
export API_PRIVATE_KEYS_DIR="$WORK"
xcrun altool --upload-app --type ios -f "$WORK"/ipa/*.ipa --apiKey "$KEY_ID" --apiIssuer "$ISSUER_ID" 2>&1 | mask | tee "$WORK/upload.log"
if grep -qE "ERROR|UPLOAD FAILED" "$WORK/upload.log"; then echo "::error::Apple did not accept the build. The reason is just above."; exit 1; fi
echo "Sent. Apple usually takes a few minutes to process it."

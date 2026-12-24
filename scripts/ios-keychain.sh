#!/bin/bash
# Puts signing.pem + signing.cer from a folder into a throwaway keychain, so
# Xcode can sign with them: scripts/ios-keychain.sh <folder>
# To undo: security delete-keychain <folder>/signing.keychain-db
set -euo pipefail

KEYCHAIN="$1/signing.keychain-db"
PASSWORD=$(openssl rand -hex 16)
security create-keychain -p "$PASSWORD" "$KEYCHAIN"
security set-keychain-settings "$KEYCHAIN" # no auto-lock
security unlock-keychain -p "$PASSWORD" "$KEYCHAIN"
security import "$1/signing.pem" -k "$KEYCHAIN" -t priv -f openssl -T /usr/bin/codesign >/dev/null
security import "$1/signing.cer" -k "$KEYCHAIN" -t cert >/dev/null
# Apple's own in-between certificate, which vouches for ours.
curl -fsS --retry 3 https://www.apple.com/certificateauthority/AppleWWDRCAG3.cer -o "$1/apple.cer"
security import "$1/apple.cer" -k "$KEYCHAIN" -t cert >/dev/null
# Without this, macOS would ask for a password on a screen nobody is watching.
security set-key-partition-list -S apple-tool:,apple: -s -k "$PASSWORD" "$KEYCHAIN" >/dev/null
# shellcheck disable=SC2046 # one word per keychain is the point
security list-keychains -d user -s "$KEYCHAIN" $(security list-keychains -d user | tr -d '"')

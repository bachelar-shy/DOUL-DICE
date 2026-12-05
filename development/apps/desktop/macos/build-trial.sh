#!/bin/bash
set -euo pipefail
root=$(cd "$(dirname "$0")/../../.." && pwd -P)
out=${1:?Output directory required}
node=${DICE_NODE_RUNTIME:?Path to validated Apple Silicon node binary required}
mkdir -p "$out"
out=$(cd "$out" && pwd -P)
app="$out/DICE Trial.app"
if [ -e "$app" ] || [ -e "$out/DICE-v0.0.23-trial-macos-arm64.zip" ]; then echo "Release target already exists" >&2; exit 1; fi
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/runtime" "$app/Contents/Resources/product/apps"
cp "$root/apps/desktop/macos/Info.plist" "$app/Contents/Info.plist"
cp "$root/apps/desktop/assets/Dice.icns" "$app/Contents/Resources/Dice.icns"
swiftc -swift-version 5 -O -target arm64-apple-macosx13.0 -framework Cocoa -framework WebKit "$root/apps/desktop/macos/main.swift" -o "$app/Contents/MacOS/DiceTrial"
cp "$node" "$app/Contents/Resources/runtime/node"
cp "$(dirname "$node")/../LICENSE" "$app/Contents/Resources/runtime/NODE-LICENSE"
cp -R "$root/services" "$app/Contents/Resources/product/"
cp -R "$root/apps/web" "$root/apps/admin" "$app/Contents/Resources/product/apps/"
cp "$root/package.json" "$app/Contents/Resources/product/"
codesign --force --sign - "$app/Contents/Resources/runtime/node"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
ditto -c -k --sequesterRsrc --keepParent "$app" "$out/DICE-v0.0.23-trial-macos-arm64.zip"
shasum -a 256 "$out/DICE-v0.0.23-trial-macos-arm64.zip"

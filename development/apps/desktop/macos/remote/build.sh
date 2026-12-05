#!/bin/bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd -P)
out=${1:?Output directory required}
default_version=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$root/Info.plist")
default_build=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$root/Info.plist")
version=${DICE_DESKTOP_VERSION:-$default_version}
build=${DICE_DESKTOP_BUILD:-$default_build}
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
[[ $build =~ ^[0-9]+$ ]]
identity=${DICE_MAC_SIGNING_IDENTITY:--}

mkdir -p "$out"
out=$(cd "$out" && pwd -P)
app="$out/DICE.app"
archive="$out/DICE-v$version-connected-macos-arm64.zip"
test ! -e "$app"
test ! -e "$archive"
scratch=$(mktemp -d "$out/.mac-build.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
staged="$scratch/DICE.app"
mkdir -p "$staged/Contents/MacOS" "$staged/Contents/Resources"
cp "$root/../../assets/Dice.icns" "$staged/Contents/Resources/Dice.icns"
plist="$staged/Contents/Info.plist"
cp "$root/Info.plist" "$plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $version" "$plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $build" "$plist"
endpoint=${DICE_SERVER_URL:?Set DICE_SERVER_URL to the approved HTTPS service origin}
python3 - "$endpoint" <<'PYURL'
from urllib.parse import urlsplit
import re
import sys
try:
    value = sys.argv[1]
    url = urlsplit(value)
    valid = (
        value.isascii() and not any(ch.isspace() or ord(ch) < 33 for ch in value)
        and url.scheme == 'https' and url.hostname
        and re.fullmatch(r'[A-Za-z0-9.-]+', url.hostname)
        and url.username is None and url.password is None
        and url.path in ('', '/') and not url.query and not url.fragment
        and '?' not in value and '#' not in value
        and (url.port is None or 0 < url.port <= 65535)
    )
except ValueError:
    valid = False
if not valid:
    sys.exit('DICE_SERVER_URL must be an HTTPS origin without credentials, path, query, or fragment.')
PYURL
/usr/libexec/PlistBuddy -c "Set :DICEServerURL $endpoint" "$plist"
plutil -lint "$plist"
swiftc -swift-version 5 -O -target arm64-apple-macosx13.0 -framework Cocoa -framework WebKit "$root/main.swift" -o "$staged/Contents/MacOS/Dice"
if [[ "$identity" == "-" ]]; then
    codesign --sign - "$staged"
else
    codesign --sign "$identity" --options runtime --timestamp "$staged"
fi
codesign --verify --deep --strict "$staged"
ditto -c -k --sequesterRsrc --keepParent "$staged" "$scratch/package.zip"
mv "$staged" "$app"
mv "$scratch/package.zip" "$archive"
shasum -a 256 "$archive"

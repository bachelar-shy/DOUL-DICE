#!/bin/bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd -P)
out=${1:?Output directory required}
endpoint=${DICE_SERVER_URL:?Set DICE_SERVER_URL to the approved HTTPS service origin}
default_version=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["version"])' "$root/../../../package.json")
version=${DICE_DESKTOP_VERSION:-$default_version}
dotnet=${DOTNET:-dotnet}
catalog_key=${DICE_CATALOG_KEY_SPKI:-}
publisher=${DICE_PUBLISHER_SHA256:-}
floor=${DICE_MIN_RELEASE_SEQUENCE:-1}

python3 - "$endpoint" "$version" "$catalog_key" "$publisher" "$floor" <<'PYURL'
import base64
import binascii
from urllib.parse import urlsplit
import re
import sys
try:
    value, version, key, publisher, sequence = sys.argv[1:]
    url = urlsplit(value)
    valid = (
        value.isascii() and not any(ch.isspace() or ord(ch) < 33 for ch in value)
        and url.scheme == 'https' and url.hostname
        and re.fullmatch(r'(?:[A-Za-z0-9-]+\.)+[A-Za-z][A-Za-z0-9-]*', url.hostname)
        and url.username is None and url.password is None
        and url.path in ('', '/') and not url.query and not url.fragment
        and '?' not in value and '#' not in value
        and (url.port is None or 0 < url.port <= 65535)
    )
except ValueError:
    valid = False
if not valid:
    sys.exit('DICE_SERVER_URL must be a DNS-based HTTPS origin without credentials, path, query, or fragment.')
if not re.fullmatch(r'(0|[1-9][0-9]{0,4})(\.(0|[1-9][0-9]{0,4})){2}', version) or any(
    int(part) > 65534 for part in version.split('.')
):
    sys.exit('DICE_DESKTOP_VERSION must have three canonical Windows version components.')
if bool(key) != bool(publisher):
    sys.exit('Provide both DICE_CATALOG_KEY_SPKI and DICE_PUBLISHER_SHA256 to enable native updates.')
if key:
    try:
        der = base64.b64decode(key, validate=True)
    except (ValueError, binascii.Error):
        der = b''
    if len(der) != 44 or not der.startswith(bytes.fromhex('302a300506032b6570032100')):
        sys.exit('DICE_CATALOG_KEY_SPKI must be an Ed25519 SPKI public key in DER base64.')
    if not re.fullmatch(r'[0-9a-fA-F]{64}', publisher):
        sys.exit('DICE_PUBLISHER_SHA256 must be the approved leaf certificate SHA-256.')
if not re.fullmatch(r'[1-9][0-9]{0,15}', sequence) or int(sequence) > 9007199254740991:
    sys.exit('DICE_MIN_RELEASE_SEQUENCE must be a positive safe integer.')
PYURL

mkdir -p "$out"
out=$(cd "$out" && pwd -P)
archive="$out/DICE-v$version-win-x64-Setup.exe"
test ! -e "$archive"
scratch=$(mktemp -d "$out/.windows-build.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
publish="$scratch/publish"
"$dotnet" publish "$root/Dice.Windows.csproj" -c Release -r win-x64 --self-contained true \
    -o "$publish" --artifacts-path "$scratch/artifacts" -p:DebugType=none -p:DebugSymbols=false \
    -p:DiceVersion="$version" -p:DiceServerUrl="$endpoint" \
    -p:DiceCatalogKey="$catalog_key" -p:DicePublisherSha256="$publisher" -p:DiceMinReleaseSequence="$floor"
python3 - "$publish" "$scratch/uninstall.nsh" "${NUGET_PACKAGES:-$HOME/.nuget/packages}" <<'PY'
import json
from pathlib import Path
import re
import shutil
import struct
import sys

app, manifest, cache = (Path(path) for path in sys.argv[1:])
exe = (app / 'Dice.exe').read_bytes()
pe = struct.unpack_from('<I', exe, 0x3c)[0]
assert exe[:2] == b'MZ' and exe[pe:pe+4] == b'PE\0\0' and struct.unpack_from('<H', exe, pe+4)[0] == 0x8664
for name in ('WebView2Loader.dll', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll'):
    assert (app / name).is_file(), name

licenses = app / 'THIRD-PARTY-LICENSES'
licenses.mkdir()
for dep in json.loads((app / 'Dice.deps.json').read_text())['libraries']:
    name, version = dep.lower().removeprefix('runtimepack.').split('/')
    if name not in ('microsoft.web.webview2', 'microsoft.netcore.app.runtime.win-x64', 'microsoft.windowsdesktop.app.runtime.win-x64'):
        continue
    folder = cache / name / version
    for artifact in folder.iterdir():
        if artifact.is_file() and re.match(r'(licen[cs]e|notice|third[-_ ]party)', artifact.name, re.I):
            shutil.copy2(artifact, licenses / f'{name}-{artifact.name}')
assert {path.name.split('-license')[0] for path in licenses.glob('*')} or not licenses.exists()

def nsis_path(relative):
    value = '\\'.join(relative.parts)
    assert re.fullmatch(r'[A-Za-z0-9._\\-]+', value), value
    return value

files = sorted(path.relative_to(app) for path in app.rglob('*') if path.is_file())
dirs = sorted((path.relative_to(app) for path in app.rglob('*') if path.is_dir()), key=lambda path: (-len(path.parts), path))
lines = [f'Delete "$INSTDIR\\{nsis_path(path)}"' for path in files]
lines += [f'RMDir "$INSTDIR\\{nsis_path(path)}"' for path in dirs]
manifest.write_text('\n'.join(lines) + '\n')
print(f'Validated x64 app and WebView2 loader; uninstall list covers {len(files)} shipped files.')
PY
# NSIS Unicode scripts abort with std::bad_alloc under non-UTF-8 POSIX locales
# on macOS (libiconv wchar_t conversion fails on internal path constants such as
# $LOCALAPPDATA; upstream NSIS bug #1333). Pin makensis to an available UTF-8
# locale without modifying host configuration or installer behavior.
nsis_locale=$(python3 - <<'PYLOC'
import locale
import subprocess
import sys

def is_utf8(name):
    if not name:
        return False
    try:
        locale.setlocale(locale.LC_CTYPE, name)
        return locale.nl_langinfo(locale.CODESET).replace('-', '').upper() == 'UTF8'
    except locale.Error:
        return False

try:
    locale.setlocale(locale.LC_CTYPE, '')
    if locale.nl_langinfo(locale.CODESET).replace('-', '').upper() == 'UTF8':
        print(locale.setlocale(locale.LC_CTYPE, None))
        sys.exit(0)
except locale.Error:
    pass

candidates = ['C.UTF-8', 'C.utf8', 'en_US.UTF-8', 'en_US.utf8', 'UTF-8']
try:
    available = subprocess.check_output(['locale', '-a'], text=True).splitlines()
    candidates.extend(line.strip() for line in available if 'utf' in line.lower())
except (OSError, subprocess.SubprocessError):
    pass

for candidate in candidates:
    if is_utf8(candidate):
        print(candidate)
        sys.exit(0)
sys.exit('makensis Unicode packaging requires an installed UTF-8 locale.')
PYLOC
)
LC_ALL="$nsis_locale" makensis -NOCD -DINSTALLER_PATH="$scratch/installer.exe" -DDICE_VERSION="$version" \
    -DPUBLISH_DIR="$publish" -DUNINSTALL_LIST="$scratch/uninstall.nsh" -DDICE_ICON_PATH="$root/../assets/Dice.ico" "$root/installer.nsi"
mv "$scratch/installer.exe" "$archive"
shasum -a 256 "$archive"

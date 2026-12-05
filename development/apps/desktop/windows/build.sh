#!/bin/bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd -P)
out=${1:?Output directory required}
endpoint=${DICE_SERVER_URL:?Set DICE_SERVER_URL to the approved HTTPS service origin}
version=${DICE_DESKTOP_VERSION:-0.0.24}
dotnet=${DOTNET:-dotnet}
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]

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

mkdir -p "$out"
out=$(cd "$out" && pwd -P)
archive="$out/DICE-v$version-win-x64-Setup.exe"
test ! -e "$archive"
scratch=$(mktemp -d "$out/.windows-build.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
publish="$scratch/publish"
"$dotnet" publish "$root/Dice.Windows.csproj" -c Release -r win-x64 --self-contained true \
    -o "$publish" --artifacts-path "$scratch/artifacts" -p:DebugType=none -p:DebugSymbols=false \
    -p:DiceVersion="$version" -p:DiceServerUrl="$endpoint"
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
makensis -NOCD -DINSTALLER_PATH="$scratch/installer.exe" -DDICE_VERSION="$version" \
    -DPUBLISH_DIR="$publish" -DUNINSTALL_LIST="$scratch/uninstall.nsh" -DDICE_ICON_PATH="$root/../assets/Dice.ico" "$root/installer.nsi"
mv "$scratch/installer.exe" "$archive"
shasum -a 256 "$archive"

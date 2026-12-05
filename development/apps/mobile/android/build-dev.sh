#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/../../.." && pwd)
SRC="$ROOT/apps/mobile/android"
OUT="$ROOT/.data/android-build"
SDK="${ANDROID_HOME:-$HOME/.openclaw/workspace/.tools/android-sdk}"
JDK="${JAVA_HOME:-$HOME/.openclaw/workspace/.tools/jdk/jdk-17.0.19+10/Contents/Home}"
export JAVA_HOME="$JDK"
export PATH="$JAVA_HOME/bin:$PATH"
BT="$SDK/build-tools/35.0.0"
JAR="$SDK/platforms/android-35/android.jar"
umask 077
mkdir -p "$OUT/classes" "$OUT/dex"
"$BT/aapt2" link -I "$JAR" --manifest "$SRC/AndroidManifest.xml" -o "$OUT/unsigned.apk"
find "$SRC/src" -name '*.java' -print > "$OUT/sources.list"
javac -encoding UTF-8 -source 8 -target 8 -classpath "$JAR" -d "$OUT/classes" @"$OUT/sources.list"
jar cf "$OUT/classes.jar" -C "$OUT/classes" .
"$BT/d8" --lib "$JAR" --min-api 26 --output "$OUT/dex" "$OUT/classes.jar"
(cd "$OUT/dex" && zip -q -j "$OUT/unsigned.apk" classes.dex)
"$BT/zipalign" -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
if [ ! -f "$OUT/dev.jks" ]; then
  test ! -e "$OUT/key.pass"
  openssl rand -hex 24 > "$OUT/key.pass"
  export DICE_KEY_PASS=$(cat "$OUT/key.pass")
  keytool -genkeypair -keystore "$OUT/dev.jks" -alias dice-dev -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=dice development only" -storepass:env DICE_KEY_PASS -keypass:env DICE_KEY_PASS >/dev/null 2>&1
fi
export DICE_KEY_PASS=$(cat "$OUT/key.pass")
"$BT/apksigner" sign --ks "$OUT/dev.jks" --ks-key-alias dice-dev --ks-pass env:DICE_KEY_PASS --key-pass env:DICE_KEY_PASS --out "$OUT/dice-dev.apk" "$OUT/aligned.apk"
unset DICE_KEY_PASS
"$BT/apksigner" verify --verbose "$OUT/dice-dev.apk"
ls -lh "$OUT/dice-dev.apk"

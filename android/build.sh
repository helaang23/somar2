#!/usr/bin/env bash
# Builds a signed, offline APK of the web game: android/build.sh  ->  android/out/Solmar-<version>.apk
# Needs a JDK, aapt2 + zipalign + apksigner and either d8 or dx on PATH (Android SDK build-tools, or the Ubuntu packages
# aapt, zipalign, apksigner, dalvik-exchange), ANDROID_JAR (platform 36), and a signing key in SOLMAR_KEYSTORE / SOLMAR_KEYPASS.
# Keep that key: Android accepts an update only when it is signed with the same one.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=${VERSION:-1.0.0}; CODE=${CODE:-1}
JAR=${ANDROID_JAR:-${ANDROID_HOME:-}/platforms/android-36/android.jar}
RES=${ANDROID_RES:-$JAR}  # framework resources to link against, when an old aapt2 cannot read the newest
OUT=android/out; W=$(mktemp -d); mkdir -p "$OUT" "$W/assets" "$W/classes"
npx tsc --noEmit
npx vite build --logLevel warn
cp -r dist "$W/assets/www"
mkdir -p "$W/assets/www/fonts"; cp android/fonts/* "$W/assets/www/fonts/"
node android/fonts.cjs "$W/assets/www"
aapt2 compile --dir android/res -o "$W/res.zip"
aapt2 link -o "$W/base.apk" -I "$RES" --manifest android/AndroidManifest.xml --min-sdk-version 26 --target-sdk-version 36 --version-code "$CODE" --version-name "$VERSION" -A "$W/assets" "$W/res.zip"
javac -nowarn --release 8 -cp "$JAR" -d "$W/classes" $(find android/src -name '*.java')
if command -v d8 >/dev/null; then d8 --release --min-api 26 --lib "$JAR" --output "$W" $(find "$W/classes" -name '*.class')
else dalvik-exchange --dex --min-sdk-version=26 --output="$W/classes.dex" "$W/classes"; fi
(cd "$W" && zip -q base.apk classes.dex)
zipalign -f -p 4 "$W/base.apk" "$W/aligned.apk"
apksigner sign --v4-signing-enabled false --ks "$SOLMAR_KEYSTORE" --ks-pass "pass:$SOLMAR_KEYPASS" --out "$OUT/Solmar-$VERSION.apk" "$W/aligned.apk"
apksigner verify --verbose "$OUT/Solmar-$VERSION.apk" | head -5
ls -l "$OUT/Solmar-$VERSION.apk"

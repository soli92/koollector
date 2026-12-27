#!/usr/bin/env bash
# Compila l'app per telefono e prepara l'APK di prova e l'AAB per Google Play. Non pubblica nulla.
#
#   ANDROID_HOME=<sdk 36> scripts/release-android.sh <cartella di uscita> [--solo-firma]
#
# L'APK usa la chiave di prova di Expo (pubblica): ha la stessa firma degli APK gia' installati, quindi li aggiorna.
# L'AAB si firma solo con queste tre variabili, che restano alla persona:
#   KOOLLECTOR_KEYSTORE, KOOLLECTOR_KEY_ALIAS, KOOLLECTOR_KEYSTORE_PASSWORD
# BUNDLETOOL=<bundletool.jar>, facoltativo, convalida l'AAB. --solo-firma riusa l'ultima compilazione.
set -euo pipefail
: "${ANDROID_HOME:?serve la cartella con SDK Android}"
out="$(mkdir -p "${1:?serve la cartella di uscita}" && cd "$1" && pwd)"
cd "$(dirname "$0")/../apps/mobile"
name="koollector-$(node -p 'const e = require("./app.json").expo; e.version + "-" + e.android.versionCode')"
# Cartella nuova a ogni esecuzione. E' anche la cache di Metro: quella vecchia conserverebbe gli EXPO_PUBLIC_*
# della compilazione precedente, e l'app punterebbe a un altro server.
work="$(mktemp -d)"
export TMPDIR="$work"

if [ "${2:-}" != "--solo-firma" ]; then
  export CI=1 EXPO_PUBLIC_API_URL="${EXPO_PUBLIC_API_URL:-https://koollector-api.vercel.app}"
  npx expo prebuild -p android --no-install
  echo "sdk.dir=$ANDROID_HOME" > android/local.properties
  (cd android && ./gradlew assembleRelease bundleRelease --console=plain)
fi

tools="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
outputs=android/app/build/outputs

# Senza le librerie per emulatori l'APK e' molto piu' leggero.
cp $outputs/apk/release/app-release.apk "$work/a.apk"
zip -qd "$work/a.apk" 'lib/x86/*' 'lib/x86_64/*' 'META-INF/*.SF' 'META-INF/*.RSA' || true
"$tools/zipalign" -f -P 16 4 "$work/a.apk" "$work/b.apk"
"$tools/apksigner" sign --v4-signing-enabled false --ks android/app/debug.keystore --ks-pass pass:android \
  --out "$out/$name.apk" "$work/b.apk"
"$tools/zipalign" -c -P 16 4 "$out/$name.apk"
"$tools/aapt2" dump badging "$out/$name.apk" | grep ^package
"$tools/apksigner" verify --print-certs "$out/$name.apk" | grep SHA-1
echo "APK pronto: $out/$name.apk"

if [ -z "${KOOLLECTOR_KEYSTORE:-}" ]; then
  echo "AAB non preparato: manca KOOLLECTOR_KEYSTORE."
  exit 0
fi
: "${KOOLLECTOR_KEY_ALIAS:?}" "${KOOLLECTOR_KEYSTORE_PASSWORD:?}"
cp $outputs/bundle/release/app-release.aab "$work/a.aab"
zip -qd "$work/a.aab" 'META-INF/*.SF' 'META-INF/*.RSA' 'META-INF/MANIFEST.MF' || true
jarsigner -keystore "$KOOLLECTOR_KEYSTORE" -storepass:env KOOLLECTOR_KEYSTORE_PASSWORD \
  -keypass:env KOOLLECTOR_KEYSTORE_PASSWORD "$work/a.aab" "$KOOLLECTOR_KEY_ALIAS" > /dev/null
[ -z "${BUNDLETOOL:-}" ] || java -jar "$BUNDLETOOL" validate --bundle="$work/a.aab" > /dev/null
cp "$work/a.aab" "$out/$name.aab"
echo "AAB pronto: $out/$name.aab"
keytool -printcert -jarfile "$out/$name.aab" | grep SHA1:

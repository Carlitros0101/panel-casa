#!/usr/bin/env bash
# Arma casa.apk con las herramientas de Android, sin Gradle ni librerías externas.
set -euo pipefail
cd "$(dirname "$0")"
BT="$ANDROID_HOME/build-tools/$(ls "$ANDROID_HOME/build-tools" | grep -E '^[0-9.]+$' | sort -V | tail -1)"
JAR=$(ls "$ANDROID_HOME"/platforms/android-3[0-9]/android.jar | sort -V | tail -1)
echo "Herramientas: $BT, $JAR"
rm -rf salida; mkdir -p salida/gen salida/clases salida/dex res/raw
python3 alarma.py res/raw/alarma.wav
"$BT/aapt2" compile --dir res -o salida/res.zip
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml --java salida/gen -0 .wav \
  --min-sdk-version 24 --target-sdk-version 29 --version-code "${VERSION:-1}" --version-name "1.${VERSION:-1}" \
  -o salida/base.apk salida/res.zip
javac -encoding UTF-8 -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR" -d salida/clases $(find src salida/gen -name '*.java')
"$BT/d8" --release --min-api 24 --lib "$JAR" --output salida/dex $(find salida/clases -name '*.class')
(cd salida/dex && zip -q ../base.apk classes.dex)
"$BT/zipalign" -p 4 salida/base.apk salida/alineada.apk
# Firma nueva en cada armado: para poner otra versión de la app hay que desinstalar la anterior.
CLAVE=$(openssl rand -hex 16)
keytool -genkeypair -keystore salida/firma.jks -storepass "$CLAVE" -alias casa -keyalg RSA -keysize 2048 -validity 10000 -dname CN=Casa 2>/dev/null
"$BT/apksigner" sign --ks salida/firma.jks --ks-pass "pass:$CLAVE" --out salida/casa.apk salida/alineada.apk
"$BT/apksigner" verify --verbose --min-sdk-version 24 salida/casa.apk
"$BT/aapt2" dump badging salida/casa.apk | grep -E '^(package|sdk|target|launchable|uses-perm)'
ls -l salida/casa.apk

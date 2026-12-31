#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# Softfonix v0.4.0 — Instalador por Cable USB (ADB) para macOS / Linux
# Xiaomi Redmi Note 14 (HyperOS · com.softfonix.recorder · 100% local-first)
# =============================================================================
APK_PATH="./Softfonix-RedmiNote14-arm64.apk"
SERVER_URL=""
API_KEY="softfonix-uni-dev-key-2026"
DRIVE_URL=""
MODEL_TIER="base-q8"
SKIP_MODEL=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --apk) APK_PATH="$2"; shift 2 ;;
    --server-url) SERVER_URL="$2"; shift 2 ;;
    --api-key) API_KEY="$2"; shift 2 ;;
    --drive-url) DRIVE_URL="$2"; shift 2 ;;
    --model) MODEL_TIER="$2"; shift 2 ;;
    --skip-model) SKIP_MODEL=1; shift ;;
    *) echo "Opción desconocida: $1"; exit 1 ;;
  esac
done

PKG="com.softfonix.recorder"
ACTIVITY="com.softfonix.recorder/com.granolauni.recorder.MainActivity"
RELEASE_APK_URL="https://github.com/JoseBlandonDev/softfonix/releases/latest/download/Softfonix-RedmiNote14-arm64.apk"

if [ "$MODEL_TIER" = "small-q5" ]; then
  MODEL_FILE="ggml-small-q5_1.bin"
  MIN_BYTES=175000000
else
  MODEL_FILE="ggml-base-q8_0.bin"
  MIN_BYTES=75000000
fi
MODEL_URL="https://huggingface.co/ggerganov/whisper.cpp/resolve/main/$MODEL_FILE"

if ! command -v adb >/dev/null 2>&1; then
  echo "[ERROR] No se encontró 'adb' en tu PATH."
  echo "  macOS: brew install android-platform-tools"
  echo "  Ubuntu/Debian: sudo apt-get install -y adb"
  exit 1
fi

if [ ! -f "$APK_PATH" ]; then
  echo ">>> Descargando Softfonix-RedmiNote14-arm64.apk desde GitHub Releases..."
  curl -fsSL -L -o "$APK_PATH" "$RELEASE_APK_URL"
fi

echo ">>> Verificando Xiaomi Redmi Note 14 conectado por USB..."
adb devices

echo ">>> Instalando Softfonix v0.4.0..."
adb install -r "$APK_PATH"

echo ">>> Concediendo permisos de micrófono y notificaciones..."
adb shell pm grant "$PKG" android.permission.RECORD_AUDIO || true
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true

echo ">>> Desactivando optimización de batería (Doze / segundo plano)..."
adb shell dumpsys deviceidle whitelist +"$PKG" || true
adb shell cmd appops set "$PKG" RUN_IN_BACKGROUND allow || true

echo ">>> Eliminando modelo legacy ggml-tiny-q5_1.bin (si existe)..."
adb shell rm -f "/sdcard/Android/data/$PKG/files/models/ggml-tiny-q5_1.bin" || true

# Abrir una vez para que Android cree carpetas internas
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
sleep 2

if [ "$SKIP_MODEL" -eq 0 ]; then
  mkdir -p .cache
  LOCAL_MODEL=".cache/$MODEL_FILE"
  if [ ! -f "$LOCAL_MODEL" ] || [ "$(wc -c < "$LOCAL_MODEL")" -lt "$MIN_BYTES" ]; then
    echo ">>> Descargando $MODEL_FILE para empujar por USB..."
    curl -fsSL -L -o "$LOCAL_MODEL" "$MODEL_URL"
  fi
  echo ">>> Copiando $MODEL_FILE al Redmi Note 14 por USB..."
  adb shell mkdir -p "/sdcard/Android/data/$PKG/files/models"
  adb push "$LOCAL_MODEL" "/sdcard/Android/data/$PKG/files/models/$MODEL_FILE"
fi

if [ -n "$SERVER_URL" ]; then
  echo ">>> Guardando servidor opcional $SERVER_URL ..."
  adb shell am start -n "$ACTIVITY" --es pair_url "$SERVER_URL" --es pair_key "$API_KEY" --es pair_drive "$DRIVE_URL"
else
  adb shell am start -n "$ACTIVITY" --ez refresh_model true
fi

echo ""
echo "Listo! Softfonix v0.4.0 quedó instalado en modo 100% local."
echo "  Verifica en HyperOS:"
echo "  1. Info de la app -> Ahorro de batería -> 'Sin restricciones'"
echo "  2. Info de la app -> Activar 'Inicio automático'"
echo "  3. Vista de apps recientes -> poner candado a Softfonix"

#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# Softfonix — Instalador automático por Cable USB (ADB) para macOS / Linux
# Xiaomi Redmi Note 14 (HyperOS · com.softfonix.recorder)
# =============================================================================
APK_PATH="${1:-./Softfonix-RedmiNote14-arm64.apk}"
PKG="com.softfonix.recorder"

if ! command -v adb >/dev/null 2>&1; then
  echo "[ERROR] No se encontró 'adb' en tu PATH."
  echo "  macOS: brew install android-platform-tools"
  echo "  Ubuntu/Debian: sudo apt-get install -y adb"
  exit 1
fi

if [ ! -f "$APK_PATH" ]; then
  echo "[ERROR] No se encontró el APK en: $APK_PATH"
  echo "Descarga Softfonix-RedmiNote14-arm64.apk desde /celular."
  exit 1
fi

echo ">>> Verificando Xiaomi Redmi Note 14 conectado por USB..."
adb devices

echo ">>> Instalando Softfonix (requiere 'Instalar vía USB' activo en HyperOS)..."
adb install -r "$APK_PATH"

echo ">>> Concediendo permisos de micrófono y notificaciones..."
adb shell pm grant "$PKG" android.permission.RECORD_AUDIO || true
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true

echo ">>> Desactivando optimización de batería (Doze / segundo plano)..."
adb shell dumpsys deviceidle whitelist +"$PKG" || true
adb shell cmd appops set "$PKG" RUN_IN_BACKGROUND allow || true

echo ">>> Abriendo Softfonix en tu Redmi Note 14..."
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true

echo ""
echo "Listo! Siguiente paso en el celular:"
echo "  1. Pulsa 'Descargar modelo Whisper Español (57 MB)' en Wi-Fi."
echo "  2. Ajustes -> 'Pegar JSON del Panel Web' -> Probar conexión."
echo "  3. Info de la app -> Inicio automático (ON) y candado en recientes."

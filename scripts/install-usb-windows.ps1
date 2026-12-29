# =============================================================================
# Softfonix — Instalador automático por Cable USB (ADB) para Windows PowerShell
# Xiaomi Redmi Note 14 (HyperOS · com.softfonix.recorder)
# =============================================================================
param(
  [string]$ApkPath = ".\Softfonix-RedmiNote14-arm64.apk"
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {
  Write-Host "[ERROR] No se encontró 'adb' en tu PATH." -ForegroundColor Red
  Write-Host "Instálalo con: winget install Google.PlatformTools" -ForegroundColor Yellow
  exit 1
}

if (-not (Test-Path $ApkPath)) {
  Write-Host "[ERROR] No se encontró el APK en: $ApkPath" -ForegroundColor Red
  Write-Host "Descarga Softfonix-RedmiNote14-arm64.apk desde /celular y colócalo junto a este script." -ForegroundColor Yellow
  exit 1
}

Write-Host ">>> Verificando Xiaomi Redmi Note 14 conectado por USB..." -ForegroundColor Cyan
adb devices

Write-Host ">>> Instalando Softfonix (requiere 'Instalar vía USB' activo en HyperOS)..." -ForegroundColor Cyan
adb install -r "$ApkPath"

Write-Host ">>> Concediendo permisos de micrófono y notificaciones..." -ForegroundColor Cyan
adb shell pm grant com.softfonix.recorder android.permission.RECORD_AUDIO
adb shell pm grant com.softfonix.recorder android.permission.POST_NOTIFICATIONS

Write-Host ">>> Desactivando optimización de batería (Doze / segundo plano)..." -ForegroundColor Cyan
adb shell dumpsys deviceidle whitelist +com.softfonix.recorder
adb shell cmd appops set com.softfonix.recorder RUN_IN_BACKGROUND allow

Write-Host ">>> Abriendo Softfonix en tu Redmi Note 14..." -ForegroundColor Green
adb shell monkey -p com.softfonix.recorder -c android.intent.category.LAUNCHER 1 | Out-Null

Write-Host "`nListo! Siguiente paso en el celular:" -ForegroundColor Green
Write-Host "  1. Pulsa 'Descargar modelo Whisper Español (57 MB)' en Wi-Fi."
Write-Host "  2. Ajustes de la app -> 'Pegar JSON del Panel Web' -> Probar conexión."
Write-Host "  3. Info de la app -> Inicio automático (ON) y candado en recientes."

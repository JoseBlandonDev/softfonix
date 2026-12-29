# =============================================================================
# Softfonix — Instalador Zero-Touch por Cable USB (ADB) para Windows PowerShell
# Xiaomi Redmi Note 14 (HyperOS · com.softfonix.recorder)
# =============================================================================
param(
  [string]$ApkPath = ".\Softfonix-RedmiNote14-arm64.apk",
  [string]$ServerUrl = "",
  [string]$ApiKey = "softfonix-uni-dev-key-2026",
  [string]$DriveUrl = "",
  [switch]$SkipModelDownload
)

$ErrorActionPreference = "Stop"
$Pkg = "com.softfonix.recorder"
$Activity = "com.softfonix.recorder/com.granolauni.recorder.MainActivity"
$ReleaseApkUrl = "https://github.com/JoseBlandonDev/softfonix/releases/latest/download/Softfonix-RedmiNote14-arm64.apk"
$ModelUrl = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin"

# 1. Localizar o instalar adb
if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {
  $SdkAdb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"
  if (Test-Path $SdkAdb) {
    $env:PATH = "$(Split-Path $SdkAdb);$env:PATH"
  } elseif (Get-Command winget -ErrorAction SilentlyContinue) {
    Write-Host ">>> Instalando Android Platform Tools (adb) con winget..." -ForegroundColor Cyan
    winget install --id Google.PlatformTools -e --accept-source-agreements --accept-package-agreements
    $WinGetAdb = Get-ChildItem -Path "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Filter "adb.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($WinGetAdb) {
      $env:PATH = "$($WinGetAdb.DirectoryName);$env:PATH"
    }
  }
}

if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {
  Write-Host "[ERROR] No se encontró 'adb'. Instálalo con: winget install Google.PlatformTools" -ForegroundColor Red
  exit 1
}

# 2. Descargar APK desde GitHub Release si no existe localmente
if (-not (Test-Path $ApkPath)) {
  Write-Host ">>> Descargando Softfonix-RedmiNote14-arm64.apk desde GitHub Releases..." -ForegroundColor Cyan
  Invoke-WebRequest -Uri $ReleaseApkUrl -OutFile $ApkPath -UseBasicParsing
}

Write-Host ">>> Verificando Xiaomi Redmi Note 14 conectado por USB..." -ForegroundColor Cyan
adb devices

Write-Host ">>> Instalando Softfonix (requiere 'Instalar vía USB' activo en HyperOS)..." -ForegroundColor Cyan
adb install -r "$ApkPath"

Write-Host ">>> Concediendo permisos de micrófono y notificaciones..." -ForegroundColor Cyan
adb shell pm grant $Pkg android.permission.RECORD_AUDIO
adb shell pm grant $Pkg android.permission.POST_NOTIFICATIONS

Write-Host ">>> Desactivando optimización de batería (Doze / segundo plano)..." -ForegroundColor Cyan
adb shell dumpsys deviceidle whitelist +$Pkg
adb shell cmd appops set $Pkg RUN_IN_BACKGROUND allow

# 3. Abrir una vez para que Android cree /sdcard/Android/data/com.softfonix.recorder/files/models
adb shell monkey -p $Pkg -c android.intent.category.LAUNCHER 1 | Out-Null
Start-Sleep -Seconds 2

# 4. Descargar y empujar ggml-base-q5_1.bin (57 MB) por USB (100% offline en clase)
if (-not $SkipModelDownload) {
  $CacheDir = ".\.cache"
  New-Item -ItemType Directory -Force -Path $CacheDir | Out-Null
  $LocalModel = Join-Path $CacheDir "ggml-base-q5_1.bin"
  if (-not (Test-Path $LocalModel) -or (Get-Item $LocalModel).Length -lt 20000000) {
    Write-Host ">>> Descargando ggml-base-q5_1.bin (~57 MB) para empujar por USB..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri $ModelUrl -OutFile $LocalModel -UseBasicParsing
  }
  Write-Host ">>> Copiando modelo Whisper al Redmi Note 14 por USB..." -ForegroundColor Cyan
  adb shell mkdir -p "/sdcard/Android/data/$Pkg/files/models"
  adb push "$LocalModel" "/sdcard/Android/data/$Pkg/files/models/ggml-base-q5_1.bin"
}

# 5. Auto-emparejar con Vercel / Supabase mediante Intent USB
if (-not [string]::IsNullOrWhiteSpace($ServerUrl)) {
  Write-Host ">>> Auto-emparejando Softfonix con $ServerUrl ..." -ForegroundColor Cyan
  adb shell am start -n $Activity --es pair_url "$ServerUrl" --es pair_key "$ApiKey" --es pair_drive "$DriveUrl"
} else {
  adb shell am start -n $Activity
}

Write-Host "`nListo! En tu Redmi Note 14 solo verifica manualmente en HyperOS:" -ForegroundColor Green
Write-Host "  1. Info de la app -> Ahorro de batería -> 'Sin restricciones'"
Write-Host "  2. Info de la app -> Activar 'Inicio automático'"
Write-Host "  3. Vista de apps recientes -> poner candado a Softfonix"

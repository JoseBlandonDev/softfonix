# Configuración Android — Xiaomi Redmi Note 14 (APK Compilado + `whisper.cpp` ARMv8.2 DotProd + Silero VAD)

El proyecto en `/android-app` ya integra **compilación real** de `whisper.cpp` (NDK `27.2.12479018` + CMake `3.22.1`, optimizado con **`armv8.2-a+fp16+dotprod`** para **Xiaomi Redmi Note 14**: MediaTek Helio G99-Ultra 4G / Dimensity 7025-Ultra 5G, 8 GB RAM / 256 GB UFS 2.2), **Silero VAD (`silero_vad.onnx`)** vía ONNX Runtime Android, **descargador Wi-Fi dentro de la app** para `ggml-base-q5_1.bin` (~57 MB), **Foreground Service** compatible con Android 14/15 · Xiaomi HyperOS (`FOREGROUND_SERVICE_TYPE_MICROPHONE`), sincronización de horarios desde `/api/materias` y cola de reintentos offline.

---

## 1. Instalación rápida en el Redmi Note 14 (Sin Android Studio)

1. Descarga el APK compilado:
   - Desde la vista web **`/celular`** (**Descargar APK**) o copia `AulaGranola-RedmiNote14-arm64.apk` al teléfono.
2. Ábrelo y acepta **Instalar aplicaciones desconocidas**.
3. Al abrir **AulaGranola**:
   - Pulsa el banner amarillo **"Descargar modelo Whisper Español (57 MB)"** conectado a Wi-Fi (se guarda en `filesDir/models/ggml-base-q5_1.bin` con verificación de tamaño y descarga atómica `.part`).
   - Cuando termine, verás el indicador verde: **"Whisper C++ ARM64 + Silero VAD listos (100% offline)"**.
4. Emparejamiento en 1 clic con Vercel + Supabase:
   - Abre **`/celular`** en tu navegador, introduce tu URL de Vercel (o IP local) y tu `INGEST_API_KEY`, pulsa **Copiar JSON de emparejamiento**.
   - En la app Android toca el ícono de **Ajustes** (engranaje) → **Pegar JSON del Panel Web** → **Probar conexión y sincronizar materias** → **Guardar**.

---

## 2. Recompilar desde fuente (Android Studio o CLI)

1. Ejecuta el script que clona `whisper.cpp` y descarga `silero_vad.onnx` (no se suben a Git para mantener liviano el repositorio):
   ```bash
   ./android-app/scripts/fetch-native-deps.sh
   ```
2. Asegúrate de tener instalados en el SDK:
   - `compileSdk = 35` (`minSdk = 26`, `targetSdk = 35`)
   - `NDK (Side by side)` `27.2.12479018`
   - `CMake` `3.22.1`
   - Gradle `8.8` / AGP `8.5.2`
3. Compila el APK ARM64:
   ```bash
   cd android-app
   ./gradlew assembleDebug --no-daemon
   ```
   Salida: `android-app/app/build/outputs/apk/debug/app-debug.apk`.

### Detalles técnicos clave para Xiaomi Redmi Note 14
- **Aceleración ARMv8.2-A FP16 + DotProd**: Tanto el Helio G99-Ultra (2× Cortex-A76 + 6× Cortex-A55) como el Dimensity 7025-Ultra (2× Cortex-A78 + 6× Cortex-A55) soportan `neon-fp16` y `neon-dotprod` (`asimdhp` / `asimddp`). Compilamos con `-march=armv8.2-a+fp16+dotprod` y `GGML_CPU_ARM_ARCH=armv8.2-a+fp16+dotprod` para acelerar 2–3× la inferencia cuantizada `Q5_1` consumiendo menos batería.
- **`whisper.cpp` en CPU NEON puro**: `cparams.use_gpu = false`, `n_threads = 4`, `language = "es"`, `no_context = true` (evita bucles de repetición entre bloques de 10–15 s) y un `initial_prompt` contextual de Ingeniería de Sistemas.
- **Silero VAD v4/v5**: `OnnxSileroVad.kt` inspecciona dinámicamente los tensores (`state` para v5 o `h`/`c` para v4) sobre ventanas exactas de 512 muestras (32 ms @ 16 kHz) con fallback automático a energía RMS si ocurre cualquier error.

---

## 3. Almacenamiento `.wav` y Autosync con Google Drive (>4 TB)

`WavFileWriter.kt` guarda cada grabación en PCM 16 kHz mono 16-bit (~115 MB/hora; ~190 MB por clase de 1:40 h) en:
```text
Almacenamiento interno/Documentos/Clases/[Materia]/YYYY-MM-DD.wav
```
Si no hay señal Wi-Fi/datos al pulsar **Detener y Sincronizar Clase**, `ApiSyncClient.kt` guarda `sync_payload_*.json` en la misma carpeta y habilita el botón **"Reintentar N clase(s) offline"** en la pantalla principal.

### Configurar Autosync para Google Drive (FolderSync / Autosync Drive)
1. Instala **Autosync for Google Drive** (o **FolderSync**) en el Redmi Note 14.
2. Par de sincronización:
   - **Carpeta local**: `/Documents/Clases`
   - **Carpeta remota en Drive**: `/Universidad/Grabaciones_Clases`
3. Método: **Solo subir (Upload only)** + **Solo con Wi-Fi**.
4. Pega la URL de la carpeta de Drive en el campo opcional de `/celular` antes de copiar el JSON de emparejamiento.

---

## 4. Permisos de batería obligatorios en Xiaomi HyperOS (Android 14/15)

> Aplica estos 4 ajustes para que Xiaomi no cierre el servicio en clases de 1:30–1:40 h con pantalla apagada:

1. **Ahorro de batería → Sin restricciones**:
   Mantén pulsado `AulaGranola` → *Información de la aplicación* → *Ahorro de batería* → **Sin restricciones**.
2. **Inicio automático en segundo plano → Activado**.
3. **Bloquear en multitarea**:
   Abre apps recientes → mantén pulsada `AulaGranola` → pulsa el **Candado**.
4. **Desactivar "Pausar actividad de la app si no se usa"**.
5. *(Recomendado)* Activa **No molestar** durante clase para evitar interrupciones en `AudioRecord`.

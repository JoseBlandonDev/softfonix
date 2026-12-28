# Configuración Android Studio — Xiaomi Redmi Note 12 (`whisper.cpp` + Silero VAD + Drive)

Esta guía te lleva paso a paso desde el esqueleto en `/android-app` hasta grabar y transcribir localmente tus clases de 1:30–1:40 h en un **Xiaomi Redmi Note 12 (Snapdragon 685, 8 GB RAM / 256 GB almacenamiento)** sin pagar API de audio.

---

## 1. Abrir el proyecto y requisitos en Android Studio
- **Android Studio**: Ladybug (2024.2+) o superior.
- **JDK**: 17 (incluido en Android Studio).
- **Android SDK**: `API 35` (`compileSdk = 35`, `minSdk = 26`).
- **NDK & CMake** (SDK Manager → SDK Tools):
  - `NDK (Side by side)` versión `26.x` o `27.x`
  - `CMake` versión `3.22.1`
- Arquitectura compilada: `arm64-v8a` (Snapdragon 685).

---

## 2. Agregar `whisper.cpp` y el modelo `ggml-base-q5_1.bin`

### 2.1 Clonar `whisper.cpp` dentro de C++
En la terminal, desde la raíz del repo:
```bash
git clone --depth 1 https://github.com/ggml-org/whisper.cpp.git \
  android-app/app/src/main/cpp/whisper.cpp
```
Luego abre `android-app/app/src/main/cpp/CMakeLists.txt` y descomenta:
```cmake
add_subdirectory(whisper.cpp)
target_compile_definitions(granola_whisper_jni PRIVATE ENABLE_REAL_WHISPER=1)
target_include_directories(granola_whisper_jni PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/whisper.cpp/include)
target_link_libraries(granola_whisper_jni whisper log android)
```
El bridge [`whisper_jni_stub.cpp`](app/src/main/cpp/whisper_jni_stub.cpp) ya está configurado con los parámetros recomendados para el Redmi Note 12:
- `language = "es"`
- `n_threads = 4` (usa los 4 núcleos grandes Cortex-A73 sin sobrecalentar el equipo en clases de 100 min)
- `WHISPER_SAMPLING_GREEDY` para latencia baja.

### 2.2 Descargar `ggml-base-q5_1.bin`
Coloca el modelo cuantizado (~60 MB) en `app/src/main/assets/models/ggml-base-q5_1.bin`:
```bash
mkdir -p android-app/app/src/main/assets/models
curl -L -o android-app/app/src/main/assets/models/ggml-base-q5_1.bin \
  https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin
```
*(El archivo `*.bin` está en `.gitignore` para no inflar tu repositorio Git.)*

---

## 3. Agregar Silero VAD (`silero_vad.onnx`) en bloques de 10–15 s

1. Descomenta la dependencia en `android-app/app/build.gradle.kts`:
   ```kotlin
   implementation("com.microsoft.onnxruntime:onnxruntime-android:1.19.2")
   ```
2. Descarga el modelo `silero_vad.onnx` (~2 MB) en `app/src/main/assets/models/silero_vad.onnx`:
   ```bash
   curl -L -o android-app/app/src/main/assets/models/silero_vad.onnx \
     https://github.com/snakers4/silero-vad/raw/master/src/silero_vad/data/silero_vad.onnx
   ```
3. Crea una clase `OnnxSileroVad : VoiceActivityDetector` implementando la interfaz de [`SileroVadChunker.kt`](app/src/main/java/com/granolauni/recorder/whisper/SileroVadChunker.kt) y pásala al constructor de `SileroVadChunker(...)` en `RecordingTranscriptionService.kt`. Así solo se envían bloques de habla real de 10–15 s a `whisper.cpp`, ahorrando batería y evitando alucinaciones en silencios largos.

---

## 4. Almacenamiento `.wav` y Autosync con Google Drive (>4 TB)

`WavFileWriter.kt` guarda cada grabación en PCM 16 kHz mono 16-bit (~115 MB por hora; ~190 MB por clase de 1:40 h) en:
```
Almacenamiento interno/Documentos/Clases/[Materia]/YYYY-MM-DD.wav
```
Ejemplo: `Documentos/Clases/Algebra_Lineal/2027-01-19.wav`.

### Configurar Autosync para Google Drive (FolderSync / Autosync Drive)
1. Instala **Autosync for Google Drive** (o **FolderSync**) en el Redmi Note 12.
2. Crea un par de carpetas sincronizadas:
   - **Carpeta local**: `/Documents/Clases`
   - **Carpeta remota en Drive**: `/Universidad/Grabaciones_Clases`
3. Método: **Solo subir (Upload only)** y activar **Solo con Wi-Fi** (para no gastar datos móviles entre descansos de 20 min).
4. En el ícono de ajustes (engranaje) dentro de **AulaGranola**, pega la URL de tu carpeta de Google Drive (o el enlace específico del `.wav`) + tu URL desplegada en Vercel + el valor de `INGEST_API_KEY` (`x-app-key`).

---

## 5. Permisos de batería a desactivar en MIUI 14 / Xiaomi HyperOS

> **Muy importante en Xiaomi:** El sistema suele matar grabaciones de >20 minutos en segundo plano si no aplicas estos 4 ajustes en el Redmi Note 12:

1. **Ahorro de batería de la app → Sin restricciones**
   - Mantén pulsado el ícono de `AulaGranola` → *Información de la aplicación* → *Ahorro de batería* → selecciona **Sin restricciones**.
2. **Inicio automático en segundo plano → Activado**
   - En *Información de la aplicación* → activa **Inicio automático**.
3. **Bloquear app en multitarea**
   - Abre la vista de apps recientes → mantén pulsada la tarjeta de `AulaGranola` → pulsa el ícono de **Candado**.
4. **Desactivar "Pausar actividad de la app si no se usa"**
   - En *Información de la aplicación* → desmarca *Pausar actividad de la app si no se usa* y verifica que el permiso de **Micrófono** esté en *Permitir solo mientras la app está en uso* (el Foreground Service tipo `microphone` mantiene el acceso mientras graba con pantalla apagada).
5. *(Recomendado)* Activa **No molestar** durante clase para evitar que una llamada o notificación interrumpa el `AudioRecord`.

---

## 6. Conectar al backend Vercel

1. En Vercel, copia el valor de `INGEST_API_KEY` que configuraste en las variables de entorno.
2. Abre `AulaGranola` en el Redmi Note 12 → pulsa el botón de **Configuración** (arriba a la derecha):
   - **URL Backend**: `https://tu-proyecto.vercel.app` (o `http://TU_IP_LOCAL:3000` en red LAN durante pruebas).
   - **Header `x-app-key`**: el mismo `INGEST_API_KEY`.
3. Prueba una grabación corta de 30 segundos y pulsa **Detener y Sincronizar Clase**.
   - Si no tienes conexión al salir del aula, `ApiSyncClient.kt` guarda automáticamente un `sync_payload_*.json` junto al `.wav` para no perder nada.

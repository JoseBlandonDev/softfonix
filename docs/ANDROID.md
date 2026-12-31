# App Android

Paquete base `com.granolauni.recorder` (namespace histórico), `applicationId = com.softfonix.recorder`. minSdk según `app/build.gradle.kts`, ABI `arm64-v8a` (Redmi Note 14, ARMv8.2 FP16 + DotProd).

## Clases (`app/src/main/java/com/granolauni/recorder/`)
| Archivo | Responsabilidad |
|---|---|
| `MainActivity.kt` | UI Compose: pestañas Grabar / Grabaciones / Materias; diálogo de Ajustes (modelo, sync API) |
| `service/RecordingTranscriptionService.kt` | Foreground Service: captura, VAD, whisper, guardado incremental, stop local-first |
| `audio/AudioPreProcessor.kt` | Filtro pasa-altas 80 Hz, normalización (≤8x), padding, rechazo de silencio |
| `audio/WavFileWriter.kt` | WAV 16 kHz mono, cabecera actualizable (`flushHeader`) |
| `whisper/OnnxSileroVad.kt` | VAD Silero (ONNX Runtime): prob ≥ 0.45 y rms ≥ 85 |
| `whisper/SileroVadChunker.kt` | Agrupa voz en segmentos; pre-roll 320 ms; corte por silencio o máx. 5.6 s |
| `whisper/WhisperCppBridge.kt` | Motor whisper, JNI, limpieza de alucinaciones, `BEAM_SIZE`, prompt en español |
| `whisper/ModelDownloadManager.kt` | Descarga de modelos (`BASE_Q8_0` 78 MB / `SMALL_Q5_1` 181 MB) |
| `data/LocalStudyRepository.kt` | Materias del usuario, índice de sesiones, transcripción/anclas, preferencias |
| `network/ApiSyncClient.kt` | Cliente OkHttp hacia `/api/clases/ingest` (opcional) |
| `model/RecorderModels.kt` | Modelos de datos (`SubjectItem.FREE_SESSION` para clase sin materia) |
| `cpp/whisper_jni_stub.cpp` | JNI a whisper.cpp: parámetros, filtro solo-español |
| `cpp/CMakeLists.txt` | Fuerza `-O3 -DNDEBUG -march=armv8.2-a+fp16+dotprod` |

## Almacenamiento
`Documentos/Clases/<Materia>/<fecha-hora>.{txt,wav,anchors.json}`. Modelos en almacenamiento interno de la app.

## Compilar
```bash
./android-app/scripts/fetch-native-deps.sh   # clona whisper.cpp y baja silero_vad.onnx
./android-app/gradlew -p android-app assembleDebug --no-daemon
# APK: android-app/app/build/outputs/apk/debug/app-debug.apk
```
Requisitos: JDK 17, Android SDK 35, NDK 27.2.12479018, CMake 3.22.1, AGP 8.5.2, Gradle 8.8.

## Depurar en el dispositivo
`adb logcat -s WhisperCppJNI Softfonix` — el JNI imprime "Filtro solo-español: N tokens suprimidos" al cargar el modelo.

## HyperOS / batería
Ver `android-app/SETUP_ANDROID.md`: autoinicio, "Sin restricciones" de batería, fijar app en recientes.

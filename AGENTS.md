# AGENTS.md — Guía para agentes de IA

Este archivo es autosuficiente: **no dependas de ninguna conversación previa**. Lee también `docs/ARCHITECTURE.md` y `docs/ROADMAP.md`.

## Proyecto en una frase
Softfonix graba y transcribe clases en español **offline en un Redmi Note 14** (Kotlin + whisper.cpp) y ofrece un panel web opcional (Next.js 16 + Supabase + Gemini).

## Reglas duras
1. **Local-first**: Android jamás debe requerir red para grabar/transcribir. Sync API OFF por defecto.
2. **Sin datos falsos**: prohibido sembrar materias/clases/prompts de ejemplo (código, SQL, UI, docs de usuario). Prompts genéricos solamente.
3. **Solo español**: `language="es"`, `detect_language=false`, filtro de tokens ingleses (ver `docs/TRANSCRIPTION_TUNING.md`).
4. Respuestas/UI/docs al usuario en **español**. Tema oscuro (Obsidian), acentos Emerald/Amber, **sin morado/violeta**.
5. No subas secretos, `*.bin`, `*.apk`, `whisper.cpp/` (clon ignorado), `.kotlin/`, `.cxx/`.
6. Conserva comentarios/docstrings existentes que no estés cambiando.
7. No puedes probar micrófono/precisión real desde una VM: dilo con honestidad; la validación la hace el usuario en el teléfono.

## Mapa del repositorio
| Ruta | Qué es |
|---|---|
| `src/app/api/**` | Route handlers (ver `docs/WEB_API.md`) |
| `src/app/**/page.tsx`, `src/components/**` | UI del panel |
| `src/lib/db/repository.ts` | Capa de datos (Supabase o JSON local `/tmp/softfonix-state.json`) |
| `src/lib/ai/*` | Gemini adapter, summarizer, chunker |
| `src/lib/google/calendar.ts` | Google Calendar (modo simulación sin credenciales) |
| `supabase/migrations/` | SQL (001 esquema, 002 limpieza demo) |
| `android-app/app/src/main/java/com/granolauni/recorder/` | App Android (namespace histórico `granolauni`; applicationId `com.softfonix.recorder`) |
| `android-app/app/src/main/cpp/` | JNI + CMake; `whisper.cpp/` se descarga con `android-app/scripts/fetch-native-deps.sh` |
| `scripts/` | Instalación USB |
| `.github/workflows/build-android-apk.yml` | CI: tag `v*` → APK en Releases |

## Comandos
```bash
# Web
npm install && npm run lint && npm run build && npm run dev
# Android (requiere JDK17, SDK 35, NDK 27.2.12479018, CMake 3.22.1)
./android-app/scripts/fetch-native-deps.sh          # una vez
./android-app/gradlew -p android-app assembleDebug --no-daemon
```
Mensaje `The daemon has terminated unexpectedly` de Kotlin en el build es no fatal si termina en BUILD SUCCESSFUL.

## Definition of Done
- `npm run lint && npm run build` pasan si tocaste web.
- `assembleDebug` pasa si tocaste Android (si tocaste C++, verifica flags `-O3 -march=armv8.2-a+fp16+dotprod` en `.cxx/**/build.ninja`).
- Docs actualizados (`CHANGELOG.md`, y el doc de área relevante).
- Commits pequeños y descriptivos; para publicar APK ver `docs/RELEASE.md`.

## Trampas conocidas
- `whisper.h` cambia entre versiones; el JNI compila contra el clon descargado por el script.
- JNI: la firma `fullTranscribeChunk` debe coincidir en `whisper_jni_stub.cpp` y `WhisperCppBridge.kt`.
- Cambios de ajustes de transcripción solo se validan en dispositivo real.
- HyperOS mata servicios en segundo plano si no se excluye la app de la optimización de batería.
- Coordinación entre varios agentes: trabaja en ramas (`feat/<tema>`), evita editar a la vez `whisper_jni_stub.cpp`/`RecordingTranscriptionService.kt`.

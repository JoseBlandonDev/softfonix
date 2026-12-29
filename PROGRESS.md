# Softfonix — Progress Checklist

Sistema personal de grabación local (`whisper.cpp` + Silero VAD en Xiaomi Redmi Note 14), transcripción híbrida y resumen inteligente de clases universitarias (inspirado en Granola AI).

---

## Fundación del Monorepo
- [x] Crear `PROGRESS.md` con checklist de las 4 fases
- [x] Inicializar aplicación web Next.js (App Router, TypeScript, Tailwind CSS v4) en `/`
- [x] Configurar `.gitignore` (excluyendo dotfiles de `$HOME`, `node_modules`, `.next` y artefactos Android) y `.env.example`
- [x] Instalar dependencias (`@supabase/supabase-js`, `lucide-react`, `zod`) y crear commit inicial

## Fase 1: Base de datos en Supabase (`/supabase`)
- [x] Crear migración `/supabase/migrations/001_initial_schema.sql` con `pgvector`, `materias`, `clases`, `clase_chunks`, `tareas`, `eventos_detectados`, índices HNSW/GIN, función RPC `match_clase_chunks` y políticas RLS
- [x] Crear `/supabase/seed.sql` con 6 materias de Ingeniería de Sistemas (horario Mar–Vie) y 2 clases de prueba completas con anclas, transcripción `[MM:SS]`, chunks, tareas y eventos detectados
- [x] Verificar `npm run build` y hacer commit de Fase 1

## Fase 2: Backend y API Routes (`/src/app/api` & `/src/lib`)
- [x] Definir tipos de dominio (`/src/types/domain.ts`) y espejo de seed local (`/src/lib/db/mock-seed.ts`)
- [x] Implementar cliente Supabase y repositorio dual con persistencia JSON local en `/tmp/aula-granola-state.json` cuando no hay credenciales
- [x] Implementar adaptador Gemini API (`/src/lib/ai/gemini-adapter.ts`) con Structured Outputs JSON estricto, fallback configurable (`GEMINI_MODEL_PRIMARY` / `GEMINI_MODEL_FALLBACK`) y embeddings 768-dim
- [x] Implementar chunker de transcripción y `summarizer.ts` con extractor determinista offline de respaldo
- [x] Implementar servicio Google Calendar OAuth2 (`/src/lib/google/calendar.ts`) con modo simulación automático
- [x] Crear endpoints:
  - [x] `POST /api/clases/ingest` (protegido por `x-app-key`)
  - [x] `POST /api/eventos/[id]/aprobar`
  - [x] `POST /api/eventos/[id]/descartar`
  - [x] `POST /api/chat` (RAG transversal con citas `[Materia - Fecha - MM:SS]`)
  - [x] `GET /api/materias`, `PATCH /api/materias/[id]`
  - [x] `POST /api/tareas`, `PATCH /api/tareas/[id]`
- [x] Verificar `npm run build` y hacer commit de Fase 2

## Fase 3: Panel Web Productivo (Next.js + Tailwind CSS v4 + Lucide Icons)
- [x] Sistema de diseño en modo oscuro (Linear / Granola) y `AppShell` responsive (sidebar escritorio + barra inferior móvil)
- [x] Vista `/` (**Inicio / Hoy**): bandeja de aprobación de eventos pendientes, checklist maestro de tareas filtrable, últimas clases y simulador de ingesta móvil
- [x] Vista `/materias/[id]`: lista cronológica de clases, tareas de la materia y editor de `plantilla_prompt` y `horario_json`
- [x] Vista `/clases/[id]`: vista híbrida tipo Granola (resumen estructurado + anclas en vivo + Drive `.wav` vs transcripción `[MM:SS]` buscable y clicable con soporte `?t=MM:SS`)
- [x] Vista `/buscar`: chat/buscador transversal sobre todas las clases con citas clicables
- [x] Verificar `npm run build`, ejecutar smoke tests de API/UI y hacer commit de Fase 3

## Fase 4: App Android (`/android-app`) y Documentación Final
- [x] Estructura completa Kotlin + Jetpack Compose optimizada para Xiaomi Redmi Note 12 (8 GB / 256 GB)
- [x] `MainActivity.kt` con selector de 6 materias (preselección automática por horario), botón grande Iniciar/Detener, marcas rápidas `¡Importante!` / `Duda`, notas ancla `[MM:SS]`, estado y configuración
- [x] `RecordingTranscriptionService.kt` Foreground Service (PCM 16 kHz mono `.wav` en `Documentos/Clases/[Materia]/YYYY-MM-DD.wav`), `SileroVadChunker.kt` y `WhisperCppBridge.kt` (`ggml-base-q5_1.bin`, `language="es"`, `n_threads=4`)
- [x] `ApiSyncClient.kt` (OkHttp `POST /api/clases/ingest` con respaldo offline local)
- [x] Stub JNI/CMake (`whisper_jni_stub.cpp`, `CMakeLists.txt`)
- [x] Documentación `/android-app/SETUP_ANDROID.md` (modelos, NDK, Autosync Drive, batería MIUI/HyperOS)
- [x] Documentación `/README.md` (arquitectura, setup local, Supabase, Gemini, Google OAuth2 y Vercel)
- [x] Verificación final (`npm run build`), reset de estado temporal, commit final y preview local en `http://localhost:3000`

## Fase 5: Endurecimiento Vercel/Supabase + APK Real Redmi Note 14
- [x] `.vercelignore`, `maxDuration = 60` en `/api/clases/ingest` y `/api/chat`, fallback `materia_codigo`, y `GET /api/health`
- [x] Página **`/celular`** con estado en vivo (Supabase/Gemini/Calendar), generador JSON de emparejamiento en 1 clic, test `/api/health`, tarjeta de descarga de APK y checklist HyperOS
- [x] Integración nativa real en `/android-app`: `whisper.cpp` (NDK 27.2 + CMake 3.22.1, AGP 8.5.2 / Gradle 8.8, ARMv8.2-A FP16+DotProd para Redmi Note 14), `OnnxSileroVad.kt` (`silero_vad.onnx` v4/v5), `ModelDownloadManager.kt` (descarga Wi-Fi de `ggml-base-q5_1.bin` en la app), `FOREGROUND_SERVICE_TYPE_MICROPHONE`, sincronización `/api/materias` y cola offline de reintentos
- [x] Verificar compilación real del APK (`Softfonix-RedmiNote14-arm64.apk`), `npm run build` / `lint`, commit y preview final

## Fase 6: Rebrand a Softfonix + Scripts de Instalación USB (ADB)
- [x] Rebrand completo web, API, Supabase seed/migración, docs y Android (`com.softfonix.recorder`, etiqueta `Softfonix`, `softfonix-uni-dev-key-2026`)
- [x] Scripts de instalación por cable USB (`scripts/install-usb-windows.ps1` y `scripts/install-usb-unix.sh`) y tarjeta ADB en `/celular`
- [x] Corrección de advertencia `Icons.AutoMirrored.Rounded.HelpOutline` en `MainActivity.kt`
- [x] Verificar rebuild `Softfonix-RedmiNote14-arm64.apk`, `npm run build` / `lint`, commit y smoke tests finales
- [x] Auto-emparejamiento USB Zero-Touch (`pair_url`/`pair_key`/`pair_drive` Intent + `adb push` de `ggml-base-q5_1.bin` a `externalFilesDir/models`), botón GitHub Release en `/celular` y workflow CI `.github/workflows/build-android-apk.yml`

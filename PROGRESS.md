# AulaGranola — Progress Checklist

Sistema personal de grabación local (`whisper.cpp` + Silero VAD en Xiaomi Redmi Note 12), transcripción híbrida y resumen inteligente de clases universitarias (inspirado en Granola AI).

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
- [ ] Definir tipos de dominio (`/src/types/domain.ts`) y espejo de seed local (`/src/lib/db/mock-seed.ts`)
- [ ] Implementar cliente Supabase y repositorio dual con persistencia JSON local en `/tmp/aula-granola-state.json` cuando no hay credenciales
- [ ] Implementar adaptador Gemini API (`/src/lib/ai/gemini-adapter.ts`) con Structured Outputs JSON estricto, fallback configurable (`GEMINI_MODEL_PRIMARY` / `GEMINI_MODEL_FALLBACK`) y embeddings 768-dim
- [ ] Implementar chunker de transcripción y `summarizer.ts` con extractor determinista offline de respaldo
- [ ] Implementar servicio Google Calendar OAuth2 (`/src/lib/google/calendar.ts`) con modo simulación automático
- [ ] Crear endpoints:
  - [ ] `POST /api/clases/ingest` (protegido por `x-app-key`)
  - [ ] `POST /api/eventos/[id]/aprobar`
  - [ ] `POST /api/eventos/[id]/descartar`
  - [ ] `POST /api/chat` (RAG transversal con citas `[Materia - Fecha - MM:SS]`)
  - [ ] `GET /api/materias`, `PATCH /api/materias/[id]`
  - [ ] `POST /api/tareas`, `PATCH /api/tareas/[id]`
- [ ] Verificar `npm run build` y hacer commit de Fase 2

## Fase 3: Panel Web Productivo (Next.js + Tailwind CSS v4 + Lucide Icons)
- [ ] Sistema de diseño en modo oscuro (Linear / Granola) y `AppShell` responsive (sidebar escritorio + barra inferior móvil)
- [ ] Vista `/` (**Inicio / Hoy**): bandeja de aprobación de eventos pendientes, checklist maestro de tareas filtrable, últimas clases y simulador de ingesta móvil
- [ ] Vista `/materias/[id]`: lista cronológica de clases, tareas de la materia y editor de `plantilla_prompt` y `horario_json`
- [ ] Vista `/clases/[id]`: vista híbrida tipo Granola (resumen estructurado + anclas en vivo + Drive `.wav` vs transcripción `[MM:SS]` buscable y clicable con soporte `?t=MM:SS`)
- [ ] Vista `/buscar`: chat/buscador transversal sobre todas las clases con citas clicables
- [ ] Verificar `npm run build`, ejecutar smoke tests de API/UI y hacer commit de Fase 3

## Fase 4: App Android (`/android-app`) y Documentación Final
- [ ] Estructura completa Kotlin + Jetpack Compose optimizada para Xiaomi Redmi Note 12 (8 GB / 256 GB)
- [ ] `MainActivity.kt` con selector de 6 materias (preselección automática por horario), botón grande Iniciar/Detener, marcas rápidas `¡Importante!` / `Duda`, notas ancla `[MM:SS]`, estado y configuración
- [ ] `RecordingTranscriptionService.kt` Foreground Service (PCM 16 kHz mono `.wav` en `Documentos/Clases/[Materia]/YYYY-MM-DD.wav`), `SileroVadChunker.kt` y `WhisperCppBridge.kt` (`ggml-base-q5_1.bin`, `language="es"`, `n_threads=4`)
- [ ] `ApiSyncClient.kt` (OkHttp `POST /api/clases/ingest` con respaldo offline local)
- [ ] Stub JNI/CMake (`whisper_jni_stub.cpp`, `CMakeLists.txt`)
- [ ] Documentación `/android-app/SETUP_ANDROID.md` (modelos, NDK, Autosync Drive, batería MIUI/HyperOS)
- [ ] Documentación `/README.md` (arquitectura, setup local, Supabase, Gemini, Google OAuth2 y Vercel)
- [ ] Verificación final (`npm run build`), reset de estado temporal, commit final y preview local en `http://localhost:3000`

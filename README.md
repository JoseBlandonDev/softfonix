# Softfonix — Notas Híbridas, Transcripción Local y Resumen IA para Clases Universitarias

MVP full-stack inspirado en **Granola AI**, diseñado para un estudiante de Ingeniería de Sistemas (6 materias, 3 clases/día de martes a viernes, ~1:30–1:40 h por sesión) con arquitectura **$0/mes** en la nube y transcripción **100% local** en un **Xiaomi Redmi Note 14** (Helio G99-Ultra / Dimensity 7025-Ultra, ARMv8.2-A FP16+DotProd, 8 GB / 256 GB).

---

## Arquitectura del Monorepo

```text
Redmi Note 14 (Android · Kotlin + Compose)
  ├── AudioRecord PCM 16 kHz mono ──► Documentos/Clases/[Materia]/YYYY-MM-DD.wav ──► Autosync ──► Google Drive (>4 TB)
  ├── Silero VAD (10–15 s) ──► whisper.cpp (ggml-base-q5_1.bin, es, 4 hilos)
  └── Notas ancla en vivo [MM:SS] + .txt ──► POST /api/clases/ingest (header x-app-key)
                                                      │
                                                      ▼
Next.js 16 App Router (Vercel · $0/mes)
  ├── /src/lib/ai/gemini-adapter.ts  (Gemini 3.1 Flash-Lite → fallback 3.5 / 2.5 Flash-Lite, JSON estricto)
  ├── /src/lib/ai/summarizer.ts      (Fusiona plantilla_prompt + notas_ancla_usuario + transcripción)
  ├── /src/lib/google/calendar.ts    (OAuth2 Calendar v3 · America/Bogota · modo simulación automático)
  ├── /src/lib/db/repository.ts      (Supabase PostgreSQL + pgvector | fallback local en /tmp)
  └── Panel Web Oscuro (Linear/Granola):
        ├── /               Inicio / Hoy (bandeja de aprobación Calendar + checklist + clases + simulador móvil)
        ├── /materias/[id]  Historial, tareas y editor de plantilla_prompt / horario_json
        ├── /clases/[id]    Vista híbrida Granola (resumen + anclas + Drive + transcripción buscable)
        ├── /buscar         Chat RAG transversal con citas clicables [Materia - Fecha - MM:SS]
        └── /celular        Descarga del APK real arm64-v8a, estado Supabase/Gemini y emparejamiento JSON en 1 clic
```

### Estructura de carpetas
- `/` — Aplicación web Next.js 16 (App Router, TypeScript, Tailwind CSS v4, Lucide Icons, Zod)
- `/supabase/` — Migración SQL `001_initial_schema.sql` (`pgvector`, HNSW, GIN FTS español, RPC `match_clase_chunks`, RLS) y `seed.sql` (6 materias + 2 clases completas)
- `/android-app/` — Proyecto Android Studio en Kotlin + Jetpack Compose + Foreground Service + CMake/JNI stub para `whisper.cpp` + guía [`SETUP_ANDROID.md`](android-app/SETUP_ANDROID.md)
- [`PROGRESS.md`](PROGRESS.md) — Checklist de avance por fases

---

## Arranque Rápido Local (sin credenciales externas)

El MVP funciona **de inmediato** con datos de prueba realistas y persistencia local en `/tmp/softfonix-state.json` cuando Supabase, Gemini o Google OAuth2 aún no están configurados:

```bash
npm install
cp .env.example .env.local
npm run dev
```

Abre `http://localhost:3000`:
1. Verás las **6 materias**, **4 eventos pendientes** en la bandeja superior, el **checklist maestro** y **2 clases completas** de Álgebra Lineal y POO.
2. Pulsa **"Simular Ingesta Móvil"** en la barra lateral para enviar un `POST` real a `/api/clases/ingest` usando `x-app-key: softfonix-uni-dev-key-2026`.
3. Pulsa **"Aprobar (añadir a Calendar)"** en cualquier evento (funciona en modo simulación hasta agregar tus credenciales OAuth2).
4. Ve a **`/buscar`** y haz una pregunta; haz clic en cualquier cita `[Materia - Fecha - MM:SS]` para saltar directo al minuto en `/clases/[id]?t=MM:SS`.

---

## Decisiones Técnicas Clave
- **Adaptador Gemini REST sin SDK pesado**: Usa `fetch` directo con `responseMimeType: "application/json"` y `responseSchema`, iterando automáticamente entre `GEMINI_MODEL_PRIMARY` (`gemini-3.1-flash-lite`) y `GEMINI_MODEL_FALLBACK` (`gemini-3.5-flash-lite,gemini-2.5-flash-lite`). Si no hay `GEMINI_API_KEY`, activa un extractor determinista local para probar el pipeline completo offline.
- **Repositorio dual (`Supabase` / `Local JSON`)**: Detecta automáticamente si `NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` tienen valores reales; de lo contrario, persiste en `/tmp/softfonix-state.json`.
- **Seguridad pragmática para uso personal**: `/api/clases/ingest` está protegido por el header `x-app-key` (`INGEST_API_KEY`) para que el Redmi Note 14 sincronice sin flujos OAuth complejos en el teléfono.
- **Tailwind CSS v4 + Next.js 16 Turbopack**: Configuración limpia en modo oscuro (obsidiana/grafito con acentos esmeralda y ámbar, responsive escritorio + iPhone).

---

## Configuración de Producción ($0/mes)

### 1. Supabase (PostgreSQL + `pgvector`)
1. Crea un proyecto gratuito en [supabase.com](https://supabase.com).
2. Ve a **SQL Editor → New Query** y ejecuta en orden:
   1. [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql)
   2. [`supabase/seed.sql`](supabase/seed.sql)
3. Copia tus credenciales desde **Project Settings → API**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`

### 2. Gemini API (Solo texto + embeddings 768-dim)
1. Crea tu clave en Google AI Studio y configúrala en `GEMINI_API_KEY`.
2. Ajusta opcionalmente:
   - `GEMINI_MODEL_PRIMARY=gemini-3.1-flash-lite`
   - `GEMINI_MODEL_FALLBACK=gemini-3.5-flash-lite,gemini-2.5-flash-lite`
   - `GEMINI_EMBEDDING_MODEL=text-embedding-004`

### 3. Google Calendar API (OAuth2)
1. En Google Cloud Console habilita **Google Calendar API**.
2. Crea credenciales **OAuth 2.0 Client ID (Web application)** con redirect URI `http://localhost:3000/api/google/callback` (o tu dominio Vercel).
3. Obtén un `refresh_token` con el scope `https://www.googleapis.com/auth/calendar.events` (puedes usar `getGoogleOAuthConsentUrl()` en `src/lib/google/calendar.ts` o Google OAuth Playground).
4. Configura `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_REFRESH_TOKEN` y `GOOGLE_CALENDAR_ID=primary`.

### 4. Despliegue en Vercel
1. Sube este repositorio a GitHub.
2. En [vercel.com](https://vercel.com), importa el repositorio (root directory `/`).
3. Añade las variables de entorno listadas en `.env.example` (incluyendo un `INGEST_API_KEY` seguro).
4. Despliega (`npm run build`). Luego pega tu URL `https://tu-app.vercel.app` y tu `INGEST_API_KEY` en los ajustes de la app Android.

---

## Pruebas rápidas con `curl`

### Ingesta desde el Redmi Note 14 (`POST /api/clases/ingest`)
```bash
curl -X POST http://localhost:3000/api/clases/ingest \
  -H "Content-Type: application/json" \
  -H "x-app-key: softfonix-uni-dev-key-2026" \
  -d '{
    "materia_id": "11111111-1111-4111-8111-111111111101",
    "fecha": "2026-12-29T12:00:00Z",
    "duracion_minutos": 95,
    "transcripcion_raw": "[02:10] Hoy veremos regla de L'\''Hopital para limites 0/0.\n[45:00] El martes 12 de enero a las 07:00 AM tendremos Quiz 2 de limites.\n[80:00] Resuelvan los ejercicios 1 al 10 de Stewart seccion 4.4.",
    "notas_ancla_usuario": [{"timestamp":"02:10","tipo":"importante","texto":"Verificar indeterminacion 0/0 antes de derivar"}],
    "drive_audio_url": "https://drive.google.com/file/d/DEMO/view"
  }'
```

### Aprobar evento hacia Google Calendar
```bash
curl -X POST http://localhost:3000/api/eventos/55555555-5555-4555-8555-555555555501/aprobar
```

### Chat RAG transversal con citas
```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"query":"Que dijo el profesor sobre Rango-Nulidad?"}'
```

---

## App Android (Redmi Note 14)
- **Descarga directa (GitHub Release)**: `https://github.com/JoseBlandonDev/softfonix/releases/latest/download/Softfonix-RedmiNote14-arm64.apk` (`com.softfonix.recorder`, `arm64-v8a`, `whisper.cpp` ARMv8.2-A FP16+DotProd + `silero_vad.onnx`).
- **Instalación y auto-emparejamiento Zero-Touch por USB**:
  - Windows PowerShell: `.\scripts\install-usb-windows.ps1 -ServerUrl "https://tu-app.vercel.app" -ApiKey "TU_INGEST_API_KEY"`
  - macOS / Linux: `./scripts/install-usb-unix.sh --server-url "https://tu-app.vercel.app" --api-key "TU_INGEST_API_KEY"`
  *(Descarga el APK si falta, empuja `ggml-base-q5_1.bin` por USB directo a `Android/data/com.softfonix.recorder/files/models/`, concede permisos, quita Doze y auto-empareja la app vía Intent.)*
- Consulta [`android-app/SETUP_ANDROID.md`](android-app/SETUP_ANDROID.md) para compilar desde fuente, configurar Autosync con Google Drive y activar las excepciones de batería en Xiaomi HyperOS.

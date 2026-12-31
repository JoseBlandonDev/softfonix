# Softfonix v0.4.0 — Transcripción Local en Tiempo Real y Notas Híbridas

Sistema **100% local-first** para grabar clases en **Xiaomi Redmi Note 14** (`arm64-v8a`, ARMv8.2-A FP16+DotProd), transcribir **en tiempo real en español** sin pagar APIs de audio y guardar cada frase al instante en disco. Inicia **completamente limpio (sin materias ni datos falsos)**: tú creas y organizas tus propias materias, horarios y grabaciones. La conexión al panel web/API (Next.js + Supabase + Gemini) es **totalmente opcional** y viene desactivada por defecto.

---

## Qué cambió en v0.4.0
- **Motor Whisper mucho más rápido y preciso en español**:
  - `CMakeLists.txt` fuerza `-O3 -DNDEBUG -march=armv8.2-a+fp16+dotprod` en compilaciones Debug y Release.
  - `whisper_jni_stub.cpp` preserva el contexto completo (`audio_ctx = 0`, 1500 frames), usa `n_threads = 4`, desactiva re-decodificaciones lentas (`temperature_inc = 0.0f`), activa `suppress_blank`/`suppress_nst`/`no_timestamps`, filtra segmentos con `no_speech_prob > 0.72f` y elimina cualquier `initial_prompt` falso.
  - Modelos en la app: **`ggml-base-q8_0.bin` (78 MB · Equilibrado Tiempo Real)** por defecto y **`ggml-small-q5_1.bin` (181 MB · Alta Precisión)** opcional. Elimina automáticamente el antiguo `ggml-tiny-q5_1.bin` de v0.3.5.
- **VAD real en tiempo real + DSP de voz**:
  - Corregido el bug `|| rmsPass` en `OnnxSileroVad.kt` (ahora exige probabilidad Silero real `>= 0.45f` y energía mínima).
  - `SileroVadChunker.kt` usa **pre-roll de 320 ms**, pausas naturales (~1.8 s + 416 ms silencio) y bloques máximos de **5.6 s** con solapamiento de 160 ms para subtítulos en vivo continuos.
  - `AudioPreProcessor.kt` aplica filtro paso-alto 80 Hz, normalización de pico acotada (hasta 8x) y padding 150/200 ms + filtro de alucinaciones de silencio.
- **Transcripción en vivo en pantalla y guardado seguro**:
  - La pestaña **Grabar** muestra la transcripción en vivo con auto-scroll, barra de micrófono y estado VAD (`Voz detectada` / `Transcribiendo...`).
  - Cada bloque `[MM:SS] texto` se agrega al instante al archivo `.txt` con `flush()` + `fd.sync()`, y la cabecera del `.wav` se actualiza cada 5 s para sobrevivir apagones.
  - Nueva pestaña **Grabaciones** (buscar, copiar, compartir, eliminar o enviar opcionalmente a tu API) y pestaña **Materias** (crea/edita/elimina tus materias reales y horarios).
- **Cero datos falsos**:
  - Eliminadas todas las materias, clases, tareas, eventos y escenarios de demostración en Android, Web y Supabase (`supabase/seed.sql` limpio + migración `supabase/migrations/002_remove_demo_seed_data.sql`).

---

## Instalación en Xiaomi Redmi Note 14 (sin necesitar la nube)

### Opción A: Por Cable USB (Windows PowerShell)
```powershell
.\scripts\install-usb-windows.ps1
```
*(Opcional: agrega `-Model small-q5` para empujar el modelo de alta precisión de 181 MB).*

### Opción B: Por Cable USB (macOS / Linux)
```bash
./scripts/install-usb-unix.sh
```
*(Opcional: agrega `--model small-q5` para el modelo de 181 MB).*

### Opción C: Directo en el celular
Descarga `Softfonix-RedmiNote14-arm64.apk` desde **GitHub Releases (`v0.4.0`)**, instálalo, abre la app y descarga el modelo **Base Q8 (78 MB)** o **Small Q5 (181 MB)** en Wi-Fi una sola vez.

### Ajustes recomendados en HyperOS
1. Info de la app → Ahorro de batería → **Sin restricciones**.
2. Info de la app → Activar **Inicio automático**.
3. Apps recientes → poner **candado** a Softfonix.

---

## Panel Web Opcional (Next.js + Supabase + Gemini)

La app Android funciona **100% standalone** sin configurar servidor. Cuando decidas conectar el panel web:
1. En el panel web (`/`), crea tus materias reales con **`+ Nueva materia`** o importa archivos `.txt` con **`Importar Transcripción`**.
2. Si ya habías ejecutado el antiguo `seed.sql` en Supabase, ejecuta [`supabase/migrations/002_remove_demo_seed_data.sql`](supabase/migrations/002_remove_demo_seed_data.sql) en SQL Editor para limpiar únicamente los registros de demostración antiguos.
3. En la app Android abre **Ajustes (engranaje)**, activa **"Sincronizar con API Web al detener"** y pega la URL de tu servidor y `x-app-key` (`INGEST_API_KEY`).

### Arranque local del panel web
```bash
npm install
cp .env.example .env.local
npm run dev
```

### Variables de entorno (`.env.example`)
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (opcionales; si faltan usa `/tmp/softfonix-state.json`)
- `INGEST_API_KEY` (protege `POST /api/clases/ingest` vía header `x-app-key`)
- `GEMINI_API_KEY`, `GEMINI_MODEL_PRIMARY`, `GEMINI_MODEL_FALLBACK` (opcionales; si faltan usa extractor local)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_CALENDAR_ID` (opcionales)

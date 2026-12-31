# Arquitectura

```
Micrófono ─► AudioRecord 16 kHz mono ─► WavFileWriter (.wav incremental)
                 │
                 ▼
          Silero VAD (ONNX) ─► SileroVadChunker (segmentos 0.7–5.6 s, pre-roll 320 ms)
                 │
                 ▼
          AudioPreProcessor (HPF 80 Hz, normalización) ─► whisper.cpp (JNI, es, beam 3, filtro solo-español)
                 │
                 ▼
          cleanWhisperHallucinations ─► LocalStudyRepository.appendTranscriptLine (fsync)
                 │                                   │
                 ▼                                   ▼
          UI en vivo (Compose)              Documents/Clases/<Materia>/*.txt|.wav|.anchors.json
                                                     │ (opcional, OFF por defecto)
                                                     ▼
                                    POST /api/clases/ingest  (x-app-key)
                                                     │
                                  Gemini (resumen JSON estricto) o extractor local
                                                     ▼
                           Supabase (o JSON local) ─► Panel Next.js / Chat con citas / Calendar
```

## Decisiones clave
- **Local-first**: la transcripción nunca depende de la red; el servidor es un complemento.
- **Segmentación por VAD** en lugar de ventanas fijas: menos alucinaciones y latencia baja.
- **Guardado incremental**: cada línea se escribe y sincroniza a disco; un cierre abrupto no pierde la clase.
- **Adaptador de IA** (`src/lib/ai/gemini-adapter.ts`): modelo primario + fallbacks por env; sin clave usa extractor determinista.
- **Repositorio dual** (`src/lib/db/repository.ts`): Supabase si hay credenciales; si no, JSON en `/tmp/softfonix-state.json`.
- El audio `.wav` vive en el teléfono/Drive; la web solo guarda el enlace.

## Módulos
Ver `docs/ANDROID.md` (cliente) y `docs/WEB_API.md` + `docs/DATABASE.md` (servidor).

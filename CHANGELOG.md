# Changelog

## 0.4.1
- Transcripción **solo español** reforzada: filtro de logits que bloquea palabras funcionales exclusivamente inglesas y alfabetos no latinos.
- Decodificación con **beam search (beam=3)** y prompt neutro en español (`carry_initial_prompt`) para menos errores de palabras.
- Documentación completa del repositorio (AGENTS.md, CONTRIBUTING.md, `docs/`).

## 0.4.0
- Eliminados todos los datos falsos; la app arranca vacía y el usuario crea sus materias.
- Transcripción en vivo guardada incrementalmente; biblioteca local; sync API opcional (OFF por defecto).
- Modelos `base-q8_0` y `small-q5_1`; whisper.cpp `-O3` ARMv8.2 FP16+DotProd; Silero VAD con pre-roll.
- Web: CRUD de materias/clases/tareas, importador `.txt`.

## 0.1–0.3
- MVP inicial: esquema Supabase, API de ingesta, panel Next.js, esqueleto Android, CI de APK. (v0.3.5 tenía modelo tiny y parámetros agresivos; corregido en 0.4.0.)

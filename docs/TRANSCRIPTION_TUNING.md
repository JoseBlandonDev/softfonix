# Ajuste de transcripción (whisper.cpp)

Archivo clave: `android-app/app/src/main/cpp/whisper_jni_stub.cpp` + `WhisperCppBridge.kt`.

## Parámetros vigentes (v0.4.1)
| Parámetro | Valor | Motivo |
|---|---|---|
| `language` / `detect_language` | `es` / `false` | Forzar español; sin detección |
| `translate` | `false` | Nunca traducir |
| Muestreo | **Beam search, beam=3** (`BEAM_SIZE=1` ⇒ greedy) | Menos palabras mal elegidas; algo más lento |
| `logits_filter_callback` | Filtro solo-español | Pone −∞ a palabras funcionales exclusivamente inglesas (the, and, you, thank…) y a tokens de escrituras no latinas |
| `initial_prompt` + `carry_initial_prompt` | Prompt neutro en español (`SPANISH_CLASS_PROMPT`) | Ancla idioma, tildes y puntuación. **No contiene datos falsos** |
| `n_threads` | 4 | Núcleos grandes del Snapdragon/Dimensity del equipo |
| `audio_ctx` | 0 | Contexto completo (truncar degradaba calidad) |
| `temperature` / `temperature_inc` | 0 / 0 | Sin re-decodificaciones lentas |
| `no_context`, `single_segment`, `no_timestamps` | true | Segmentos independientes por VAD |
| `no_speech_thold`, descarte | 0.6 / >0.72 | Ignora ruido |
| `suppress_blank`, `suppress_nst` | true | Menos tokens no verbales |

## Por qué aparecían palabras en inglés
Whisper es multilingüe. Forzar `language=es` fija el token de idioma, pero el decodificador aún puede emitir tokens ingleses si el audio es ambiguo (aula abierta, distancia). El filtro de logits lo impide a nivel de token. Limitación: solo cubre palabras funcionales en lista (`kEnglishOnlyWords`); extiéndela si ves otras. Términos técnicos (software, array…) **no** se bloquean a propósito.

## Modelos
| Modelo | Tamaño | Notas |
|---|---|---|
| `ggml-base-q8_0` | 78 MB | Rápido, menos preciso |
| `ggml-small-q5_1` | 181 MB | **Recomendado para español**; más lento |
Modelos mayores (medium/large-turbo, >500 MB) probablemente no den tiempo real en CPU; no evaluados en dispositivo.

## Cómo experimentar
1. Cambia el parámetro en el JNI o Kotlin; compila; instala por USB.
2. Graba la misma frase a 1–3 m y compara errores. Registra resultados en el PR.
3. Ideas pendientes: vocabulario por materia aportado por el usuario como prompt; `flash_attn`; pipeline VAD/whisper en paralelo; Settings para elegir greedy/beam.

# Problemas conocidos y hoja de ruta

## Conocidos
- Velocidad: `small-q5` con beam 3 no siempre alcanza tiempo real; la cola de segmentos se vacía al detener.
- Precisión a distancia/aula abierta limitada por el micrófono del teléfono.
- Filtro inglés basado en lista corta de palabras.
- Modo local web usa `/tmp` (volátil).
- APK con firma debug.

## Ideas (priorizadas)
1. Ajuste en la app: greedy vs beam; elegir modelo por sesión.
2. Vocabulario/prompt por materia aportado por el usuario (sin datos de ejemplo).
3. Pipeline paralelo VAD↔whisper; evaluar `flash_attn`.
4. Evaluar modelos más precisos cuantizados y medir tiempo real en Redmi Note 14.
5. Subida automática del WAV a Google Drive.
6. Autenticación real (Supabase Auth) en el panel web.
7. Tests automatizados (web) y banco de audios de prueba para WER.

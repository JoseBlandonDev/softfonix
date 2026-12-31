# Softfonix

Grabador y transcriptor **local-first** de clases universitarias. Un celular (Xiaomi Redmi Note 14) graba y transcribe **en español, en tiempo real y sin internet** con `whisper.cpp`; un panel web opcional (Next.js + Supabase + Gemini) organiza, resume y permite consultar las clases.

> Versión actual: **0.4.1** · Android `com.softfonix.recorder` · Web Next.js 16 · Licencia: pendiente de definir por el propietario.

## Qué hace

| Componente | Función | ¿Requiere internet? |
|---|---|---|
| `android-app/` | Graba audio 16 kHz mono → Silero VAD → whisper.cpp → transcripción en vivo guardada de forma incremental (`.txt`, `.wav`, `.anchors.json`) | **No** |
| `src/` (web) | Panel: materias, clases, resumen estructurado, tareas, eventos para Calendar, chat con citas | Opcional |
| `supabase/` | Esquema PostgreSQL + pgvector | Opcional |

Principios (no negociables): **(1)** Android funciona 100 % offline; la sincronización con la web está **apagada por defecto**. **(2)** **Cero datos falsos**: no hay materias, clases ni prompts de ejemplo; el usuario crea todo. **(3)** Solo español.

## Inicio rápido

### Instalar la app en el celular
- **Sin compilar**: descarga el APK de [Releases](https://github.com/JoseBlandonDev/softfonix/releases) e instálalo.
- **Por USB (PC con adb)**: `.\scripts\install-usb-windows.ps1 -Model small-q5` (Windows) o `./scripts/install-usb-unix.sh --model small-q5`. Modelos: `base-q8` (rápido) / `small-q5` (más preciso).
- Después: [`docs/ANDROID.md`](docs/ANDROID.md) y [`android-app/SETUP_ANDROID.md`](android-app/SETUP_ANDROID.md) (permisos de batería en HyperOS).

### Panel web
```bash
npm install
cp .env.example .env.local   # opcional: sin claves funciona con almacenamiento JSON local
npm run dev                  # http://localhost:3000
npm run lint && npm run build
```

## Documentación

| Documento | Contenido |
|---|---|
| [`AGENTS.md`](AGENTS.md) | **Empieza aquí si eres un agente de IA**: mapa, comandos, reglas, trampas |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Flujo de contribución humano |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Arquitectura y flujo de datos |
| [`docs/ANDROID.md`](docs/ANDROID.md) | App Android: pipeline, clases, almacenamiento |
| [`docs/TRANSCRIPTION_TUNING.md`](docs/TRANSCRIPTION_TUNING.md) | Parámetros de whisper, modelos, solo-español |
| [`docs/WEB_API.md`](docs/WEB_API.md) | Endpoints REST y payloads |
| [`docs/DATABASE.md`](docs/DATABASE.md) | Supabase, migraciones, modo local |
| [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) | Entorno, build, lint |
| [`docs/RELEASE.md`](docs/RELEASE.md) | Cómo publicar un APK |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Problemas conocidos y siguientes pasos |
| [`CHANGELOG.md`](CHANGELOG.md) | Historial de versiones |

## Despliegue web (Vercel + Supabase)
1. Crea proyecto Supabase y ejecuta `supabase/migrations/001_*.sql` y `002_*.sql` en el SQL editor.
2. En Vercel importa el repo y define las variables de `.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `INGEST_API_KEY`, y opcionalmente `GEMINI_API_KEY`, `GOOGLE_*`).
3. **Cambia `INGEST_API_KEY`**: el valor por defecto de desarrollo es público en este repo.
4. En la app Android: Ajustes → activar sincronización y poner URL + clave.

## Problemas frecuentes
- *Transcribe lento*: usa `base-q8`, mantén el celular cargando, desactiva ahorro de batería (ver `SETUP_ANDROID.md`).
- *Palabras mal transcritas*: usa `small-q5`, acerca el micrófono; ver [`docs/TRANSCRIPTION_TUNING.md`](docs/TRANSCRIPTION_TUNING.md).
- *Se corta al bloquear pantalla*: faltan exclusiones de batería/autoinicio en HyperOS.

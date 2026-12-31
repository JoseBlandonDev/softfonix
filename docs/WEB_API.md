# API Web

Base: `/api`. Escrituras desde el móvil usan header `x-app-key: <INGEST_API_KEY>`.

| Método y ruta | Descripción |
|---|---|
| `GET /health` | Estado: storage_mode, gemini/calendar configurados, materias_count (opcional `x-app-key` valida clave) |
| `GET/POST /materias` | Listar / crear materia |
| `GET/PATCH/DELETE /materias/[id]` | Leer / editar (nombre, código, color, `plantilla_prompt`, horario) / borrar |
| `POST /clases/ingest` | **Ingesta** desde móvil (abajo) |
| `DELETE /clases/[id]` | Borrar clase |
| `GET/POST /tareas`, `PATCH/DELETE /tareas/[id]` | Tareas |
| `POST /eventos/[id]/aprobar` | Aprueba evento y crea en Google Calendar (o simulación) |
| `POST /eventos/[id]/descartar` | Descarta evento |
| `POST /chat` | `{ query, materia_id?, history? }` → respuesta + citas `[Materia - Fecha - MM:SS]` |

## `POST /api/clases/ingest`
```json
{
  "materia_id": "string",
  "materia_nombre": "opcional (crea la materia si no existe)",
  "materia_codigo": "opcional",
  "materia_color_hex": "#RRGGBB",
  "fecha": "ISO opcional",
  "duracion_minutos": 95,
  "transcripcion_raw": "[00:05] texto… (mín. 20 caracteres)",
  "notas_ancla_usuario": [{"timestamp":"12:30","tipo":"importante|duda|nota","texto":"…"}],
  "drive_audio_url": "https://… opcional"
}
```
401 si falta/está mal `x-app-key`. Proceso: resumen (Gemini o local) → guarda clase, chunks, tareas, eventos pendientes.

Validación con Zod en cada ruta (`src/app/api/**/route.ts`).

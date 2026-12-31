# Base de datos

## Supabase (`supabase/migrations/`)
- `001_initial_schema.sql`: extensión `vector`; tablas `materias`, `clases`, `clase_chunks` (embedding `vector(768)`), `tareas`, `eventos_detectados`.
- `002_remove_demo_seed_data.sql`: elimina datos demo antiguos.
- `seed.sql`: **vacío a propósito** (política de cero datos falsos).
Ejecuta las migraciones en orden en el SQL editor de Supabase.

## Modo local
Sin variables de Supabase, `src/lib/db/repository.ts` persiste en `/tmp/softfonix-state.json` (se pierde al reiniciar la máquina; solo desarrollo). `getStorageMode()` indica el modo activo. El repositorio limpia datos demo heredados.

## Tipos
`src/types/domain.ts` define las entidades; mantén sincronizados SQL y tipos.

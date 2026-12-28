-- =============================================================================
-- AulaGranola — 001_initial_schema.sql
-- Esquema PostgreSQL + pgvector para Supabase ($0/mes Free Tier)
-- =============================================================================

-- 1. Extensiones necesarias
create extension if not exists pgcrypto;
create extension if not exists vector;

-- 2. Tabla de materias (6 materias de Ingeniería de Sistemas con horario y prompt IA)
create table if not exists public.materias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  codigo text not null unique,
  color_hex text not null default '#10B981',
  plantilla_prompt text not null,
  -- Array JSON: [{ "dia": "Martes", "dia_semana": 2, "hora_inicio": "07:00", "hora_fin": "08:40", "aula": "B-204" }]
  horario_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 3. Tabla de clases grabadas y procesadas
create table if not exists public.clases (
  id uuid primary key default gen_random_uuid(),
  materia_id uuid not null references public.materias(id) on delete cascade,
  fecha timestamptz not null default now(),
  titulo_generado text not null,
  duracion_minutos integer not null default 100 check (duracion_minutos >= 0),
  -- Texto completo con marcas de tiempo tipo [MM:SS] generadas por whisper.cpp
  transcripcion_raw text not null,
  -- Array JSON: [{ "id": "...", "timestamp": "14:22", "tipo": "importante"|"duda"|"nota", "texto": "..." }]
  notas_ancla_usuario jsonb not null default '[]'::jsonb,
  -- Objeto JSON: { "resumen_ejecutivo": "...", "temas_vistos": [...], "tipos_ejercicios": [...], "aclaraciones": [...] }
  resumen_json jsonb not null default '{}'::jsonb,
  -- Enlace o ID de referencia del archivo .wav en Google Drive (>4 TB libres)
  drive_audio_url text,
  estado text not null default 'procesando' check (estado in ('procesando', 'completada', 'error')),
  created_at timestamptz not null default now()
);

create index if not exists idx_clases_materia_fecha on public.clases (materia_id, fecha desc);
create index if not exists idx_clases_estado on public.clases (estado);

-- 4. Fragmentos indexados de la transcripción para RAG con citas clicables [MM:SS]
create table if not exists public.clase_chunks (
  id uuid primary key default gen_random_uuid(),
  clase_id uuid not null references public.clases(id) on delete cascade,
  timestamp_inicio text not null,
  contenido text not null,
  embedding vector(768),
  created_at timestamptz not null default now()
);

create index if not exists idx_clase_chunks_clase_id on public.clase_chunks (clase_id);

-- Índice vectorial HNSW (coseno) para búsqueda semántica rápida en pgvector
create index if not exists idx_clase_chunks_embedding_hnsw
  on public.clase_chunks using hnsw (embedding vector_cosine_ops)
  with (m = 16, ef_construction = 64);

-- Índice de búsqueda de texto completo en español como respaldo híbrido
create index if not exists idx_clase_chunks_fts_es
  on public.clase_chunks using gin (to_tsvector('spanish', contenido));

-- 5. Tareas / entregables extraídos o creados manualmente
create table if not exists public.tareas (
  id uuid primary key default gen_random_uuid(),
  clase_id uuid references public.clases(id) on delete set null,
  materia_id uuid not null references public.materias(id) on delete cascade,
  descripcion text not null,
  fecha_limite timestamptz,
  completada boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_tareas_materia_completada on public.tareas (materia_id, completada);
create index if not exists idx_tareas_fecha_limite on public.tareas (fecha_limite asc nulls last);

-- 6. Bandeja de aprobación para Google Calendar (parciales, quizzes, entregas, recordatorios)
create table if not exists public.eventos_detectados (
  id uuid primary key default gen_random_uuid(),
  clase_id uuid references public.clases(id) on delete cascade,
  materia_id uuid not null references public.materias(id) on delete cascade,
  titulo text not null,
  descripcion text,
  fecha_hora_inicio timestamptz not null,
  tipo text not null check (tipo in ('parcial', 'quiz', 'entrega', 'recordatorio')),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobado', 'descartado')),
  google_calendar_event_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_eventos_estado_fecha on public.eventos_detectados (estado, fecha_hora_inicio asc);
create index if not exists idx_eventos_materia on public.eventos_detectados (materia_id);

-- 7. Función RPC para búsqueda semántica RAG desde Next.js (/api/chat)
create or replace function public.match_clase_chunks (
  query_embedding vector(768),
  match_threshold float default 0.45,
  match_count int default 6,
  filter_materia_id uuid default null
)
returns table (
  id uuid,
  clase_id uuid,
  timestamp_inicio text,
  contenido text,
  titulo_generado text,
  fecha timestamptz,
  materia_id uuid,
  materia_nombre text,
  materia_codigo text,
  materia_color text,
  similarity float
)
language sql stable
as $$
  select
    cc.id,
    cc.clase_id,
    cc.timestamp_inicio,
    cc.contenido,
    c.titulo_generado,
    c.fecha,
    m.id as materia_id,
    m.nombre as materia_nombre,
    m.codigo as materia_codigo,
    m.color_hex as materia_color,
    1 - (cc.embedding <=> query_embedding) as similarity
  from public.clase_chunks cc
  join public.clases c on c.id = cc.clase_id
  join public.materias m on m.id = c.materia_id
  where cc.embedding is not null
    and (filter_materia_id is null or m.id = filter_materia_id)
    and 1 - (cc.embedding <=> query_embedding) > match_threshold
  order by cc.embedding <=> query_embedding
  limit match_count;
$$;

-- 8. Row Level Security (RLS)
-- Diseñado para uso personal: el usuario autenticado (o el backend con service_role) tiene acceso completo.
alter table public.materias enable row level security;
alter table public.clases enable row level security;
alter table public.clase_chunks enable row level security;
alter table public.tareas enable row level security;
alter table public.eventos_detectados enable row level security;

create policy "Authenticated full access materias"
  on public.materias for all
  to authenticated
  using (true) with check (true);

create policy "Authenticated full access clases"
  on public.clases for all
  to authenticated
  using (true) with check (true);

create policy "Authenticated full access clase_chunks"
  on public.clase_chunks for all
  to authenticated
  using (true) with check (true);

create policy "Authenticated full access tareas"
  on public.tareas for all
  to authenticated
  using (true) with check (true);

create policy "Authenticated full access eventos_detectados"
  on public.eventos_detectados for all
  to authenticated
  using (true) with check (true);

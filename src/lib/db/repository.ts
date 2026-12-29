import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { buildInitialSeedState } from "@/lib/db/mock-seed";
import { getSupabaseServerClient, isSupabaseConfigured } from "@/lib/db/supabase";
import type {
  Clase,
  ClaseChunk,
  ClaseConMateria,
  DashboardSnapshot,
  EventoConContexto,
  EventoDetectado,
  EventoEstado,
  EventoTipo,
  HorarioSlot,
  LocalStoreState,
  Materia,
  NotaAncla,
  ResumenClase,
  Tarea,
  TareaConContexto,
} from "@/types/domain";

const LOCAL_STATE_PATH = path.join("/tmp", "aula-granola-state.json");

function readLocalState(): LocalStoreState {
  try {
    if (!fs.existsSync(LOCAL_STATE_PATH)) {
      const initial = buildInitialSeedState();
      fs.writeFileSync(LOCAL_STATE_PATH, JSON.stringify(initial, null, 2), "utf8");
      return initial;
    }
    const raw = fs.readFileSync(LOCAL_STATE_PATH, "utf8");
    return JSON.parse(raw) as LocalStoreState;
  } catch {
    const fallback = buildInitialSeedState();
    try {
      fs.writeFileSync(LOCAL_STATE_PATH, JSON.stringify(fallback, null, 2), "utf8");
    } catch {
      // ignore fs write error in read-only environment
    }
    return fallback;
  }
}

function writeLocalState(state: LocalStoreState): void {
  fs.writeFileSync(LOCAL_STATE_PATH, JSON.stringify(state, null, 2), "utf8");
}

function normalizeSpanish(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const STOPWORDS = new Set([
  "como",
  "cual",
  "cuales",
  "cuando",
  "donde",
  "entre",
  "sobre",
  "para",
  "pero",
  "esta",
  "este",
  "estos",
  "estas",
  "dijo",
  "profe",
  "profesor",
  "clase",
  "clases",
  "tema",
  "tiene",
  "hacer",
  "todo",
  "todos",
  "una",
  "uno",
  "unos",
  "unas",
  "que",
  "con",
  "del",
  "las",
  "los",
  "por",
  "sin",
  "fue",
  "son",
  "ser",
  "hay",
  "mas",
]);

function extractSearchTerms(query: string): string[] {
  return normalizeSpanish(query)
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}

export interface SearchChunkHit {
  id: string;
  clase_id: string;
  timestamp_inicio: string;
  contenido: string;
  titulo_generado: string;
  fecha: string;
  materia_id: string;
  materia_nombre: string;
  materia_codigo: string;
  materia_color: string;
  similarity: number;
  source: "chunk" | "ancla";
}

export function getStorageMode(): "supabase" | "local" {
  return isSupabaseConfigured() ? "supabase" : "local";
}

export async function listMaterias(): Promise<Materia[]> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("materias")
      .select("*")
      .order("codigo", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as Materia[];
  }
  return [...readLocalState().materias].sort((a, b) => a.codigo.localeCompare(b.codigo));
}

export async function getMateriaById(id: string): Promise<Materia | null> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("materias")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as Materia | null) ?? null;
  }
  return readLocalState().materias.find((m) => m.id === id) ?? null;
}

export async function getMateriaByCodigo(codigo: string): Promise<Materia | null> {
  const normalized = codigo.trim().toUpperCase();
  if (!normalized) return null;
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("materias")
      .select("*")
      .ilike("codigo", normalized)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as Materia | null) ?? null;
  }
  return (
    readLocalState().materias.find((m) => m.codigo.toUpperCase() === normalized) ?? null
  );
}

export async function updateMateria(
  id: string,
  updates: Partial<Pick<Materia, "plantilla_prompt" | "horario_json" | "nombre" | "color_hex">>
): Promise<Materia | null> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("materias")
      .update(updates)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as Materia | null) ?? null;
  }

  const state = readLocalState();
  const idx = state.materias.findIndex((m) => m.id === id);
  if (idx === -1) return null;

  state.materias[idx] = {
    ...state.materias[idx],
    ...(updates.plantilla_prompt !== undefined ? { plantilla_prompt: updates.plantilla_prompt } : {}),
    ...(updates.horario_json !== undefined
      ? { horario_json: updates.horario_json as HorarioSlot[] }
      : {}),
    ...(updates.nombre !== undefined ? { nombre: updates.nombre } : {}),
    ...(updates.color_hex !== undefined ? { color_hex: updates.color_hex } : {}),
  };
  writeLocalState(state);
  return state.materias[idx];
}

export async function listClases(materiaId?: string): Promise<ClaseConMateria[]> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    let query = supabase
      .from("clases")
      .select("*, materias(*)")
      .order("fecha", { ascending: false });
    if (materiaId) query = query.eq("materia_id", materiaId);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => {
      const { materias, ...rest } = row as Clase & { materias: Materia | null };
      return { ...rest, materia: materias ?? null };
    });
  }

  const state = readLocalState();
  const materiaMap = new Map(state.materias.map((m) => [m.id, m]));
  return state.clases
    .filter((c) => (!materiaId ? true : c.materia_id === materiaId))
    .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
    .map((c) => ({ ...c, materia: materiaMap.get(c.materia_id) ?? null }));
}

export interface ClaseDetailResult {
  clase: ClaseConMateria;
  tareas: Tarea[];
  eventos: EventoDetectado[];
}

export async function getClaseById(id: string): Promise<ClaseDetailResult | null> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data: claseRow, error: claseErr } = await supabase
      .from("clases")
      .select("*, materias(*)")
      .eq("id", id)
      .maybeSingle();
    if (claseErr) throw new Error(claseErr.message);
    if (!claseRow) return null;

    const { materias, ...rest } = claseRow as Clase & { materias: Materia | null };
    const [tareasRes, eventosRes] = await Promise.all([
      supabase
        .from("tareas")
        .select("*")
        .eq("clase_id", id)
        .order("fecha_limite", { ascending: true, nullsFirst: false }),
      supabase
        .from("eventos_detectados")
        .select("*")
        .eq("clase_id", id)
        .order("fecha_hora_inicio", { ascending: true }),
    ]);

    return {
      clase: { ...rest, materia: materias ?? null },
      tareas: (tareasRes.data ?? []) as Tarea[],
      eventos: (eventosRes.data ?? []) as EventoDetectado[],
    };
  }

  const state = readLocalState();
  const found = state.clases.find((c) => c.id === id);
  if (!found) return null;

  return {
    clase: {
      ...found,
      materia: state.materias.find((m) => m.id === found.materia_id) ?? null,
    },
    tareas: state.tareas.filter((t) => t.clase_id === id),
    eventos: state.eventos_detectados.filter((e) => e.clase_id === id),
  };
}

export interface CreateIngestedClassInput {
  materia_id: string;
  fecha: string;
  titulo_generado: string;
  duracion_minutos: number;
  transcripcion_raw: string;
  notas_ancla_usuario: NotaAncla[];
  resumen_json: ResumenClase;
  drive_audio_url: string | null;
  chunks: Array<{ timestamp_inicio: string; contenido: string; embedding?: number[] | null }>;
  tareas: Array<{ descripcion: string; fecha_limite: string | null }>;
  eventos: Array<{
    titulo: string;
    descripcion: string;
    fecha_hora_inicio: string;
    tipo: EventoTipo;
  }>;
}

export async function createIngestedClass(input: CreateIngestedClassInput): Promise<{
  clase: Clase;
  chunksCount: number;
  tareas: Tarea[];
  eventos: EventoDetectado[];
}> {
  const nowIso = new Date().toISOString();
  const supabase = getSupabaseServerClient();

  if (supabase) {
    const { data: claseData, error: claseErr } = await supabase
      .from("clases")
      .insert({
        materia_id: input.materia_id,
        fecha: input.fecha,
        titulo_generado: input.titulo_generado,
        duracion_minutos: input.duracion_minutos,
        transcripcion_raw: input.transcripcion_raw,
        notas_ancla_usuario: input.notas_ancla_usuario,
        resumen_json: input.resumen_json,
        drive_audio_url: input.drive_audio_url,
        estado: "completada",
      })
      .select("*")
      .single();

    if (claseErr || !claseData) {
      throw new Error(claseErr?.message || "No se pudo insertar la clase en Supabase.");
    }

    const clase = claseData as Clase;

    if (input.chunks.length > 0) {
      await supabase.from("clase_chunks").insert(
        input.chunks.map((ch) => ({
          clase_id: clase.id,
          timestamp_inicio: ch.timestamp_inicio,
          contenido: ch.contenido,
          ...(ch.embedding ? { embedding: ch.embedding } : {}),
        }))
      );
    }

    let insertedTareas: Tarea[] = [];
    if (input.tareas.length > 0) {
      const { data } = await supabase
        .from("tareas")
        .insert(
          input.tareas.map((t) => ({
            clase_id: clase.id,
            materia_id: input.materia_id,
            descripcion: t.descripcion,
            fecha_limite: t.fecha_limite,
            completada: false,
          }))
        )
        .select("*");
      insertedTareas = (data ?? []) as Tarea[];
    }

    let insertedEventos: EventoDetectado[] = [];
    if (input.eventos.length > 0) {
      const { data } = await supabase
        .from("eventos_detectados")
        .insert(
          input.eventos.map((e) => ({
            clase_id: clase.id,
            materia_id: input.materia_id,
            titulo: e.titulo,
            descripcion: e.descripcion,
            fecha_hora_inicio: e.fecha_hora_inicio,
            tipo: e.tipo,
            estado: "pendiente",
          }))
        )
        .select("*");
      insertedEventos = (data ?? []) as EventoDetectado[];
    }

    return {
      clase,
      chunksCount: input.chunks.length,
      tareas: insertedTareas,
      eventos: insertedEventos,
    };
  }

  const state = readLocalState();
  const claseId = randomUUID();
  const newClase: Clase = {
    id: claseId,
    materia_id: input.materia_id,
    fecha: input.fecha,
    titulo_generado: input.titulo_generado,
    duracion_minutos: input.duracion_minutos,
    transcripcion_raw: input.transcripcion_raw,
    notas_ancla_usuario: input.notas_ancla_usuario,
    resumen_json: input.resumen_json,
    drive_audio_url: input.drive_audio_url,
    estado: "completada",
    created_at: nowIso,
  };

  const newChunks: ClaseChunk[] = input.chunks.map((ch) => ({
    id: randomUUID(),
    clase_id: claseId,
    timestamp_inicio: ch.timestamp_inicio,
    contenido: ch.contenido,
    embedding: ch.embedding ?? null,
    created_at: nowIso,
  }));

  const newTareas: Tarea[] = input.tareas.map((t) => ({
    id: randomUUID(),
    clase_id: claseId,
    materia_id: input.materia_id,
    descripcion: t.descripcion,
    fecha_limite: t.fecha_limite,
    completada: false,
    created_at: nowIso,
  }));

  const newEventos: EventoDetectado[] = input.eventos.map((e) => ({
    id: randomUUID(),
    clase_id: claseId,
    materia_id: input.materia_id,
    titulo: e.titulo,
    descripcion: e.descripcion,
    fecha_hora_inicio: e.fecha_hora_inicio,
    tipo: e.tipo,
    estado: "pendiente",
    google_calendar_event_id: null,
    created_at: nowIso,
  }));

  state.clases.unshift(newClase);
  state.clase_chunks.push(...newChunks);
  state.tareas.unshift(...newTareas);
  state.eventos_detectados.unshift(...newEventos);
  writeLocalState(state);

  return {
    clase: newClase,
    chunksCount: newChunks.length,
    tareas: newTareas,
    eventos: newEventos,
  };
}

export async function listEventos(estado?: EventoEstado): Promise<EventoConContexto[]> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    let query = supabase
      .from("eventos_detectados")
      .select("*, materias(id, nombre, codigo, color_hex), clases(titulo_generado)")
      .order("fecha_hora_inicio", { ascending: true });
    if (estado) query = query.eq("estado", estado);

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    return (data ?? []).map((row) => {
      const r = row as EventoDetectado & {
        materias: Pick<Materia, "id" | "nombre" | "codigo" | "color_hex"> | null;
        clases: { titulo_generado: string } | null;
      };
      return {
        ...r,
        materia: r.materias ?? null,
        clase_titulo: r.clases?.titulo_generado ?? null,
      };
    });
  }

  const state = readLocalState();
  const materiaMap = new Map(state.materias.map((m) => [m.id, m]));
  const claseMap = new Map(state.clases.map((c) => [c.id, c]));

  return state.eventos_detectados
    .filter((e) => (!estado ? true : e.estado === estado))
    .sort((a, b) => new Date(a.fecha_hora_inicio).getTime() - new Date(b.fecha_hora_inicio).getTime())
    .map((e) => {
      const mat = materiaMap.get(e.materia_id);
      return {
        ...e,
        materia: mat
          ? { id: mat.id, nombre: mat.nombre, codigo: mat.codigo, color_hex: mat.color_hex }
          : null,
        clase_titulo: e.clase_id ? (claseMap.get(e.clase_id)?.titulo_generado ?? null) : null,
      };
    });
}

export async function getEventoById(id: string): Promise<EventoConContexto | null> {
  const all = await listEventos();
  return all.find((e) => e.id === id) ?? null;
}

export async function updateEventoEstado(
  id: string,
  estado: EventoEstado,
  googleCalendarEventId?: string | null
): Promise<EventoDetectado | null> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const patch: Record<string, unknown> = { estado };
    if (googleCalendarEventId !== undefined) {
      patch.google_calendar_event_id = googleCalendarEventId;
    }
    const { data, error } = await supabase
      .from("eventos_detectados")
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as EventoDetectado | null) ?? null;
  }

  const state = readLocalState();
  const idx = state.eventos_detectados.findIndex((e) => e.id === id);
  if (idx === -1) return null;

  state.eventos_detectados[idx] = {
    ...state.eventos_detectados[idx],
    estado,
    ...(googleCalendarEventId !== undefined
      ? { google_calendar_event_id: googleCalendarEventId }
      : {}),
  };
  writeLocalState(state);
  return state.eventos_detectados[idx];
}

export async function listTareas(materiaId?: string): Promise<TareaConContexto[]> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    let query = supabase
      .from("tareas")
      .select("*, materias(id, nombre, codigo, color_hex), clases(titulo_generado)")
      .order("completada", { ascending: true })
      .order("fecha_limite", { ascending: true, nullsFirst: false });
    if (materiaId) query = query.eq("materia_id", materiaId);

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    return (data ?? []).map((row) => {
      const r = row as Tarea & {
        materias: Pick<Materia, "id" | "nombre" | "codigo" | "color_hex"> | null;
        clases: { titulo_generado: string } | null;
      };
      return {
        ...r,
        materia: r.materias ?? null,
        clase_titulo: r.clases?.titulo_generado ?? null,
      };
    });
  }

  const state = readLocalState();
  const materiaMap = new Map(state.materias.map((m) => [m.id, m]));
  const claseMap = new Map(state.clases.map((c) => [c.id, c]));

  return state.tareas
    .filter((t) => (!materiaId ? true : t.materia_id === materiaId))
    .sort((a, b) => {
      if (a.completada !== b.completada) return a.completada ? 1 : -1;
      const ta = a.fecha_limite ? new Date(a.fecha_limite).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.fecha_limite ? new Date(b.fecha_limite).getTime() : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    })
    .map((t) => {
      const mat = materiaMap.get(t.materia_id);
      return {
        ...t,
        materia: mat
          ? { id: mat.id, nombre: mat.nombre, codigo: mat.codigo, color_hex: mat.color_hex }
          : null,
        clase_titulo: t.clase_id ? (claseMap.get(t.clase_id)?.titulo_generado ?? null) : null,
      };
    });
}

export async function createTarea(input: {
  materia_id: string;
  descripcion: string;
  fecha_limite?: string | null;
  clase_id?: string | null;
}): Promise<Tarea> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("tareas")
      .insert({
        materia_id: input.materia_id,
        descripcion: input.descripcion,
        fecha_limite: input.fecha_limite ?? null,
        clase_id: input.clase_id ?? null,
        completada: false,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message || "No se pudo crear la tarea.");
    return data as Tarea;
  }

  const state = readLocalState();
  const tarea: Tarea = {
    id: randomUUID(),
    materia_id: input.materia_id,
    clase_id: input.clase_id ?? null,
    descripcion: input.descripcion,
    fecha_limite: input.fecha_limite ?? null,
    completada: false,
    created_at: new Date().toISOString(),
  };
  state.tareas.unshift(tarea);
  writeLocalState(state);
  return tarea;
}

export async function updateTarea(
  id: string,
  patch: Partial<Pick<Tarea, "completada" | "descripcion" | "fecha_limite">>
): Promise<Tarea | null> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("tareas")
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as Tarea | null) ?? null;
  }

  const state = readLocalState();
  const idx = state.tareas.findIndex((t) => t.id === id);
  if (idx === -1) return null;

  state.tareas[idx] = {
    ...state.tareas[idx],
    ...(patch.completada !== undefined ? { completada: patch.completada } : {}),
    ...(patch.descripcion !== undefined ? { descripcion: patch.descripcion } : {}),
    ...(patch.fecha_limite !== undefined ? { fecha_limite: patch.fecha_limite } : {}),
  };
  writeLocalState(state);
  return state.tareas[idx];
}

export async function searchChunksHybrid(params: {
  query: string;
  queryEmbedding?: number[] | null;
  materiaId?: string;
  limit?: number;
}): Promise<SearchChunkHit[]> {
  const limit = params.limit ?? 6;
  const supabase = getSupabaseServerClient();

  if (supabase && params.queryEmbedding) {
    const { data, error } = await supabase.rpc("match_clase_chunks", {
      query_embedding: params.queryEmbedding,
      match_threshold: 0.35,
      match_count: limit,
      filter_materia_id: params.materiaId ?? null,
    });
    if (!error && Array.isArray(data) && data.length > 0) {
      return (data as Array<Omit<SearchChunkHit, "source">>).map((item) => ({
        ...item,
        source: "chunk" as const,
      }));
    }
  }

  // Fallback híbrido por términos + coincidencia de anclas (funciona en Supabase sin embeddings y en modo local)
  const terms = extractSearchTerms(params.query);
  const normalizedQuery = normalizeSpanish(params.query);

  let materias: Materia[];
  let clases: Clase[];
  let chunks: ClaseChunk[];

  if (supabase) {
    const [matRes, claRes, chkRes] = await Promise.all([
      supabase.from("materias").select("*"),
      supabase.from("clases").select("*"),
      supabase.from("clase_chunks").select("*"),
    ]);
    materias = (matRes.data ?? []) as Materia[];
    clases = (claRes.data ?? []) as Clase[];
    chunks = (chkRes.data ?? []) as ClaseChunk[];
  } else {
    const state = readLocalState();
    materias = state.materias;
    clases = state.clases;
    chunks = state.clase_chunks;
  }

  const materiaMap = new Map(materias.map((m) => [m.id, m]));
  const claseMap = new Map(clases.map((c) => [c.id, c]));

  const scored: SearchChunkHit[] = [];

  for (const ch of chunks) {
    const clase = claseMap.get(ch.clase_id);
    if (!clase) continue;
    if (params.materiaId && clase.materia_id !== params.materiaId) continue;
    const mat = materiaMap.get(clase.materia_id);
    if (!mat) continue;

    const haystack = normalizeSpanish(
      `${ch.contenido} ${clase.titulo_generado} ${mat.nombre} ${mat.codigo}`
    );

    let score = 0;
    if (normalizedQuery.length > 4 && haystack.includes(normalizedQuery)) {
      score += 5;
    }
    for (const term of terms) {
      if (haystack.includes(term)) {
        score += 1.5;
      } else if (term.length >= 5 && haystack.includes(term.slice(0, 5))) {
        score += 0.7;
      }
    }
    // Bonus si el chunk contiene fechas o términos de examen cuando preguntan por parcial/quiz/entrega
    if (/parcial|quiz|examen|fecha|entrega|taller/.test(normalizedQuery)) {
      if (/parcial|quiz|entrega|taller|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre/.test(haystack)) {
        score += 1.2;
      }
    }

    if (score > 0 || terms.length === 0) {
      scored.push({
        id: ch.id,
        clase_id: ch.clase_id,
        timestamp_inicio: ch.timestamp_inicio,
        contenido: ch.contenido,
        titulo_generado: clase.titulo_generado,
        fecha: clase.fecha,
        materia_id: mat.id,
        materia_nombre: mat.nombre,
        materia_codigo: mat.codigo,
        materia_color: mat.color_hex,
        similarity: Math.min(0.99, Number((score / Math.max(terms.length * 1.5 + 1.5, 3)).toFixed(2))),
        source: "chunk",
      });
    }
  }

  // También puntuar notas ancla del estudiante
  for (const clase of clases) {
    if (params.materiaId && clase.materia_id !== params.materiaId) continue;
    const mat = materiaMap.get(clase.materia_id);
    if (!mat) continue;

    for (const ancla of clase.notas_ancla_usuario) {
      const hay = normalizeSpanish(`${ancla.texto} ${ancla.tipo} ${mat.nombre}`);
      let score = 0;
      for (const term of terms) {
        if (hay.includes(term)) score += 2.0;
      }
      if (score > 0) {
        scored.push({
          id: `ancla-${clase.id}-${ancla.id}`,
          clase_id: clase.id,
          timestamp_inicio: ancla.timestamp,
          contenido: `[Ancla ${ancla.tipo.toUpperCase()}] ${ancla.texto}`,
          titulo_generado: clase.titulo_generado,
          fecha: clase.fecha,
          materia_id: mat.id,
          materia_nombre: mat.nombre,
          materia_codigo: mat.codigo,
          materia_color: mat.color_hex,
          similarity: Math.min(0.99, Number((0.45 + score * 0.1).toFixed(2))),
          source: "ancla",
        });
      }
    }
  }

  // Deduplicar por clase + timestamp y priorizar mayor score
  const dedup = new Map<string, SearchChunkHit>();
  for (const hit of scored.sort((a, b) => b.similarity - a.similarity)) {
    const key = `${hit.clase_id}::${hit.timestamp_inicio}`;
    if (!dedup.has(key)) dedup.set(key, hit);
  }

  const finalHits = Array.from(dedup.values()).slice(0, limit);
  if (finalHits.length === 0 && chunks.length > 0) {
    // Devolver los chunks más recientes filtrados por materia si la consulta no tuvo términos coincidentes exactos
    return chunks
      .map((ch) => {
        const clase = claseMap.get(ch.clase_id);
        const mat = clase ? materiaMap.get(clase.materia_id) : null;
        if (!clase || !mat) return null;
        if (params.materiaId && clase.materia_id !== params.materiaId) return null;
        return {
          id: ch.id,
          clase_id: ch.clase_id,
          timestamp_inicio: ch.timestamp_inicio,
          contenido: ch.contenido,
          titulo_generado: clase.titulo_generado,
          fecha: clase.fecha,
          materia_id: mat.id,
          materia_nombre: mat.nombre,
          materia_codigo: mat.codigo,
          materia_color: mat.color_hex,
          similarity: 0.25,
          source: "chunk" as const,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .slice(0, Math.min(4, limit));
  }

  return finalHits;
}

export async function getDashboardSnapshot(): Promise<DashboardSnapshot> {
  const [materias, clases, tareas, eventos] = await Promise.all([
    listMaterias(),
    listClases(),
    listTareas(),
    listEventos(),
  ]);

  const anclasTotales = clases.reduce(
    (sum, c) => sum + (Array.isArray(c.notas_ancla_usuario) ? c.notas_ancla_usuario.length : 0),
    0
  );

  return {
    mode: getStorageMode(),
    materias,
    clases,
    tareas,
    eventos,
    stats: {
      totalClases: clases.length,
      eventosPendientes: eventos.filter((e) => e.estado === "pendiente").length,
      tareasPendientes: tareas.filter((t) => !t.completada).length,
      anclasTotales,
    },
  };
}

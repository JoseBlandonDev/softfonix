import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { chunkTranscript } from "@/lib/ai/chunker";
import { embedText768, isGeminiConfigured } from "@/lib/ai/gemini-adapter";
import { summarizeClass } from "@/lib/ai/summarizer";
import {
  createIngestedClass,
  createMateria,
  getMateriaByCodigo,
  getMateriaById,
  getStorageMode,
} from "@/lib/db/repository";

export const maxDuration = 60;

const NotaAnclaSchema = z.object({
  id: z.string().optional(),
  timestamp: z.string().min(1),
  tipo: z.enum(["importante", "duda", "nota"]).default("nota"),
  texto: z.string().min(1),
});

const IngestPayloadSchema = z.object({
  materia_id: z.string().min(1),
  materia_codigo: z.string().min(1).max(20).optional(),
  materia_nombre: z.string().min(1).max(120).optional(),
  materia_color_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  fecha: z.string().optional(),
  duracion_minutos: z.number().int().min(1).max(360).default(95),
  transcripcion_raw: z.string().min(20, "La transcripción debe contener al menos 20 caracteres."),
  notas_ancla_usuario: z.array(NotaAnclaSchema).default([]),
  drive_audio_url: z.string().url().optional().nullable().or(z.literal("")),
});

function getExpectedApiKey(): string {
  return process.env.INGEST_API_KEY?.trim() || "softfonix-uni-dev-key-2026";
}

export async function POST(req: NextRequest) {
  const incomingKey = req.headers.get("x-app-key")?.trim();
  const expectedKey = getExpectedApiKey();

  if (!incomingKey || incomingKey !== expectedKey) {
    return NextResponse.json(
      {
        error: "No autorizado. Envía un header 'x-app-key' válido (INGEST_API_KEY).",
      },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
  }

  const parsed = IngestPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos de entrada inválidos.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const payload = parsed.data;
  let materia = await getMateriaById(payload.materia_id);
  if (!materia && payload.materia_codigo) {
    materia = await getMateriaByCodigo(payload.materia_codigo);
  }
  if (!materia) {
    const autoCodigo = (payload.materia_codigo || "GEN").trim().toUpperCase().slice(0, 20);
    const autoNombre = (payload.materia_nombre || payload.materia_codigo || "General").trim();
    materia = await createMateria({
      nombre: autoNombre,
      codigo: autoCodigo,
      color_hex: payload.materia_color_hex || "#10B981",
    });
  }

  const fechaIso = payload.fecha ? new Date(payload.fecha).toISOString() : new Date().toISOString();
  const normalizedAnclas = payload.notas_ancla_usuario.map((a, idx) => ({
    id: a.id || `anc-${Date.now()}-${idx}`,
    timestamp: a.timestamp,
    tipo: a.tipo,
    texto: a.texto,
  }));

  try {
    // 1. Resumir usando plantilla de la materia + notas ancla prioritarias
    const summaryResult = await summarizeClass({
      materiaNombre: materia.nombre,
      materiaCodigo: materia.codigo,
      plantillaPrompt: materia.plantilla_prompt,
      fechaIso,
      duracionMinutos: payload.duracion_minutos,
      transcripcionRaw: payload.transcripcion_raw,
      notasAnclaUsuario: normalizedAnclas,
    });

    // 2. Fragmentar transcripción para citas clicables / RAG
    const rawChunks = chunkTranscript(payload.transcripcion_raw);
    const shouldEmbed = isGeminiConfigured() && rawChunks.length <= 25;

    const chunksWithEmbeddings = await Promise.all(
      rawChunks.map(async (chunk) => ({
        timestamp_inicio: chunk.timestamp_inicio,
        contenido: chunk.contenido,
        embedding: shouldEmbed ? await embedText768(chunk.contenido) : null,
      }))
    );

    // 3. Guardar clase, chunks, tareas y eventos detectados (estado 'pendiente')
    const created = await createIngestedClass({
      materia_id: materia.id,
      fecha: fechaIso,
      titulo_generado: summaryResult.titulo_generado,
      duracion_minutos: payload.duracion_minutos,
      transcripcion_raw: payload.transcripcion_raw,
      notas_ancla_usuario: normalizedAnclas,
      resumen_json: summaryResult.resumen_json,
      drive_audio_url: payload.drive_audio_url ? payload.drive_audio_url : null,
      chunks: chunksWithEmbeddings,
      tareas: summaryResult.tareas,
      eventos: summaryResult.eventos_detectados,
    });

    return NextResponse.json(
      {
        ok: true,
        storage_mode: getStorageMode(),
        ai_provider: summaryResult.provider,
        clase: created.clase,
        chunks_indexed: created.chunksCount,
        tareas_creadas: created.tareas.length,
        eventos_pendientes: created.eventos.length,
        tareas: created.tareas,
        eventos: created.eventos,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[api/clases/ingest] Error:", err);
    return NextResponse.json(
      {
        error: "Error al procesar la ingesta de la clase.",
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}

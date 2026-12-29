import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  embedText768,
  generateGeminiText,
  isGeminiConfigured,
} from "@/lib/ai/gemini-adapter";
import { listEventos, searchChunksHybrid, type SearchChunkHit } from "@/lib/db/repository";
import { formatCitationLabel, formatDateTimeBogota } from "@/lib/utils";
import type { Citation } from "@/types/domain";

export const maxDuration = 60;

const ChatRequestSchema = z.object({
  query: z.string().min(2, "Escribe una pregunta más detallada."),
  materia_id: z.string().optional().nullable(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .optional(),
});

function buildLocalGroundedAnswer(
  query: string,
  hits: SearchChunkHit[],
  pendingEventosSummary: string[]
): string {
  if (hits.length === 0) {
    return (
      `No encontré fragmentos directamente relacionados con "${query}" en tus clases grabadas todavía. ` +
      `Prueba filtrando por otra materia o usando el simulador de ingesta móvil para agregar una nueva clase.`
    );
  }

  const lines: string[] = [];
  lines.push(
    `Según tus clases registradas (${hits.length} fragmento${hits.length === 1 ? "" : "s"} relevantes encontrados), esto es lo más pertinente para "${query}":`
  );
  lines.push("");

  for (const hit of hits.slice(0, 4)) {
    const label = formatCitationLabel(hit.materia_nombre, hit.fecha, hit.timestamp_inicio);
    const snippet = hit.contenido.length > 260 ? `${hit.contenido.slice(0, 257)}...` : hit.contenido;
    lines.push(`• ${snippet} ${label}`);
  }

  if (/parcial|quiz|fecha|entrega|calendario|examen/i.test(query) && pendingEventosSummary.length > 0) {
    lines.push("");
    lines.push("Fechas detectadas en tu bandeja de aprobación:");
    for (const evLine of pendingEventosSummary.slice(0, 4)) {
      lines.push(`• ${evLine}`);
    }
  }

  return lines.join("\n");
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Consulta inválida.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { query, materia_id, history } = parsed.data;

  try {
    const queryEmbedding = isGeminiConfigured() ? await embedText768(query) : null;
    const hits = await searchChunksHybrid({
      query,
      queryEmbedding,
      materiaId: materia_id || undefined,
      limit: 6,
    });

    const citations: Citation[] = hits.map((hit) => ({
      id: hit.id,
      label: formatCitationLabel(hit.materia_nombre, hit.fecha, hit.timestamp_inicio),
      clase_id: hit.clase_id,
      clase_titulo: hit.titulo_generado,
      materia_id: hit.materia_id,
      materia_nombre: hit.materia_nombre,
      materia_codigo: hit.materia_codigo,
      materia_color: hit.materia_color,
      fecha: hit.fecha,
      timestamp: hit.timestamp_inicio,
      snippet: hit.contenido.length > 210 ? `${hit.contenido.slice(0, 207)}...` : hit.contenido,
      score: hit.similarity,
    }));

    const pendingEventos = await listEventos();
    const relevantEventos = pendingEventos
      .filter((e) => (!materia_id ? true : e.materia_id === materia_id))
      .filter((e) => e.estado !== "descartado")
      .slice(0, 5)
      .map(
        (e) =>
          `${e.titulo} (${e.materia?.codigo ?? "UNI"}) — ${formatDateTimeBogota(e.fecha_hora_inicio)} [${e.estado}]`
      );

    if (!isGeminiConfigured() || hits.length === 0) {
      return NextResponse.json({
        answer: buildLocalGroundedAnswer(query, hits, relevantEventos),
        citations,
        provider: isGeminiConfigured() ? "local-no-hits" : "local-rag-fallback",
      });
    }

    const contextBlock = hits
      .map((h, i) => {
        const cite = formatCitationLabel(h.materia_nombre, h.fecha, h.timestamp_inicio);
        return `FUENTE ${i + 1} ${cite} — "${h.titulo_generado}":\n${h.contenido}`;
      })
      .join("\n\n");

    const historyText = (history ?? [])
      .slice(-4)
      .map((m) => `${m.role === "user" ? "Estudiante" : "Asistente"}: ${m.content}`)
      .join("\n");

    const systemInstruction = `Eres AulaGranola Chat, un asistente académico que responde preguntas sobre las clases grabadas del estudiante.
Reglas estrictas:
1. Responde ÚNICAMENTE con información respaldada por las fuentes entregadas y las fechas detectadas.
2. Cita SIEMPRE las fuentes usando el formato exacto [Materia - YYYY-MM-DD - MM:SS] al final de cada afirmación relevante.
3. Si las fuentes no cubren algo, dilo con honestidad en vez de inventar.
4. Responde en español claro, directo y estructurado (viñetas cortas si ayuda a estudiar).`;

    const userPrompt = `${historyText ? `HISTORIAL RECIENTE:\n${historyText}\n\n` : ""}PREGUNTA ACTUAL: ${query}

EVENTOS EN CALENDARIO / BANDEJA:
${relevantEventos.length > 0 ? relevantEventos.join("\n") : "(Sin eventos relevantes)"}

FRAGMENTOS RECUPERADOS DE TRANSCRIPCIONES:
${contextBlock}`;

    try {
      const { text, modelUsed } = await generateGeminiText(systemInstruction, userPrompt, 0.2);
      return NextResponse.json({
        answer: text,
        citations,
        provider: `gemini:${modelUsed}`,
      });
    } catch (geminiErr) {
      console.warn("[api/chat] Fallback local tras error de Gemini:", geminiErr);
      return NextResponse.json({
        answer: buildLocalGroundedAnswer(query, hits, relevantEventos),
        citations,
        provider: "local-rag-fallback",
      });
    }
  } catch (err) {
    console.error("[api/chat] Error:", err);
    return NextResponse.json(
      { error: "Error procesando la consulta transversal." },
      { status: 500 }
    );
  }
}

import { z } from "zod";
import { parseTranscriptSegments } from "@/lib/ai/chunker";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/ai/gemini-adapter";
import type { EventoTipo, NotaAncla, ResumenClase } from "@/types/domain";

export const StructuredIngestOutputSchema = z.object({
  titulo_sugerido: z.string().min(4).max(120),
  resumen_ejecutivo: z.string().min(20),
  temas_vistos: z.array(z.string()).min(1),
  tipos_ejercicios: z.array(
    z.object({
      tipo: z.string(),
      pasos_clave: z.array(z.string()),
    })
  ),
  aclaraciones: z.array(
    z.object({
      timestamp: z.string().optional(),
      nota: z.string(),
    })
  ),
  eventos_detectados: z.array(
    z.object({
      titulo: z.string(),
      descripcion: z.string().optional().default(""),
      fecha_hora_inicio: z.string(),
      tipo: z.enum(["parcial", "quiz", "entrega", "recordatorio"]),
    })
  ),
  tareas: z.array(
    z.object({
      descripcion: z.string(),
      fecha_limite: z.string().nullable().optional(),
    })
  ),
});

export type StructuredIngestOutput = z.infer<typeof StructuredIngestOutputSchema>;

export interface SummarizeClassInput {
  materiaNombre: string;
  materiaCodigo: string;
  plantillaPrompt: string;
  fechaIso: string;
  duracionMinutos: number;
  transcripcionRaw: string;
  notasAnclaUsuario: NotaAncla[];
}

export interface SummarizeClassResult {
  titulo_generado: string;
  resumen_json: ResumenClase;
  eventos_detectados: Array<{
    titulo: string;
    descripcion: string;
    fecha_hora_inicio: string;
    tipo: EventoTipo;
  }>;
  tareas: Array<{
    descripcion: string;
    fecha_limite: string | null;
  }>;
  provider: string;
}

const GEMINI_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    titulo_sugerido: { type: "STRING" },
    resumen_ejecutivo: { type: "STRING" },
    temas_vistos: { type: "ARRAY", items: { type: "STRING" } },
    tipos_ejercicios: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          tipo: { type: "STRING" },
          pasos_clave: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["tipo", "pasos_clave"],
      },
    },
    aclaraciones: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          timestamp: { type: "STRING" },
          nota: { type: "STRING" },
        },
        required: ["nota"],
      },
    },
    eventos_detectados: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          titulo: { type: "STRING" },
          descripcion: { type: "STRING" },
          fecha_hora_inicio: { type: "STRING" },
          tipo: {
            type: "STRING",
            enum: ["parcial", "quiz", "entrega", "recordatorio"],
          },
        },
        required: ["titulo", "fecha_hora_inicio", "tipo"],
      },
    },
    tareas: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          descripcion: { type: "STRING" },
          fecha_limite: { type: "STRING", nullable: true },
        },
        required: ["descripcion"],
      },
    },
  },
  required: [
    "titulo_sugerido",
    "resumen_ejecutivo",
    "temas_vistos",
    "tipos_ejercicios",
    "aclaraciones",
    "eventos_detectados",
    "tareas",
  ],
};

function addDaysIso(baseIso: string, days: number, hourUtc = 14): string {
  const date = new Date(baseIso);
  if (Number.isNaN(date.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + days);
    fallback.setUTCHours(hourUtc, 0, 0, 0);
    return fallback.toISOString();
  }
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(hourUtc, 0, 0, 0);
  return date.toISOString();
}

const SPANISH_MONTHS: Record<string, number> = {
  enero: 0,
  febrero: 1,
  marzo: 2,
  abril: 3,
  mayo: 4,
  junio: 5,
  julio: 6,
  agosto: 7,
  septiembre: 8,
  setiembre: 8,
  octubre: 9,
  noviembre: 10,
  diciembre: 11,
};

function tryParseSpanishDate(text: string, referenceIso: string): string | null {
  const ref = new Date(referenceIso);
  const baseYear = Number.isNaN(ref.getTime()) ? new Date().getUTCFullYear() : ref.getUTCFullYear();
  const baseMonth = Number.isNaN(ref.getTime()) ? new Date().getUTCMonth() : ref.getUTCMonth();

  const match = text
    .toLowerCase()
    .match(/(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s+de\s+(\d{4}))?/i);

  if (!match) return null;
  const day = Number.parseInt(match[1], 10);
  const monthIdx = SPANISH_MONTHS[match[2].toLowerCase()];
  let year = match[3] ? Number.parseInt(match[3], 10) : baseYear;
  if (!match[3] && monthIdx < baseMonth - 1) {
    year += 1;
  }

  // Hora opcional ej. "09:00" o "7:00"
  const timeMatch = text.match(/(\d{1,2}):(\d{2})/);
  const localHour = timeMatch ? Number.parseInt(timeMatch[1], 10) : 9;
  const minute = timeMatch ? Number.parseInt(timeMatch[2], 10) : 0;
  // Convertir hora aproximada de Colombia (UTC-5) a UTC
  const utcDate = new Date(Date.UTC(year, monthIdx, day, localHour + 5, minute, 0));
  return utcDate.toISOString();
}

/**
 * Extractor determinista local que permite probar el flujo completo de ingesta
 * (`POST /api/clases/ingest`) incluso sin GEMINI_API_KEY configurada.
 */
function deterministicLocalSummarize(input: SummarizeClassInput): SummarizeClassResult {
  const segments = parseTranscriptSegments(input.transcripcionRaw);
  const firstSegment = segments[0]?.text ?? "Sesión de clase";

  // Inferir título limpio a partir de la primera frase o las anclas
  const anchorHint = input.notasAnclaUsuario[0]?.texto;
  const topicCandidate =
    segments
      .map((s) => s.text)
      .find((t) => /hoy|veremos|tema|teorema|regla|definici[oó]n|principio|m[eé]todo/i.test(t)) ??
    firstSegment;

  const cleanTitleBase = topicCandidate
    .replace(/^(hola|buenos d[ií]as|buenas tardes)[^.]*\.\s*/i, "")
    .replace(/^(hoy (veremos|vamos a|trabajamos|cerramos|revisamos)\s*)/i, "")
    .split(/[.?!]/)[0]
    .trim();

  const titulo =
    cleanTitleBase.length >= 10 && cleanTitleBase.length <= 78
      ? cleanTitleBase.charAt(0).toUpperCase() + cleanTitleBase.slice(1)
      : `${input.materiaNombre}: ${anchorHint ? anchorHint.slice(0, 48) : "Resumen de sesión"}`;

  // Temas vistos a partir de segmentos clave
  const temas = segments
    .slice(0, 6)
    .map((s) => s.text.split(/[.!?]/)[0].trim())
    .filter((line) => line.length > 18)
    .map((line) => (line.length > 110 ? `${line.slice(0, 107)}...` : line));

  if (temas.length === 0) {
    temas.push(`Desarrollo principal de ${input.materiaNombre}`);
  }

  // Aclaraciones priorizando las notas ancla del estudiante
  const aclaraciones: Array<{ timestamp?: string; nota: string }> = [];
  for (const ancla of input.notasAnclaUsuario) {
    const matchedSeg = segments.find((s) => s.timestamp === ancla.timestamp);
    const prefix =
      ancla.tipo === "duda"
        ? `Respuesta a tu duda [${ancla.timestamp}]:`
        : ancla.tipo === "importante"
          ? `Punto clave marcado [${ancla.timestamp}]:`
          : `Nota en vivo [${ancla.timestamp}]:`;
    const context = matchedSeg ? ` ${matchedSeg.text.slice(0, 180)}` : "";
    aclaraciones.push({
      timestamp: ancla.timestamp,
      nota: `${prefix} ${ancla.texto}.${context}`.trim(),
    });
  }

  for (const seg of segments) {
    if (/ojo|importante|error|nunca|recuerden|cuidado|trampa|parcial/i.test(seg.text)) {
      const already = aclaraciones.some((a) => a.timestamp === seg.timestamp);
      if (!already && aclaraciones.length < 6) {
        aclaraciones.push({
          timestamp: seg.timestamp,
          nota: seg.text.slice(0, 220),
        });
      }
    }
  }

  // Tipos de ejercicios detectados
  const exerciseSegments = segments.filter((s) =>
    /ejemplo|ejercicio|paso|resolver|c[aá]lculo|demostr|integral|derivada|matriz|c[oó]digo|caso/i.test(
      s.text
    )
  );
  const tiposEjercicios =
    exerciseSegments.length > 0
      ? [
          {
            tipo: `Problemas clave trabajados en ${input.materiaNombre}`,
            pasos_clave: exerciseSegments.slice(0, 3).map((s) => `[${s.timestamp}] ${s.text.slice(0, 150)}`),
          },
        ]
      : [
          {
            tipo: "Ejercicios de práctica sugeridos",
            pasos_clave: [
              "Revisar las definiciones y condiciones iniciales discutidas en clase.",
              "Aplicar el procedimiento en los problemas asignados del taller.",
            ],
          },
        ];

  // Eventos detectados (parcial, quiz, entrega, recordatorio)
  const eventos: SummarizeClassResult["eventos_detectados"] = [];
  for (const seg of segments) {
    let tipo: EventoTipo | null = null;
    if (/parcial|examen/i.test(seg.text)) tipo = "parcial";
    else if (/quiz|sustentaci[oó]n|prueba corta/i.test(seg.text)) tipo = "quiz";
    else if (/entreg|taller|proyecto|repositorio|suban/i.test(seg.text)) tipo = "entrega";
    else if (/recordatorio|recuerden.*fecha|plazo/i.test(seg.text)) tipo = "recordatorio";

    if (tipo && eventos.length < 4) {
      const parsedDate =
        tryParseSpanishDate(seg.text, input.fechaIso) ??
        addDaysIso(input.fechaIso, tipo === "parcial" ? 14 : tipo === "quiz" ? 7 : 5, 14);
      const shortSnippet = seg.text.split(/[.!?]/)[0].trim();
      eventos.push({
        titulo: `${tipo.charAt(0).toUpperCase() + tipo.slice(1)} — ${input.materiaCodigo}: ${shortSnippet.slice(0, 52)}`,
        descripcion: `Detectado automáticamente en [${seg.timestamp}]: ${seg.text.slice(0, 220)}`,
        fecha_hora_inicio: parsedDate,
        tipo,
      });
    }
  }

  // Tareas detectadas
  const tareas: SummarizeClassResult["tareas"] = [];
  for (const seg of segments) {
    if (/tarea|resuelvan|ejercicios|practicar|suban|entregar|taller|leer|implementar/i.test(seg.text)) {
      const dueDate =
        tryParseSpanishDate(seg.text, input.fechaIso) ?? addDaysIso(input.fechaIso, 6, 23);
      if (tareas.length < 4) {
        tareas.push({
          descripcion: seg.text.length > 140 ? `${seg.text.slice(0, 137)}...` : seg.text,
          fecha_limite: dueDate,
        });
      }
    }
  }

  if (tareas.length === 0) {
    tareas.push({
      descripcion: `Repasar notas y anclas clave de ${titulo} (${input.materiaCodigo})`,
      fecha_limite: addDaysIso(input.fechaIso, 4, 23),
    });
  }

  const resumenEjecutivo =
    `Resumen local estructurado para ${input.materiaNombre} (${input.materiaCodigo}, ${input.duracionMinutos} min). ` +
    `Se analizaron ${segments.length} bloques de transcripción y se priorizaron ${input.notasAnclaUsuario.length} nota(s) ancla tomadas en vivo. ` +
    `Idea central: ${firstSegment.slice(0, 180)} ` +
    `Se detectaron ${eventos.length} evento(s) candidatos para aprobación en Google Calendar y ${tareas.length} tarea(s).`;

  return {
    titulo_generado: titulo,
    resumen_json: {
      resumen_ejecutivo: resumenEjecutivo,
      temas_vistos: temas,
      tipos_ejercicios: tiposEjercicios,
      aclaraciones,
    },
    eventos_detectados: eventos,
    tareas,
    provider: "local-deterministic-fallback",
  };
}

/**
 * Servicio principal de resumen híbrido (estilo Granola AI).
 * Combina `plantilla_prompt` de la materia + `notas_ancla_usuario` + `transcripcion_raw`
 * usando Gemini Structured Outputs con fallback automático a extractor determinista local.
 */
export async function summarizeClass(
  input: SummarizeClassInput
): Promise<SummarizeClassResult> {
  if (!isGeminiConfigured()) {
    return deterministicLocalSummarize(input);
  }

  const anclasFormatted =
    input.notasAnclaUsuario.length > 0
      ? input.notasAnclaUsuario
          .map((a) => `- [${a.timestamp}] (${a.tipo.toUpperCase()}): ${a.texto}`)
          .join("\n")
      : "(Sin anclas manuales tomadas durante esta clase)";

  const systemInstruction = `Eres un asistente académico senior para un estudiante de Ingeniería de Sistemas en Colombia (zona horaria America/Bogota, UTC-5).
Tu tarea es fusionar la transcripción local de whisper.cpp con las notas ancla en vivo del estudiante (estilo Granola AI) siguiendo estrictamente la plantilla de la materia.
Reglas:
1. Responde ÚNICAMENTE en JSON válido según el esquema.
2. Prioriza explícitamente las notas ancla marcadas como IMPORTANTE o DUDA: respóndelas o amplíalas en "aclaraciones" citando su timestamp exacto.
3. En "eventos_detectados" extrae SOLO fechas reales mencionadas (parciales, quizzes, entregas, recordatorios) en formato ISO 8601 con sufijo Z (convierte hora Colombia UTC-5 a UTC sumando 5 horas). Usa la fecha de clase como referencia temporal.
4. En "tareas" extrae actividades concretas accionables (ejercicios, repositorios, lecturas).
5. Redacta en español técnico claro, conciso y enfocado en preparar parciales.`;

  const userPrompt = `MATERIA: ${input.materiaNombre} (${input.materiaCodigo})
FECHA DE LA CLASE (UTC): ${input.fechaIso}
DURACIÓN: ${input.duracionMinutos} minutos

PLANTILLA PERSONALIZADA DE LA MATERIA:
${input.plantillaPrompt}

NOTAS ANCLA DEL ESTUDIANTE EN VIVO (ALTA PRIORIDAD):
${anclasFormatted}

TRANSCRIPCIÓN CON MARCAS DE TIEMPO:
${input.transcripcionRaw.slice(0, 48000)}`;

  try {
    const { data, modelUsed } = await generateStructuredJson<StructuredIngestOutput>({
      systemInstruction,
      userPrompt,
      responseSchema: GEMINI_RESPONSE_SCHEMA,
      temperature: 0.15,
    });

    const validated = StructuredIngestOutputSchema.parse(data);

    return {
      titulo_generado: validated.titulo_sugerido,
      resumen_json: {
        resumen_ejecutivo: validated.resumen_ejecutivo,
        temas_vistos: validated.temas_vistos,
        tipos_ejercicios: validated.tipos_ejercicios,
        aclaraciones: validated.aclaraciones,
      },
      eventos_detectados: validated.eventos_detectados.map((ev) => ({
        titulo: ev.titulo,
        descripcion: ev.descripcion ?? "",
        fecha_hora_inicio: ev.fecha_hora_inicio,
        tipo: ev.tipo,
      })),
      tareas: validated.tareas.map((t) => ({
        descripcion: t.descripcion,
        fecha_limite: t.fecha_limite ?? null,
      })),
      provider: `gemini:${modelUsed}`,
    };
  } catch (err) {
    console.warn("[summarizer] Falló Gemini API, usando fallback local:", err);
    const local = deterministicLocalSummarize(input);
    return {
      ...local,
      provider: "local-fallback-after-gemini-error",
    };
  }
}

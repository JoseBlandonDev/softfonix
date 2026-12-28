export interface TranscriptSegment {
  timestamp: string;
  seconds: number;
  text: string;
}

export interface RawChunk {
  timestamp_inicio: string;
  contenido: string;
}

const TIMESTAMP_LINE_REGEX = /^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.+)$/;

export function timestampToSeconds(ts: string): number {
  const parts = ts.trim().split(":").map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return 0;
}

/**
 * Parsea líneas `[MM:SS] texto` o `[HH:MM:SS] texto` en segmentos individuales clicables.
 */
export function parseTranscriptSegments(transcripcionRaw: string): TranscriptSegment[] {
  const lines = transcripcionRaw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const segments: TranscriptSegment[] = [];

  for (const line of lines) {
    const match = line.match(TIMESTAMP_LINE_REGEX);
    if (match) {
      const ts = match[1];
      segments.push({
        timestamp: ts,
        seconds: timestampToSeconds(ts),
        text: match[2].trim(),
      });
    } else if (segments.length > 0) {
      // Continuación de la línea anterior sin marca de tiempo
      segments[segments.length - 1].text += ` ${line}`;
    } else {
      segments.push({
        timestamp: "00:00",
        seconds: 0,
        text: line,
      });
    }
  }

  return segments;
}

/**
 * Agrupa segmentos `[MM:SS]` en ventanas de ~600–900 caracteres para RAG (pgvector / FTS)
 * preservando la marca de tiempo de inicio exacta para citas clicables.
 */
export function chunkTranscript(
  transcripcionRaw: string,
  targetSize = 680,
  maxSize = 920
): RawChunk[] {
  const segments = parseTranscriptSegments(transcripcionRaw);
  if (segments.length === 0) return [];

  const chunks: RawChunk[] = [];
  let currentTs = segments[0].timestamp;
  let buffer = "";

  for (const seg of segments) {
    const candidate = buffer ? `${buffer} ${seg.text}` : seg.text;

    if (buffer.length >= targetSize || (buffer && candidate.length > maxSize)) {
      chunks.push({
        timestamp_inicio: currentTs,
        contenido: buffer.trim(),
      });
      currentTs = seg.timestamp;
      buffer = seg.text;
    } else {
      if (!buffer) currentTs = seg.timestamp;
      buffer = candidate;
    }
  }

  if (buffer.trim()) {
    chunks.push({
      timestamp_inicio: currentTs,
      contenido: buffer.trim(),
    });
  }

  return chunks;
}

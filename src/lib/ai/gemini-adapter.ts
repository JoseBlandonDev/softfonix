/**
 * Adaptador REST limpio para Gemini API con:
 * - Structured Outputs en JSON estricto (`responseMimeType` + `responseSchema`)
 * - Fallback configurable por variables de entorno:
 *   GEMINI_MODEL_PRIMARY (defecto: gemini-3.1-flash-lite)
 *   GEMINI_MODEL_FALLBACK (defecto: gemini-3.5-flash-lite,gemini-2.5-flash-lite)
 * - Embeddings de 768 dimensiones para Supabase pgvector (`text-embedding-004`)
 */

const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

export interface GeminiJsonCallOptions {
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
  temperature?: number;
}

export interface GeminiJsonResult<T> {
  data: T;
  modelUsed: string;
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && !key.startsWith("tu-"));
}

export function getConfiguredGeminiModels(): string[] {
  const primary = process.env.GEMINI_MODEL_PRIMARY?.trim() || "gemini-3.1-flash-lite";
  const fallbacks = (
    process.env.GEMINI_MODEL_FALLBACK ?? "gemini-3.5-flash-lite,gemini-2.5-flash-lite"
  )
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  return Array.from(new Set([primary, ...fallbacks]));
}

export async function generateStructuredJson<T>(
  options: GeminiJsonCallOptions
): Promise<GeminiJsonResult<T>> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY no está configurada.");
  }

  const models = getConfiguredGeminiModels();
  const errors: string[] = [];

  for (const model of models) {
    const endpoint = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: options.systemInstruction }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: options.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: options.temperature ?? 0.2,
            responseMimeType: "application/json",
            responseSchema: options.responseSchema,
          },
        }),
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        errors.push(`${model}: HTTP ${response.status} ${body.slice(0, 180)}`);
        continue;
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };

      const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        errors.push(`${model}: respuesta vacía`);
        continue;
      }

      const parsed = JSON.parse(rawText) as T;
      return { data: parsed, modelUsed: model };
    } catch (err) {
      errors.push(`${model}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  throw new Error(`Todos los modelos Gemini fallaron: ${errors.join(" | ")}`);
}

export async function generateGeminiText(
  systemInstruction: string,
  userPrompt: string,
  temperature = 0.25
): Promise<{ text: string; modelUsed: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY no está configurada.");
  }

  const models = getConfiguredGeminiModels();
  const errors: string[] = [];

  for (const model of models) {
    const endpoint = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: { temperature },
        }),
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        errors.push(`${model}: HTTP ${response.status} ${body.slice(0, 180)}`);
        continue;
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };

      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) {
        errors.push(`${model}: texto vacío`);
        continue;
      }

      return { text, modelUsed: model };
    } catch (err) {
      errors.push(`${model}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  throw new Error(`Todos los modelos Gemini fallaron: ${errors.join(" | ")}`);
}

/**
 * Genera un vector de 768 dimensiones compatible con `vector(768)` en Supabase.
 * Retorna `null` si no hay API key o falla la red.
 */
export async function embedText768(text: string): Promise<number[] | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || !text.trim()) return null;

  const model = process.env.GEMINI_EMBEDDING_MODEL?.trim() || "text-embedding-004";
  const endpoint = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:embedContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: `models/${model}`,
        content: {
          parts: [{ text: text.slice(0, 6000) }],
        },
        outputDimensionality: 768,
      }),
    });

    if (!response.ok) return null;

    const payload = (await response.json()) as {
      embedding?: { values?: number[] };
    };

    const values = payload.embedding?.values;
    if (!Array.isArray(values) || values.length !== 768) return null;
    return values;
  } catch {
    return null;
  }
}

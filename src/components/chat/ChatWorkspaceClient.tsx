"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bookmark,
  Loader2,
  MessageSquareText,
  Send,
  Sparkles,
} from "lucide-react";
import type { Citation, Materia } from "@/types/domain";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  provider?: string;
}

const STARTER_PROMPTS = [
  "¿Qué advirtió el profesor de Álgebra sobre el teorema Rango-Nulidad?",
  "¿Cuándo son mis próximos parciales, quizzes y entregas?",
  "¿Por qué debemos usar DIP con inyección por constructor en el Taller 2?",
  "¿Cómo se analizan los sistemas lineales con parámetro k?",
];

interface ChatWorkspaceClientProps {
  materias: Materia[];
}

export function ChatWorkspaceClient({ materias }: ChatWorkspaceClientProps) {
  const [selectedMateria, setSelectedMateria] = useState<string>("all");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const msgSeqRef = useRef(1);

  const submitQuery = async (queryText: string) => {
    const q = queryText.trim();
    if (!q || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${msgSeqRef.current++}`,
      role: "user",
      content: q,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          materia_id: selectedMateria === "all" ? null : selectedMateria,
          history: nextHistory.slice(-6).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });
      const data = await res.json();

      const assistantMsg: ChatMessage = {
        id: `a-${msgSeqRef.current++}`,
        role: "assistant",
        content: res.ok
          ? data.answer
          : data.error || "No se pudo obtener respuesta.",
        citations: res.ok ? (data.citations ?? []) : [],
        provider: data.provider,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${msgSeqRef.current++}`,
          role: "assistant",
          content: "Error de red al consultar tus clases.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col space-y-5">
      <header className="space-y-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-[#F9FAFB]">
            <MessageSquareText className="h-6 w-6 text-emerald-400" />
            Buscar & Chat IA sobre tus clases
          </h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Consulta transversal con respuestas fundamentadas y citas clicables{" "}
            <code className="font-mono text-xs text-emerald-400">
              [Materia - Fecha - MM:SS]
            </code>
          </p>
        </div>

        {/* Scope Filters */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedMateria("all")}
            className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              selectedMateria === "all"
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                : "border-[#222631] bg-[#14171D] text-[#9CA3AF] hover:text-white"
            }`}
          >
            Todas las 6 materias
          </button>
          {materias.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMateria(m.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                selectedMateria === m.id
                  ? "border-[#384257] bg-[#1D222D] text-white"
                  : "border-[#222631] bg-[#14171D] text-[#9CA3AF] hover:text-[#E5E7EB]"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: m.color_hex }}
              />
              {m.codigo}
            </button>
          ))}
        </div>
      </header>

      {/* Thread Container */}
      <div className="surface-card flex flex-1 flex-col justify-between overflow-hidden">
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-8 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
                <Sparkles className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-[#F3F4F6]">
                Pregunta cualquier cosa de tus grabaciones
              </h2>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-[#9CA3AF]">
                El motor RAG busca en tus fragmentos de transcripción y notas ancla para devolverte la respuesta exacta con enlaces directos al minuto.
              </p>

              <div className="mt-6 grid w-full max-w-2xl gap-2 sm:grid-cols-2">
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => submitQuery(starter)}
                    className="rounded-lg border border-[#242A36] bg-[#101318] px-3.5 py-3 text-left text-xs leading-snug text-[#D1D5DB] transition hover:border-emerald-500/40 hover:bg-[#161B23] hover:text-white"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed sm:max-w-[82%] ${
                    msg.role === "user"
                      ? "bg-emerald-600 text-white"
                      : "border border-[#222631] bg-[#0F1115] text-[#E5E7EB]"
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                  {msg.role === "assistant" && msg.provider && (
                    <div className="mt-2 font-mono text-[10px] text-[#6B7280]">
                      motor: {msg.provider}
                    </div>
                  )}
                </div>

                {/* Clickable Citations */}
                {msg.citations && msg.citations.length > 0 && (
                  <div className="mt-3 w-full max-w-3xl space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#9CA3AF]">
                      <Bookmark className="h-3 w-3 text-emerald-400" />
                      Fuentes citadas ({msg.citations.length}) — clic para saltar al minuto
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {msg.citations.map((cite) => (
                        <Link
                          key={`${msg.id}-${cite.id}`}
                          href={`/clases/${cite.clase_id}?t=${encodeURIComponent(cite.timestamp)}`}
                          className="group rounded-lg border border-[#222631] bg-[#14171D] p-3 transition hover:border-emerald-500/45 hover:bg-[#191E28]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-medium text-emerald-300">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: cite.materia_color }}
                              />
                              <span className="truncate">{cite.label}</span>
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#6B7280] group-hover:text-emerald-300" />
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[#9CA3AF]">
                            {cite.snippet}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
              Buscando en transcripciones y generando respuesta con citas...
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuery(input);
          }}
          className="flex items-center gap-2 border-t border-[#222631] bg-[#0F1115] p-3"
        >
          <input
            id="chat-query-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Pregunta sobre fórmulas, aclaraciones, fechas de parciales..."
            className="min-w-0 flex-1 rounded-lg border border-[#262B38] bg-[#14171D] px-3.5 py-2.5 text-sm text-[#F3F4F6] placeholder-[#6B7280] outline-none focus:border-emerald-500"
          />
          <button
            id="submit-chat-query"
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Consultar</span>
          </button>
        </form>
      </div>
    </div>
  );
}

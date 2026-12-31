"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  CalendarPlus,
  Check,
  Clock,
  ExternalLink,
  HelpCircle,
  ListChecks,
  Loader2,
  NotebookPen,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
} from "lucide-react";
import { parseTranscriptSegments, timestampToSeconds } from "@/lib/ai/chunker";
import { formatDateTimeBogota, formatShortDate } from "@/lib/utils";
import type {
  ClaseConMateria,
  EventoDetectado,
  NotaAnclaTipo,
  Tarea,
} from "@/types/domain";

interface ClassGranolaViewProps {
  clase: ClaseConMateria;
  initialTareas: Tarea[];
  initialEventos: EventoDetectado[];
  initialTimestamp?: string;
}

const ANCLA_STYLE: Record<
  NotaAnclaTipo,
  { label: string; badgeClass: string; icon: typeof AlertTriangle }
> = {
  importante: {
    label: "¡Importante!",
    badgeClass: "border-amber-500/35 bg-amber-500/12 text-amber-300",
    icon: AlertTriangle,
  },
  duda: {
    label: "Duda",
    badgeClass: "border-sky-500/35 bg-sky-500/12 text-sky-300",
    icon: HelpCircle,
  },
  nota: {
    label: "Nota en vivo",
    badgeClass: "border-emerald-500/35 bg-emerald-500/12 text-emerald-300",
    icon: StickyNote,
  },
};

function highlightMatch(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={idx} className="search-match">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export function ClassGranolaView({
  clase,
  initialTareas,
  initialEventos,
  initialTimestamp,
}: ClassGranolaViewProps) {
  const router = useRouter();
  const [mobileTab, setMobileTab] = useState<"notas" | "transcripcion">(
    initialTimestamp ? "transcripcion" : "notas"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const segments = useMemo(
    () => parseTranscriptSegments(clase.transcripcion_raw),
    [clase.transcripcion_raw]
  );

  const closestInitialTs = useMemo(() => {
    if (!initialTimestamp || segments.length === 0) return null;
    const targetSec = timestampToSeconds(initialTimestamp);
    let closest = segments[0].timestamp;
    let bestDiff = Number.MAX_SAFE_INTEGER;
    for (const seg of segments) {
      const diff = Math.abs(seg.seconds - targetSec);
      if (diff < bestDiff) {
        bestDiff = diff;
        closest = seg.timestamp;
      }
    }
    return closest;
  }, [initialTimestamp, segments]);

  const [activeTs, setActiveTs] = useState<string | null>(closestInitialTs);
  const [tareas, setTareas] = useState<Tarea[]>(initialTareas);
  const [eventos, setEventos] = useState<EventoDetectado[]>(initialEventos);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [deletingClase, setDeletingClase] = useState(false);
  const segmentRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const anclasByTimestamp = useMemo(() => {
    const anclas = clase.notas_ancla_usuario ?? [];
    const map = new Map<string, typeof anclas>();
    for (const a of anclas) {
      const list = map.get(a.timestamp) ?? [];
      list.push(a);
      map.set(a.timestamp, list);
    }
    return map;
  }, [clase.notas_ancla_usuario]);

  const filteredSegments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return segments;
    return segments.filter(
      (s) => s.text.toLowerCase().includes(q) || s.timestamp.includes(q)
    );
  }, [segments, searchQuery]);

  // Jump to exact or closest segment timestamp
  const jumpToTimestamp = (ts: string) => {
    setMobileTab("transcripcion");
    setSearchQuery("");
    const targetSec = timestampToSeconds(ts);
    let closest = segments[0]?.timestamp ?? ts;
    let bestDiff = Number.MAX_SAFE_INTEGER;
    for (const seg of segments) {
      const diff = Math.abs(seg.seconds - targetSec);
      if (diff < bestDiff) {
        bestDiff = diff;
        closest = seg.timestamp;
      }
    }
    setActiveTs(closest);
    setTimeout(() => {
      segmentRefs.current[closest]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 80);
  };

  useEffect(() => {
    if (!closestInitialTs) return;
    const timer = window.setTimeout(() => {
      segmentRefs.current[closestInitialTs]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [closestInitialTs]);

  const toggleTarea = async (tarea: Tarea) => {
    const nextVal = !tarea.completada;
    setTareas((prev) =>
      prev.map((t) => (t.id === tarea.id ? { ...t, completada: nextVal } : t))
    );
    await fetch(`/api/tareas/${tarea.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completada: nextVal }),
    });
    router.refresh();
  };

  const approveEvento = async (evId: string) => {
    setApprovingId(evId);
    try {
      const res = await fetch(`/api/eventos/${evId}/aprobar`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setEventos((prev) =>
          prev.map((e) =>
            e.id === evId
              ? {
                  ...e,
                  estado: "aprobado",
                  google_calendar_event_id:
                    data.evento?.google_calendar_event_id ?? e.google_calendar_event_id,
                }
              : e
          )
        );
        router.refresh();
      }
    } finally {
      setApprovingId(null);
    }
  };

  const handleDeleteClase = async () => {
    if (!window.confirm(`¿Eliminar la clase "${clase.titulo_generado}"?`)) return;
    setDeletingClase(true);
    try {
      const res = await fetch(`/api/clases/${clase.id}`, { method: "DELETE" });
      if (res.ok) {
        router.push(clase.materia ? `/materias/${clase.materia.id}` : "/");
        router.refresh();
      }
    } finally {
      setDeletingClase(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb & Class Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs text-[#9CA3AF]">
            <Link
              href={clase.materia ? `/materias/${clase.materia.id}` : "/"}
              className="inline-flex items-center gap-1.5 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {clase.materia ? clase.materia.nombre : "Inicio"}
            </Link>
            <span>/</span>
            <span className="font-mono">{formatShortDate(clase.fecha)}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {clase.drive_audio_url && (
              <a
                id="open-drive-audio-btn"
                href={clase.drive_audio_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-[#2C3342] bg-[#14171D] px-3 py-1.5 text-xs font-medium text-[#E5E7EB] transition hover:border-emerald-500/40 hover:text-emerald-300"
              >
                <ExternalLink className="h-3.5 w-3.5 text-emerald-400" />
                Abrir audio .wav en Google Drive
              </a>
            )}
            <button
              id="delete-clase-btn"
              type="button"
              disabled={deletingClase}
              onClick={handleDeleteClase}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
            >
              {deletingClase ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Eliminar clase
            </button>
          </div>
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {clase.materia && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#262C39] bg-[#14171D] px-2 py-0.5 text-xs font-medium text-[#E5E7EB]">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: clase.materia.color_hex }}
                />
                {clase.materia.codigo} · {clase.materia.nombre}
              </span>
            )}
            <span className="inline-flex items-center gap-1 font-mono text-xs text-[#9CA3AF]">
              <Clock className="h-3 w-3" />
              {clase.duracion_minutos} min
            </span>
            <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] uppercase text-emerald-300">
              {clase.estado}
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F9FAFB]">
            {clase.titulo_generado}
          </h1>
        </div>
      </div>

      {/* Mobile Segmented Switcher */}
      <div className="grid grid-cols-2 rounded-lg border border-[#222631] bg-[#11141A] p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab("notas")}
          className={`rounded-md py-1.5 text-xs font-medium transition ${
            mobileTab === "notas"
              ? "bg-[#1F2531] text-white"
              : "text-[#9CA3AF]"
          }`}
        >
          Notas & Resumen
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("transcripcion")}
          className={`rounded-md py-1.5 text-xs font-medium transition ${
            mobileTab === "transcripcion"
              ? "bg-[#1F2531] text-white"
              : "text-[#9CA3AF]"
          }`}
        >
          Transcripción ({segments.length})
        </button>
      </div>

      {/* Granola Split Layout */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT / PRIMARY: Structured Note + Live User Anchors */}
        <div
          className={`space-y-5 lg:col-span-7 ${
            mobileTab === "transcripcion" ? "hidden lg:block" : "block"
          }`}
        >
          {/* Tus anclas / marcas en vivo */}
          {(clase.notas_ancla_usuario?.length ?? 0) > 0 && (
            <section
              aria-labelledby="anclas-heading"
              className="surface-card overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[#222631] px-5 py-3.5">
                <h2
                  id="anclas-heading"
                  className="flex items-center gap-2 text-sm font-semibold text-amber-200"
                >
                  <Bookmark className="h-4 w-4 text-amber-400" />
                  Tus anclas / marcas en vivo ({clase.notas_ancla_usuario.length})
                </h2>
                <span className="text-[11px] text-[#9CA3AF]">
                  Clic en [MM:SS] para saltar
                </span>
              </div>
              <div className="divide-y divide-[#1E222D]">
                {clase.notas_ancla_usuario.map((ancla) => {
                  const style = ANCLA_STYLE[ancla.tipo] ?? ANCLA_STYLE.nota;
                  const Icon = style.icon;
                  return (
                    <div
                      key={ancla.id}
                      className="flex items-start gap-3 px-5 py-3.5 transition hover:bg-[#191D26]"
                    >
                      <button
                        type="button"
                        onClick={() => jumpToTimestamp(ancla.timestamp)}
                        className="mt-0.5 shrink-0 rounded-md border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 font-mono text-xs font-medium text-amber-300 hover:bg-amber-500/20"
                      >
                        [{ancla.timestamp}]
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide border border-[#2A303D] bg-[#101318] text-[#D1D5DB]">
                          <Icon className="h-3 w-3" />
                          {style.label}
                        </div>
                        <p className="text-sm leading-relaxed text-[#F3F4F6]">
                          {ancla.texto}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Resumen Ejecutivo */}
          <section className="surface-card space-y-3 p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F9FAFB]">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              Resumen ejecutivo
            </h2>
            <p className="text-sm leading-relaxed text-[#D1D5DB]">
              {clase.resumen_json?.resumen_ejecutivo}
            </p>
          </section>

          {/* Temas Vistos */}
          {(clase.resumen_json?.temas_vistos?.length ?? 0) > 0 && (
            <section className="surface-card space-y-3 p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F9FAFB]">
                <NotebookPen className="h-4 w-4 text-emerald-400" />
                Temas vistos
              </h2>
              <ul className="space-y-2">
                {clase.resumen_json.temas_vistos.map((tema, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-[#D1D5DB]"
                  >
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    <span>{tema}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Tipos de Ejercicios */}
          {(clase.resumen_json?.tipos_ejercicios?.length ?? 0) > 0 && (
            <section className="surface-card space-y-4 p-5">
              <h2 className="text-sm font-semibold text-[#F9FAFB]">
                Tipos de ejercicios y pasos clave
              </h2>
              <div className="space-y-4">
                {clase.resumen_json.tipos_ejercicios.map((ej, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-[#222631] bg-[#0F1115] p-4"
                  >
                    <h3 className="text-sm font-medium text-[#F3F4F6]">{ej.tipo}</h3>
                    <ol className="mt-2.5 space-y-2">
                      {ej.pasos_clave.map((paso, pIdx) => (
                        <li
                          key={pIdx}
                          className="flex items-start gap-2.5 text-xs leading-relaxed text-[#D1D5DB]"
                        >
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-[#1C212C] font-mono text-[10px] font-semibold text-emerald-300">
                            {pIdx + 1}
                          </span>
                          <span>{paso}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Aclaraciones importantes del profesor */}
          {(clase.resumen_json?.aclaraciones?.length ?? 0) > 0 && (
            <section className="surface-card space-y-3 p-5">
              <h2 className="text-sm font-semibold text-[#F9FAFB]">
                Aclaraciones importantes del profesor
              </h2>
              <div className="space-y-2.5">
                {clase.resumen_json.aclaraciones.map((acl, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 rounded-lg border border-[#222631] bg-[#0F1115] p-3.5"
                  >
                    {acl.timestamp && (
                      <button
                        type="button"
                        onClick={() => jumpToTimestamp(acl.timestamp!)}
                        className="shrink-0 rounded bg-[#1B202A] px-1.5 py-0.5 font-mono text-[11px] text-emerald-300 hover:bg-emerald-500/20"
                      >
                        [{acl.timestamp}]
                      </button>
                    )}
                    <p className="text-xs leading-relaxed text-[#E5E7EB]">{acl.nota}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Fechas y Tareas extraídas de esta clase */}
          {(eventos.length > 0 || tareas.length > 0) && (
            <div className="grid gap-4 sm:grid-cols-2">
              <section className="surface-card space-y-3 p-4">
                <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#9CA3AF]">
                  <CalendarPlus className="h-3.5 w-3.5 text-amber-400" />
                  Fechas detectadas ({eventos.length})
                </h2>
                {eventos.length === 0 ? (
                  <p className="text-xs text-[#6B7280]">Sin fechas detectadas.</p>
                ) : (
                  <div className="space-y-2.5">
                    {eventos.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-lg border border-[#222631] bg-[#0F1115] p-3"
                      >
                        <div className="text-xs font-medium text-[#F3F4F6]">{ev.titulo}</div>
                        <div className="mt-1 font-mono text-[11px] text-[#9CA3AF]">
                          {formatDateTimeBogota(ev.fecha_hora_inicio)}
                        </div>
                        <div className="mt-2">
                          {ev.estado === "pendiente" ? (
                            <button
                              type="button"
                              disabled={approvingId === ev.id}
                              onClick={() => approveEvento(ev.id)}
                              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-emerald-500"
                            >
                              {approvingId === ev.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Check className="h-3 w-3" />
                              )}
                              Aprobar a Calendar
                            </button>
                          ) : (
                            <span className="font-mono text-[10px] uppercase text-emerald-400">
                              {ev.estado}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="surface-card space-y-3 p-4">
                <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#9CA3AF]">
                  <ListChecks className="h-3.5 w-3.5 text-emerald-400" />
                  Tareas ({tareas.length})
                </h2>
                {tareas.length === 0 ? (
                  <p className="text-xs text-[#6B7280]">Sin tareas asignadas.</p>
                ) : (
                  <div className="space-y-2">
                    {tareas.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleTarea(t)}
                        className="flex w-full items-start gap-2 rounded-lg border border-[#222631] bg-[#0F1115] p-2.5 text-left transition hover:border-[#343C4E]"
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            t.completada
                              ? "border-emerald-500 bg-emerald-500 text-[#0A0B0D]"
                              : "border-[#384052]"
                          }`}
                        >
                          {t.completada && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                        </span>
                        <span
                          className={`text-xs leading-snug ${
                            t.completada ? "text-[#6B7280] line-through" : "text-[#E5E7EB]"
                          }`}
                        >
                          {t.descripcion}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {/* RIGHT / STICKY: Searchable Clickable Transcript */}
        <aside
          aria-label="Transcripción completa"
          className={`surface-card overflow-hidden lg:sticky lg:top-6 lg:col-span-5 lg:flex lg:max-h-[calc(100vh-3rem)] lg:flex-col ${
            mobileTab === "notas" ? "hidden lg:flex" : "block"
          }`}
        >
          <div className="border-b border-[#222631] p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F9FAFB]">
                Transcripción local
              </h2>
              <span className="font-mono text-[11px] text-[#6B7280]">
                {filteredSegments.length}/{segments.length} bloques
              </span>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
              <input
                id="transcript-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar palabra, teorema o fecha..."
                className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] py-2 pr-3 pl-9 text-xs text-[#F3F4F6] placeholder-[#6B7280] outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="max-h-[65vh] space-y-1.5 overflow-y-auto p-3 lg:max-h-none lg:flex-1">
            {filteredSegments.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-[#6B7280]">
                No se encontraron coincidencias para &ldquo;{searchQuery}&rdquo;.
              </p>
            ) : (
              filteredSegments.map((seg, idx) => {
                const isSelected = activeTs === seg.timestamp;
                const linkedAnchors = anclasByTimestamp.get(seg.timestamp);
                return (
                  <button
                    key={`${seg.timestamp}-${idx}`}
                    ref={(el) => {
                      segmentRefs.current[seg.timestamp] = el;
                    }}
                    type="button"
                    onClick={() => setActiveTs(seg.timestamp)}
                    className={`block w-full rounded-lg border p-3 text-left transition ${
                      isSelected
                        ? "transcript-highlight"
                        : "border-transparent bg-[#101318]/60 hover:border-[#252B38] hover:bg-[#171B24]"
                    }`}
                  >
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono text-[11px] font-medium ${
                          isSelected ? "text-emerald-300" : "text-[#9CA3AF]"
                        }`}
                      >
                        [{seg.timestamp}]
                      </span>
                      {linkedAnchors && linkedAnchors.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                          <Bookmark className="h-2.5 w-2.5" />
                          {linkedAnchors.length} ancla
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-[#D1D5DB]">
                      {highlightMatch(seg.text, searchQuery)}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarCheck2,
  CalendarPlus,
  Check,
  Clock,
  ExternalLink,
  Loader2,
  X,
} from "lucide-react";
import { formatDateTimeBogota } from "@/lib/utils";
import type { EventoConContexto, EventoTipo } from "@/types/domain";

const TIPO_BADGE_MAP: Record<EventoTipo, { label: string; className: string }> = {
  parcial: {
    label: "Parcial",
    className: "border-rose-500/30 bg-rose-500/12 text-rose-300",
  },
  quiz: {
    label: "Quiz",
    className: "border-amber-500/30 bg-amber-500/12 text-amber-300",
  },
  entrega: {
    label: "Entrega",
    className: "border-sky-500/30 bg-sky-500/12 text-sky-300",
  },
  recordatorio: {
    label: "Recordatorio",
    className: "border-emerald-500/30 bg-emerald-500/12 text-emerald-300",
  },
};

interface PendingEventsInboxProps {
  initialEventos: EventoConContexto[];
}

export function PendingEventsInbox({ initialEventos }: PendingEventsInboxProps) {
  const router = useRouter();
  const [eventos, setEventos] = useState<EventoConContexto[]>(initialEventos);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "info" | "error";
    text: string;
    link?: string;
  } | null>(null);
  const [showResolved, setShowResolved] = useState(false);

  const pending = eventos.filter((e) => e.estado === "pendiente");
  const resolved = eventos.filter((e) => e.estado !== "pendiente");

  const handleAction = async (id: string, action: "aprobar" | "descartar") => {
    setLoadingId(id);
    setToast(null);
    try {
      const response = await fetch(`/api/eventos/${id}/${action}`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) {
        setToast({
          type: "error",
          text: data.error || `No se pudo ${action} el evento.`,
        });
        return;
      }

      setEventos((prev) =>
        prev.map((ev) =>
          ev.id === id
            ? {
                ...ev,
                estado: action === "aprobar" ? "aprobado" : "descartado",
                google_calendar_event_id:
                  data.evento?.google_calendar_event_id ?? ev.google_calendar_event_id,
              }
            : ev
        )
      );

      if (action === "aprobar") {
        setToast({
          type: "success",
          text: data.calendar?.simulated
            ? "Evento aprobado en modo simulación (Calendar listo para OAuth2)."
            : "Evento añadido a tu Google Calendar.",
          link: data.calendar?.htmlLink,
        });
      } else {
        setToast({ type: "info", text: "Evento descartado de la bandeja." });
      }
      router.refresh();
    } catch {
      setToast({
        type: "error",
        text: "Error de conexión al actualizar el evento.",
      });
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <section
      aria-labelledby="pending-events-heading"
      className="surface-card overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222631] px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/25 bg-amber-500/12 text-amber-400">
            <CalendarPlus className="h-4 w-4" />
          </div>
          <div>
            <h2
              id="pending-events-heading"
              className="text-sm font-semibold text-[#F9FAFB]"
            >
              Eventos y fechas detectadas pendientes
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Bandeja de aprobación con un clic hacia Google Calendar API
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-md border border-amber-500/25 bg-amber-500/12 px-2 py-1 font-mono text-xs font-medium text-amber-300">
            {pending.length} pendiente{pending.length === 1 ? "" : "s"}
          </span>
          {resolved.length > 0 && (
            <button
              type="button"
              onClick={() => setShowResolved((v) => !v)}
              className="rounded-md border border-[#2A303D] bg-[#161A22] px-2.5 py-1 text-xs font-medium text-[#9CA3AF] hover:text-[#E5E7EB]"
            >
              {showResolved ? "Ocultar historial" : `Ver historial (${resolved.length})`}
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b border-[#222631] px-5 py-2.5 text-xs ${
            toast.type === "success"
              ? "bg-emerald-500/10 text-emerald-200"
              : toast.type === "error"
                ? "bg-rose-500/10 text-rose-200"
                : "bg-[#181C24] text-[#D1D5DB]"
          }`}
        >
          <span>{toast.text}</span>
          {toast.link && (
            <a
              href={toast.link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-emerald-300 underline-offset-2 hover:underline"
            >
              Abrir en Calendar
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      <div className="divide-y divide-[#1E222D]">
        {pending.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-8 text-center">
            <CalendarCheck2 className="mb-2 h-6 w-6 text-emerald-400" />
            <p className="text-sm font-medium text-[#E5E7EB]">
              Bandeja al día — no hay fechas pendientes
            </p>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              Cuando tu Redmi Note 12 envíe una nueva clase con parciales, quizzes o entregas aparecerán aquí.
            </p>
          </div>
        ) : (
          pending.map((ev) => {
            const badge = TIPO_BADGE_MAP[ev.tipo];
            const isBusy = loadingId === ev.id;
            return (
              <div
                key={ev.id}
                className="flex flex-col gap-3 px-5 py-4 transition hover:bg-[#181C24]/70 md:flex-row md:items-center md:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    {ev.materia && (
                      <Link
                        href={`/materias/${ev.materia.id}`}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D1D5DB] hover:text-white"
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: ev.materia.color_hex }}
                        />
                        {ev.materia.nombre}
                      </Link>
                    )}
                    <span className="inline-flex items-center gap-1 font-mono text-xs text-[#9CA3AF]">
                      <Clock className="h-3 w-3" />
                      {formatDateTimeBogota(ev.fecha_hora_inicio)}
                    </span>
                  </div>
                  <h3 className="text-sm font-medium text-[#F3F4F6]">{ev.titulo}</h3>
                  {ev.descripcion && (
                    <p className="text-xs leading-relaxed text-[#9CA3AF]">
                      {ev.descripcion}
                    </p>
                  )}
                  {ev.clase_id && ev.clase_titulo && (
                    <Link
                      href={`/clases/${ev.clase_id}`}
                      className="inline-block text-[11px] text-emerald-400/90 hover:text-emerald-300"
                    >
                      Fuente: {ev.clase_titulo} →
                    </Link>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    id={`approve-evento-${ev.id}`}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleAction(ev.id, "aprobar")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Aprobar (añadir a Calendar)
                  </button>
                  <button
                    id={`discard-evento-${ev.id}`}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleAction(ev.id, "descartar")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2C3342] bg-[#161A22] px-3 py-2 text-xs font-medium text-[#D1D5DB] transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200 disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    Descartar
                  </button>
                </div>
              </div>
            );
          })
        )}

        {showResolved &&
          resolved.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-wrap items-center justify-between gap-2 bg-[#111318] px-5 py-3 opacity-80"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`font-mono text-[10px] uppercase ${
                      ev.estado === "aprobado" ? "text-emerald-400" : "text-[#6B7280]"
                    }`}
                  >
                    {ev.estado}
                  </span>
                  <span className="truncate font-medium text-[#D1D5DB]">{ev.titulo}</span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-[#6B7280]">
                  {formatDateTimeBogota(ev.fecha_hora_inicio)}
                  {ev.google_calendar_event_id ? ` · ID: ${ev.google_calendar_event_id}` : ""}
                </p>
              </div>
            </div>
          ))}
      </div>
    </section>
  );
}

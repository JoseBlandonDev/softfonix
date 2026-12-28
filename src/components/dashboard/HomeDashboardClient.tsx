import Link from "next/link";
import { ArrowRight, Bookmark, Clock, ExternalLink, FileText, Sparkles } from "lucide-react";
import { PendingEventsInbox } from "@/components/dashboard/PendingEventsInbox";
import { TasksChecklist } from "@/components/dashboard/TasksChecklist";
import { formatShortDate } from "@/lib/utils";
import type { DashboardSnapshot } from "@/types/domain";

interface HomeDashboardClientProps {
  snapshot: DashboardSnapshot;
}

export function HomeDashboardClient({ snapshot }: HomeDashboardClientProps) {
  const { materias, clases, tareas, eventos, stats } = snapshot;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F9FAFB]">
            Inicio / Hoy
          </h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Tu centro de estudio: fechas detectadas, tareas pendientes y notas híbridas de clase.
          </p>
        </div>
        <Link
          href="/buscar"
          className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#2A303D] bg-[#14171D] px-3.5 py-2 text-xs font-medium text-[#E5E7EB] transition hover:border-emerald-500/40 hover:text-emerald-300"
        >
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
          Preguntar a tus clases
        </Link>
      </header>

      {/* Compact Metrics Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="surface-card px-4 py-3.5">
          <div className="text-xs text-[#9CA3AF]">Clases grabadas</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#F9FAFB]">
            {stats.totalClases}
          </div>
        </div>
        <div className="surface-card px-4 py-3.5">
          <div className="text-xs text-[#9CA3AF]">Por aprobar</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-amber-400">
            {stats.eventosPendientes}
          </div>
        </div>
        <div className="surface-card px-4 py-3.5">
          <div className="text-xs text-[#9CA3AF]">Tareas activas</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-emerald-400">
            {stats.tareasPendientes}
          </div>
        </div>
        <div className="surface-card px-4 py-3.5">
          <div className="text-xs text-[#9CA3AF]">Anclas en vivo</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#F9FAFB]">
            {stats.anclasTotales}
          </div>
        </div>
      </div>

      {/* Top Tray: Pending Google Calendar Approval Inbox */}
      <PendingEventsInbox initialEventos={eventos} />

      {/* Main Split: Master Tasks + Recent Classes */}
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <TasksChecklist initialTareas={tareas} materias={materias} />
        </div>

        <section
          aria-labelledby="recent-classes-heading"
          className="space-y-3 xl:col-span-7"
        >
          <div className="flex items-center justify-between px-1">
            <h2
              id="recent-classes-heading"
              className="flex items-center gap-2 text-sm font-semibold text-[#F9FAFB]"
            >
              <FileText className="h-4 w-4 text-emerald-400" />
              Últimas clases procesadas
            </h2>
            <span className="font-mono text-xs text-[#6B7280]">
              {clases.length} registro{clases.length === 1 ? "" : "s"}
            </span>
          </div>

          {clases.length === 0 ? (
            <div className="surface-card px-5 py-10 text-center text-sm text-[#9CA3AF]">
              Aún no hay clases grabadas. Usa el botón &ldquo;Simular Ingesta Móvil&rdquo; en la barra lateral.
            </div>
          ) : (
            <div className="space-y-3">
              {clases.map((clase) => {
                const anclasCount = clase.notas_ancla_usuario?.length ?? 0;
                const temasCount = clase.resumen_json?.temas_vistos?.length ?? 0;
                return (
                  <article
                    key={clase.id}
                    className="surface-card group p-5 transition hover:border-[#343C4E]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {clase.materia && (
                          <Link
                            href={`/materias/${clase.materia.id}`}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#262C39] bg-[#101318] px-2 py-0.5 text-xs font-medium text-[#E5E7EB] hover:border-[#3A4356]"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: clase.materia.color_hex }}
                            />
                            {clase.materia.nombre}
                          </Link>
                        )}
                        <span className="font-mono text-xs text-[#9CA3AF]">
                          {formatShortDate(clase.fecha)}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-[#6B7280]">
                        <Clock className="h-3 w-3" />
                        {clase.duracion_minutos} min
                      </span>
                    </div>

                    <Link href={`/clases/${clase.id}`} className="mt-3 block">
                      <h3 className="text-base font-semibold tracking-tight text-[#F3F4F6] transition group-hover:text-emerald-300">
                        {clase.titulo_generado}
                      </h3>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#9CA3AF]">
                        {clase.resumen_json?.resumen_ejecutivo}
                      </p>
                    </Link>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#1E222D] pt-3">
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9CA3AF]">
                        <span className="inline-flex items-center gap-1 text-amber-300/90">
                          <Bookmark className="h-3 w-3" />
                          {anclasCount} ancla{anclasCount === 1 ? "" : "s"}
                        </span>
                        <span>{temasCount} temas clave</span>
                        {clase.drive_audio_url && (
                          <a
                            href={clase.drive_audio_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#9CA3AF] hover:text-white"
                          >
                            Audio Drive
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <Link
                        href={`/clases/${clase.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                      >
                        Abrir notas
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

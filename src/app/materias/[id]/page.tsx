import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Bookmark, Calendar, Clock, FileText } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { TasksChecklist } from "@/components/dashboard/TasksChecklist";
import { MateriaEditorClient } from "@/components/materias/MateriaEditorClient";
import {
  getMateriaById,
  getStorageMode,
  listClases,
  listEventos,
  listMaterias,
  listTareas,
} from "@/lib/db/repository";
import { formatShortDate, getCurrentOrNextClass } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function MateriaDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [materia, allMaterias, clases, tareas, allEventos] = await Promise.all([
    getMateriaById(id),
    listMaterias(),
    listClases(id),
    listTareas(id),
    listEventos("pendiente"),
  ]);

  if (!materia) {
    notFound();
  }

  const nextClass = getCurrentOrNextClass(allMaterias);

  return (
    <AppShell
      materias={allMaterias}
      mode={getStorageMode()}
      eventosPendientesCount={allEventos.length}
      nextClass={nextClass}
    >
      <div className="space-y-6">
        <div>
          <Link
            href="/"
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#9CA3AF] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver a Inicio / Hoy
          </Link>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: materia.color_hex }}
                />
                <span className="font-mono text-xs font-medium text-[#9CA3AF]">
                  {materia.codigo}
                </span>
              </div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#F9FAFB]">
                {materia.nombre}
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              {materia.horario_json?.map((slot, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#222631] bg-[#14171D] px-2.5 py-1 font-mono text-[11px] text-[#D1D5DB]"
                >
                  <Calendar className="h-3 w-3 text-emerald-400" />
                  {slot.dia} {slot.hora_inicio}–{slot.hora_fin}
                  {slot.aula ? ` · ${slot.aula}` : ""}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-12">
          {/* Chronological Classes & Subject Tasks */}
          <div className="space-y-6 xl:col-span-7">
            <section className="space-y-3" aria-labelledby="materia-clases-heading">
              <div className="flex items-center justify-between px-1">
                <h2
                  id="materia-clases-heading"
                  className="flex items-center gap-2 text-sm font-semibold text-[#F9FAFB]"
                >
                  <FileText className="h-4 w-4 text-emerald-400" />
                  Historial de clases ({clases.length})
                </h2>
              </div>

              {clases.length === 0 ? (
                <div className="surface-card px-5 py-10 text-center">
                  <p className="text-sm font-medium text-[#D1D5DB]">
                    Todavía no hay clases grabadas para {materia.nombre}.
                  </p>
                  <p className="mt-1 text-xs text-[#9CA3AF]">
                    Envía una grabación desde el Redmi Note 14 o abre &ldquo;Simular Ingesta Móvil&rdquo; en el menú lateral.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {clases.map((clase) => (
                    <Link
                      key={clase.id}
                      href={`/clases/${clase.id}`}
                      className="surface-card group block p-5 transition hover:border-[#343C4E]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9CA3AF]">
                        <span className="font-mono">{formatShortDate(clase.fecha)}</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[#6B7280]">
                          <Clock className="h-3 w-3" />
                          {clase.duracion_minutos} min
                        </span>
                      </div>
                      <h3 className="mt-2 text-base font-semibold text-[#F3F4F6] group-hover:text-emerald-300">
                        {clase.titulo_generado}
                      </h3>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#9CA3AF]">
                        {clase.resumen_json?.resumen_ejecutivo}
                      </p>
                      <div className="mt-3 flex items-center justify-between border-t border-[#1E222D] pt-3 text-[11px]">
                        <span className="inline-flex items-center gap-1 text-amber-300/90">
                          <Bookmark className="h-3 w-3" />
                          {clase.notas_ancla_usuario?.length ?? 0} ancla(s) en vivo
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                          Ver notas y transcripción
                          <ArrowRight className="h-3 w-3" />
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <TasksChecklist
              initialTareas={tareas}
              materias={allMaterias}
              fixedMateriaId={materia.id}
            />
          </div>

          {/* Prompt Template & Schedule Editor */}
          <div className="xl:col-span-5">
            <MateriaEditorClient materia={materia} />
          </div>
        </div>
      </div>
    </AppShell>
  );
}

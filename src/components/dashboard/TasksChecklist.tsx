"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, Check, ListTodo, Loader2, Plus } from "lucide-react";
import { formatShortDate } from "@/lib/utils";
import type { Materia, TareaConContexto } from "@/types/domain";

interface TasksChecklistProps {
  initialTareas: TareaConContexto[];
  materias: Materia[];
  fixedMateriaId?: string;
}

export function TasksChecklist({
  initialTareas,
  materias,
  fixedMateriaId,
}: TasksChecklistProps) {
  const router = useRouter();
  const [tareas, setTareas] = useState<TareaConContexto[]>(initialTareas);
  const [selectedMateria, setSelectedMateria] = useState<string>(fixedMateriaId ?? "all");
  const [showCompleted, setShowCompleted] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [newDesc, setNewDesc] = useState("");
  const [newMateriaId, setNewMateriaId] = useState(
    fixedMateriaId ?? materias[0]?.id ?? ""
  );
  const [adding, setAdding] = useState(false);

  const visibleTareas = tareas.filter((t) => {
    if (selectedMateria !== "all" && t.materia_id !== selectedMateria) return false;
    if (!showCompleted && t.completada) return false;
    return true;
  });

  const pendingTotal = tareas.filter(
    (t) => !t.completada && (selectedMateria === "all" || t.materia_id === selectedMateria)
  ).length;

  const handleToggle = async (tarea: TareaConContexto) => {
    const nextVal = !tarea.completada;
    setTogglingId(tarea.id);
    setTareas((prev) =>
      prev.map((t) => (t.id === tarea.id ? { ...t, completada: nextVal } : t))
    );

    try {
      const res = await fetch(`/api/tareas/${tarea.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completada: nextVal }),
      });
      if (!res.ok) {
        // revertir
        setTareas((prev) =>
          prev.map((t) => (t.id === tarea.id ? { ...t, completada: !nextVal } : t))
        );
      } else {
        router.refresh();
      }
    } catch {
      setTareas((prev) =>
        prev.map((t) => (t.id === tarea.id ? { ...t, completada: !nextVal } : t))
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesc.trim() || !newMateriaId) return;
    setAdding(true);
    try {
      const res = await fetch("/api/tareas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          materia_id: fixedMateriaId ?? newMateriaId,
          descripcion: newDesc.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.tarea) {
        const mat = materias.find((m) => m.id === data.tarea.materia_id) ?? null;
        setTareas((prev) => [
          {
            ...data.tarea,
            materia: mat
              ? { id: mat.id, nombre: mat.nombre, codigo: mat.codigo, color_hex: mat.color_hex }
              : null,
          },
          ...prev,
        ]);
        setNewDesc("");
        router.refresh();
      }
    } finally {
      setAdding(false);
    }
  };

  return (
    <section aria-labelledby="tasks-checklist-heading" className="surface-card flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222631] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <ListTodo className="h-4 w-4 text-emerald-400" />
          <div>
            <h2 id="tasks-checklist-heading" className="text-sm font-semibold text-[#F9FAFB]">
              Checklist maestro de tareas
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              {pendingTotal} pendiente{pendingTotal === 1 ? "" : "s"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowCompleted((v) => !v)}
          className="rounded-md border border-[#2A303D] bg-[#161A22] px-2.5 py-1 text-[11px] font-medium text-[#9CA3AF] hover:text-[#E5E7EB]"
        >
          {showCompleted ? "Ocultar completadas" : "Mostrar completadas"}
        </button>
      </div>

      {/* Filter pills by materia */}
      {!fixedMateriaId && (
        <div className="flex gap-1.5 overflow-x-auto border-b border-[#1E222D] px-5 py-2.5">
          <button
            type="button"
            onClick={() => setSelectedMateria("all")}
            className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              selectedMateria === "all"
                ? "bg-emerald-500/18 text-emerald-300"
                : "text-[#9CA3AF] hover:bg-[#1A1F29] hover:text-white"
            }`}
          >
            Todas
          </button>
          {materias.map((m) => {
            const count = tareas.filter((t) => !t.completada && t.materia_id === m.id).length;
            const active = selectedMateria === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMateria(m.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-[#212632] text-white"
                    : "text-[#9CA3AF] hover:bg-[#1A1F29] hover:text-[#E5E7EB]"
                }`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: m.color_hex }}
                />
                <span>{m.codigo}</span>
                {count > 0 && (
                  <span className="font-mono text-[10px] text-[#6B7280]">{count}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Quick Add */}
      <form
        onSubmit={handleAdd}
        className="flex flex-wrap items-center gap-2 border-b border-[#1E222D] px-5 py-3"
      >
        <input
          id="new-task-input"
          type="text"
          value={newDesc}
          onChange={(e) => setNewDesc(e.target.value)}
          placeholder="Agregar tarea rápida..."
          className="min-w-[180px] flex-1 rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-1.5 text-xs text-[#F3F4F6] placeholder-[#6B7280] outline-none focus:border-emerald-500"
        />
        {!fixedMateriaId && (
          <select
            aria-label="Materia para nueva tarea"
            value={newMateriaId}
            onChange={(e) => setNewMateriaId(e.target.value)}
            className="rounded-lg border border-[#262B38] bg-[#0F1115] px-2.5 py-1.5 text-xs text-[#E5E7EB] outline-none"
          >
            {materias.map((m) => (
              <option key={m.id} value={m.id}>
                {m.codigo}
              </option>
            ))}
          </select>
        )}
        <button
          id="submit-new-task"
          type="submit"
          disabled={adding || !newDesc.trim()}
          className="inline-flex items-center gap-1 rounded-lg bg-[#1F2531] px-3 py-1.5 text-xs font-medium text-[#E5E7EB] transition hover:bg-emerald-600 hover:text-white disabled:opacity-40"
        >
          {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Añadir
        </button>
      </form>

      {/* Checklist items */}
      <div className="divide-y divide-[#1E222D]">
        {visibleTareas.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[#9CA3AF]">
            No hay tareas {showCompleted ? "" : "pendientes "}para este filtro.
          </div>
        ) : (
          visibleTareas.map((tarea) => (
            <div
              key={tarea.id}
              className="flex items-start gap-3 px-5 py-3.5 transition hover:bg-[#181C24]/60"
            >
              <button
                id={`toggle-tarea-${tarea.id}`}
                type="button"
                onClick={() => handleToggle(tarea)}
                disabled={togglingId === tarea.id}
                aria-label={tarea.completada ? "Marcar como pendiente" : "Marcar como completada"}
                className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition ${
                  tarea.completada
                    ? "border-emerald-500 bg-emerald-500 text-[#0A0B0D]"
                    : "border-[#384052] bg-[#0F1115] hover:border-emerald-400"
                }`}
              >
                {tarea.completada && <Check className="h-3 w-3 stroke-[3]" />}
              </button>
              <div className="min-w-0 flex-1">
                <p
                  className={`text-sm leading-snug ${
                    tarea.completada
                      ? "text-[#6B7280] line-through"
                      : "text-[#E5E7EB]"
                  }`}
                >
                  {tarea.descripcion}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[#9CA3AF]">
                  {tarea.materia && (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: tarea.materia.color_hex }}
                      />
                      {tarea.materia.codigo}
                    </span>
                  )}
                  {tarea.fecha_limite && (
                    <span className="inline-flex items-center gap-1 font-mono text-[#9CA3AF]">
                      <Calendar className="h-3 w-3" />
                      {formatShortDate(tarea.fecha_limite)}
                    </span>
                  )}
                  {tarea.clase_id && (
                    <Link
                      href={`/clases/${tarea.clase_id}`}
                      className="text-emerald-400/80 hover:text-emerald-300"
                    >
                      Ver clase →
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

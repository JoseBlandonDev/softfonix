"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { DayName, HorarioSlot, Materia } from "@/types/domain";

const DAY_OPTIONS: Array<{ dia: DayName; dia_semana: number }> = [
  { dia: "Lunes", dia_semana: 1 },
  { dia: "Martes", dia_semana: 2 },
  { dia: "Miércoles", dia_semana: 3 },
  { dia: "Jueves", dia_semana: 4 },
  { dia: "Viernes", dia_semana: 5 },
  { dia: "Sábado", dia_semana: 6 },
];

interface MateriaEditorClientProps {
  materia: Materia;
}

export function MateriaEditorClient({ materia }: MateriaEditorClientProps) {
  const router = useRouter();
  const [prompt, setPrompt] = useState(materia.plantilla_prompt);
  const [horario, setHorario] = useState<HorarioSlot[]>(materia.horario_json ?? []);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAddSlot = () => {
    setHorario((prev) => [
      ...prev,
      { dia: "Martes", dia_semana: 2, hora_inicio: "07:00", hora_fin: "08:40", aula: "" },
    ]);
  };

  const handleUpdateSlot = (idx: number, patch: Partial<HorarioSlot>) => {
    setHorario((prev) =>
      prev.map((slot, i) => (i === idx ? { ...slot, ...patch } : slot))
    );
  };

  const handleRemoveSlot = (idx: number) => {
    setHorario((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/materias/${materia.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plantilla_prompt: prompt.trim(),
          horario_json: horario,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Error guardando cambios.");
        return;
      }
      setSavedNotice("Plantilla IA y horario guardados correctamente.");
      router.refresh();
    } catch {
      setErrorMsg("No se pudo conectar con el servidor.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="surface-card space-y-5 p-5">
      <div className="flex items-start justify-between gap-3 border-b border-[#222631] pb-4">
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-4 w-4 text-emerald-400" />
          <div>
            <h2 className="text-sm font-semibold text-[#F9FAFB]">
              Configuración IA y Horario
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Define qué prioriza Gemini al resumir {materia.nombre} y cuándo preseleccionarla en Android.
            </p>
          </div>
        </div>
      </div>

      {/* Prompt Template */}
      <div>
        <label
          htmlFor="plantilla-prompt-editor"
          className="mb-1.5 block text-xs font-medium text-[#D1D5DB]"
        >
          Plantilla de prompt para resúmenes (<code className="font-mono">plantilla_prompt</code>)
        </label>
        <textarea
          id="plantilla-prompt-editor"
          rows={5}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] p-3 text-xs leading-relaxed text-[#E5E7EB] outline-none transition focus:border-emerald-500"
          placeholder="Ej. Prioriza fórmulas exactas, teoremas y errores frecuentes de parcial..."
        />
        <p className="mt-1 text-[11px] text-[#6B7280]">
          Esta instrucción se inyecta automáticamente en <code className="font-mono">POST /api/clases/ingest</code>.
        </p>
      </div>

      {/* Weekly Schedule Editor */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D1D5DB]">
            <Clock className="h-3.5 w-3.5 text-emerald-400" />
            Bloques de horario semanal (UTC-5 Bogotá)
          </span>
          <button
            type="button"
            onClick={handleAddSlot}
            className="inline-flex items-center gap-1 rounded-md border border-[#2A303D] bg-[#161A22] px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:border-emerald-500/40"
          >
            <Plus className="h-3 w-3" />
            Agregar bloque
          </button>
        </div>

        <div className="space-y-2">
          {horario.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#2A303D] px-3 py-4 text-center text-xs text-[#6B7280]">
              Sin horarios configurados.
            </p>
          ) : (
            horario.map((slot, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-lg border border-[#222631] bg-[#0F1115] p-2.5 sm:grid-cols-12 sm:items-center"
              >
                <select
                  aria-label={`Día bloque ${idx + 1}`}
                  value={slot.dia}
                  onChange={(e) => {
                    const picked = DAY_OPTIONS.find((d) => d.dia === e.target.value);
                    if (picked) {
                      handleUpdateSlot(idx, {
                        dia: picked.dia,
                        dia_semana: picked.dia_semana,
                      });
                    }
                  }}
                  className="rounded-md border border-[#262B38] bg-[#14171D] px-2 py-1.5 text-xs text-[#F3F4F6] outline-none sm:col-span-4"
                >
                  {DAY_OPTIONS.map((d) => (
                    <option key={d.dia} value={d.dia}>
                      {d.dia}
                    </option>
                  ))}
                </select>
                <input
                  aria-label={`Hora inicio bloque ${idx + 1}`}
                  type="time"
                  value={slot.hora_inicio}
                  onChange={(e) => handleUpdateSlot(idx, { hora_inicio: e.target.value })}
                  className="rounded-md border border-[#262B38] bg-[#14171D] px-2 py-1.5 font-mono text-xs text-[#F3F4F6] outline-none sm:col-span-2"
                />
                <input
                  aria-label={`Hora fin bloque ${idx + 1}`}
                  type="time"
                  value={slot.hora_fin}
                  onChange={(e) => handleUpdateSlot(idx, { hora_fin: e.target.value })}
                  className="rounded-md border border-[#262B38] bg-[#14171D] px-2 py-1.5 font-mono text-xs text-[#F3F4F6] outline-none sm:col-span-2"
                />
                <input
                  aria-label={`Aula bloque ${idx + 1}`}
                  type="text"
                  value={slot.aula ?? ""}
                  onChange={(e) => handleUpdateSlot(idx, { aula: e.target.value })}
                  placeholder="Aula"
                  className="rounded-md border border-[#262B38] bg-[#14171D] px-2 py-1.5 text-xs text-[#F3F4F6] outline-none sm:col-span-3"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveSlot(idx)}
                  aria-label="Eliminar bloque de horario"
                  className="flex items-center justify-center rounded-md p-1.5 text-[#6B7280] hover:bg-rose-500/10 hover:text-rose-400 sm:col-span-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {errorMsg && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {errorMsg}
        </p>
      )}
      {savedNotice && (
        <p className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          {savedNotice}
        </p>
      )}

      <div className="flex justify-end border-t border-[#222631] pt-3">
        <button
          id="save-materia-config"
          type="submit"
          disabled={saving || prompt.trim().length < 10}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Guardar cambios
        </button>
      </div>
    </form>
  );
}

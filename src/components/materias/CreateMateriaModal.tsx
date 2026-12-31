"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, BookOpen, Loader2, X } from "lucide-react";

const COLOR_OPTIONS = [
  "#10B981", // Emerald
  "#0EA5E9", // Sky
  "#F59E0B", // Amber
  "#14B8A6", // Teal
  "#F97316", // Orange
  "#3B82F6", // Blue
];

interface CreateMateriaModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (id: string) => void;
}

export function CreateMateriaModal({
  open,
  onClose,
  onCreated,
}: CreateMateriaModalProps) {
  const router = useRouter();
  const [nombre, setNombre] = useState("");
  const [codigo, setCodigo] = useState("");
  const [colorHex, setColorHex] = useState(COLOR_OPTIONS[0]);
  const [prompt, setPrompt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || !codigo.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/materias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: nombre.trim(),
          codigo: codigo.trim().toUpperCase(),
          color_hex: colorHex,
          ...(prompt.trim() ? { plantilla_prompt: prompt.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "No se pudo crear la materia.");
        return;
      }
      setNombre("");
      setCodigo("");
      setPrompt("");
      onClose();
      if (onCreated && data.materia?.id) {
        onCreated(data.materia.id);
      } else if (data.materia?.id) {
        router.push(`/materias/${data.materia.id}`);
      }
      router.refresh();
    } catch {
      setErrorMsg("Error de red al crear la materia.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-materia-title"
    >
      <div className="surface-card flex w-full max-w-md flex-col overflow-hidden bg-[#12151B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#222631] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h2 id="create-materia-title" className="text-sm font-semibold text-[#F3F4F6]">
                Nueva materia
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Organiza tus clases reales y su horario.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9CA3AF] hover:bg-[#1E232E] hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          <div>
            <label htmlFor="new-mat-nombre" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
              Nombre
            </label>
            <input
              id="new-mat-nombre"
              type="text"
              required
              minLength={2}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Estadística, Redes, Derecho..."
              className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 text-sm text-[#F3F4F6] outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label htmlFor="new-mat-codigo" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
              Código corto
            </label>
            <input
              id="new-mat-codigo"
              type="text"
              required
              maxLength={20}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
              placeholder="Ej. EST-101"
              className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 font-mono text-sm text-[#F3F4F6] outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">Color</span>
            <div className="flex items-center gap-2.5">
              {COLOR_OPTIONS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColorHex(hex)}
                  aria-label={`Elegir color ${hex}`}
                  className={`h-7 w-7 rounded-full transition ${
                    colorHex === hex ? "ring-2 ring-white ring-offset-2 ring-offset-[#12151B]" : ""
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="new-mat-prompt" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
              Plantilla IA (opcional)
            </label>
            <textarea
              id="new-mat-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Opcional: qué priorizar al resumir cuando conectes la API."
              className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] p-2.5 text-xs text-[#F3F4F6] outline-none focus:border-emerald-500"
            />
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#222631] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#2A303D] px-3.5 py-2 text-xs font-medium text-[#D1D5DB] hover:bg-[#1A1E26]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || nombre.trim().length < 2 || !codigo.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Crear materia
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

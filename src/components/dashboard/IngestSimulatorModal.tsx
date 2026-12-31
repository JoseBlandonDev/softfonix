"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { Materia, NotaAnclaTipo } from "@/types/domain";

interface IngestSimulatorModalProps {
  open: boolean;
  onClose: () => void;
  materias: Materia[];
  onSuccess?: (claseId: string) => void;
}

export function IngestSimulatorModal({
  open,
  onClose,
  materias,
  onSuccess,
}: IngestSimulatorModalProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedMateriaId, setSelectedMateriaId] = useState("");
  const [newMateriaNombre, setNewMateriaNombre] = useState("");
  const [newMateriaCodigo, setNewMateriaCodigo] = useState("");
  const [duracionMinutos, setDuracionMinutos] = useState(60);
  const [driveUrl, setDriveUrl] = useState("");
  const [apiKey, setApiKey] = useState("softfonix-uni-dev-key-2026");
  const [transcripcion, setTranscripcion] = useState("");
  const [anclas, setAnclas] = useState<
    Array<{ timestamp: string; tipo: NotaAnclaTipo; texto: string }>
  >([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<{
    claseId: string;
    titulo: string;
    eventos: number;
    tareas: number;
    provider: string;
  } | null>(null);

  if (!open) return null;

  const effectiveMateriaId =
    materias.some((m) => m.id === selectedMateriaId)
      ? selectedMateriaId
      : (materias[0]?.id ?? "");

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setTranscripcion(text);
    setErrorMsg(null);
    e.target.value = "";
  };

  const handleAddAnchor = () => {
    setAnclas((prev) => [
      ...prev,
      { timestamp: "00:00", tipo: "importante", texto: "" },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setResultMsg(null);

    try {
      let targetId = effectiveMateriaId;
      let targetCodigo = materias.find((m) => m.id === effectiveMateriaId)?.codigo;
      let targetNombre = materias.find((m) => m.id === effectiveMateriaId)?.nombre;

      if (!targetId) {
        if (!newMateriaNombre.trim()) {
          setErrorMsg("Selecciona o escribe el nombre de una materia.");
          return;
        }
        targetId = "auto";
        targetNombre = newMateriaNombre.trim();
        targetCodigo =
          newMateriaCodigo.trim().toUpperCase() ||
          newMateriaNombre.trim().slice(0, 4).toUpperCase();
      }

      const response = await fetch("/api/clases/ingest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-app-key": apiKey.trim(),
        },
        body: JSON.stringify({
          materia_id: targetId,
          materia_codigo: targetCodigo,
          materia_nombre: targetNombre,
          fecha: new Date().toISOString(),
          duracion_minutos: Number(duracionMinutos) || 60,
          transcripcion_raw: transcripcion,
          notas_ancla_usuario: anclas.filter((a) => a.texto.trim().length > 0),
          drive_audio_url: driveUrl.trim() || null,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data.error || `Error HTTP ${response.status}`);
        return;
      }

      setResultMsg({
        claseId: data.clase.id,
        titulo: data.clase.titulo_generado,
        eventos: data.eventos_pendientes,
        tareas: data.tareas_creadas,
        provider: data.ai_provider,
      });

      router.refresh();
      if (onSuccess) onSuccess(data.clase.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error de red al importar.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ingest-modal-title"
    >
      <div className="surface-card flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden bg-[#12151B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#222631] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <Upload className="h-4 w-4" />
            </div>
            <div>
              <h2 id="ingest-modal-title" className="text-sm font-semibold text-[#F3F4F6]">
                Importar Transcripción (.txt / manual)
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Carga un archivo <code className="font-mono text-emerald-400">.txt</code> exportado desde tu celular o pega tus notas.
              </p>
            </div>
          </div>
          <button
            id="close-ingest-modal"
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9CA3AF] transition hover:bg-[#1E232E] hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,text/plain"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
            >
              <FileUp className="h-3.5 w-3.5" />
              Cargar archivo .txt desde este equipo
            </button>
          </div>

          {materias.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="ingest-materia" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                  Materia
                </label>
                <select
                  id="ingest-materia"
                  value={effectiveMateriaId}
                  onChange={(e) => setSelectedMateriaId(e.target.value)}
                  className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 text-sm text-[#F3F4F6] outline-none focus:border-emerald-500"
                >
                  {materias.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.codigo} — {m.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ingest-duracion" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                  Duración (min)
                </label>
                <input
                  id="ingest-duracion"
                  type="number"
                  min={1}
                  max={360}
                  value={duracionMinutos}
                  onChange={(e) => setDuracionMinutos(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 font-mono text-sm text-[#F3F4F6] outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="ingest-new-nombre" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                  Nombre de la materia (se creará automáticamente)
                </label>
                <input
                  id="ingest-new-nombre"
                  type="text"
                  required
                  value={newMateriaNombre}
                  onChange={(e) => setNewMateriaNombre(e.target.value)}
                  placeholder="Ej. Mi materia real"
                  className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 text-sm text-[#F3F4F6] outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label htmlFor="ingest-new-codigo" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                  Código
                </label>
                <input
                  id="ingest-new-codigo"
                  type="text"
                  value={newMateriaCodigo}
                  onChange={(e) => setNewMateriaCodigo(e.target.value.toUpperCase())}
                  placeholder="Ej. GEN-01"
                  className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 font-mono text-sm text-[#F3F4F6] outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ingest-drive-url" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                Enlace audio .wav en Google Drive (opcional)
              </label>
              <input
                id="ingest-drive-url"
                type="url"
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 font-mono text-xs text-[#F3F4F6] outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label htmlFor="ingest-api-key" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                Header <code className="font-mono">x-app-key</code>
              </label>
              <input
                id="ingest-api-key"
                type="text"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 font-mono text-xs text-[#F3F4F6] outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-medium text-[#9CA3AF]">
                Notas ancla (opcional, {anclas.length})
              </span>
              <button
                type="button"
                onClick={handleAddAnchor}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-emerald-400 hover:bg-emerald-500/10"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar ancla
              </button>
            </div>
            <div className="space-y-2">
              {anclas.map((ancla, idx) => (
                <div key={idx} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                  <input
                    type="text"
                    value={ancla.timestamp}
                    onChange={(e) => {
                      const next = [...anclas];
                      next[idx].timestamp = e.target.value;
                      setAnclas(next);
                    }}
                    className="w-20 rounded-md border border-[#262B38] bg-[#0F1115] px-2 py-1.5 font-mono text-xs text-amber-300 outline-none focus:border-amber-500"
                    placeholder="00:00"
                  />
                  <select
                    value={ancla.tipo}
                    onChange={(e) => {
                      const next = [...anclas];
                      next[idx].tipo = e.target.value as NotaAnclaTipo;
                      setAnclas(next);
                    }}
                    className="rounded-md border border-[#262B38] bg-[#0F1115] px-2 py-1.5 text-xs text-[#E5E7EB] outline-none"
                  >
                    <option value="importante">¡Importante!</option>
                    <option value="duda">Duda</option>
                    <option value="nota">Nota</option>
                  </select>
                  <input
                    type="text"
                    value={ancla.texto}
                    onChange={(e) => {
                      const next = [...anclas];
                      next[idx].texto = e.target.value;
                      setAnclas(next);
                    }}
                    placeholder="Apunte breve..."
                    className="min-w-0 flex-1 rounded-md border border-[#262B38] bg-[#0F1115] px-2.5 py-1.5 text-xs text-[#F3F4F6] outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setAnclas((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-md p-1.5 text-[#6B7280] hover:bg-rose-500/10 hover:text-rose-400"
                    aria-label="Eliminar ancla"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="ingest-transcript" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
              Transcripción (<code className="font-mono">[MM:SS] texto</code>)
            </label>
            <textarea
              id="ingest-transcript"
              rows={7}
              required
              minLength={20}
              value={transcripcion}
              onChange={(e) => setTranscripcion(e.target.value)}
              placeholder="Pega aquí la transcripción exportada de Softfonix o carga el archivo .txt..."
              className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] p-3 font-mono text-xs leading-relaxed text-[#E5E7EB] outline-none focus:border-emerald-500"
            />
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {resultMsg && (
            <div className="flex flex-col gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-100">
              <div className="flex items-center gap-2 font-medium text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Clase guardada ({resultMsg.provider})</span>
              </div>
              <p className="text-[#E5E7EB]">{resultMsg.titulo}</p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="text-[#9CA3AF]">
                  {resultMsg.eventos} evento(s) detectados · {resultMsg.tareas} tarea(s)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    router.push(`/clases/${resultMsg.claseId}`);
                  }}
                  className="rounded-md bg-emerald-500/20 px-2.5 py-1 font-medium text-emerald-200 hover:bg-emerald-500/30"
                >
                  Abrir vista →
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#222631] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#2A303D] px-3.5 py-2 text-xs font-medium text-[#D1D5DB] hover:bg-[#1A1E26]"
            >
              Cerrar
            </button>
            <button
              id="submit-ingest-simulator"
              type="submit"
              disabled={submitting || transcripcion.trim().length < 20}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Procesando...
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  Guardar transcripción
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

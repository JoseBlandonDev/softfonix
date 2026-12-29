"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import type { Materia, NotaAnclaTipo } from "@/types/domain";

interface PresetScenario {
  label: string;
  materiaCodigo: string;
  duracionMinutos: number;
  driveUrl: string;
  transcripcion: string;
  anclas: Array<{ timestamp: string; tipo: NotaAnclaTipo; texto: string }>;
}

const PRESET_SCENARIOS: PresetScenario[] = [
  {
    label: "Cálculo 1 — Límites y L'Hôpital",
    materiaCodigo: "MAT-101",
    duracionMinutos: 98,
    driveUrl: "https://drive.google.com/file/d/1AulaGranolaCalculoDemoWav/view",
    transcripcion: `[01:15] Hoy veremos cómo resolver indeterminaciones 0/0 e infinito/infinito usando límites algebraicos y la regla de L'Hôpital.
[12:40] Ojo con el error típico del parcial: no apliquen L'Hôpital si el límite no produce una forma indeterminada real. Siempre sustituyan primero antes de derivar numerador y denominador por separado.
[28:05] Ejemplo clave: límite cuando x tiende a 0 de (sen(3x) - 3x) / x^3. Al aplicar L'Hôpital tres veces llegamos a -27/6, es decir -9/2. También recuerden que derivar cocientes no es la regla del cociente aquí.
[47:22] Pregunta de clase: ¿siempre existe el límite cuando el límite de las derivadas oscila? No, la regla da una implicación en un solo sentido; si f'/g' oscila, el teorema no concluye nada.
[69:10] Anoten fecha: el martes 12 de enero de 2027 a las 07:00 AM tenemos Quiz 2 de límites trigonométricos y L'Hôpital en el aula B-204.
[84:30] Tarea para la próxima semana: resuelvan los ejercicios 15 al 28 de Stewart sección 4.4 y entreguen el taller antes del jueves 14 de enero.`,
    anclas: [
      {
        timestamp: "12:40",
        tipo: "importante",
        texto: "Siempre verificar que exista indeterminación 0/0 o inf/inf antes de usar L'Hôpital",
      },
      {
        timestamp: "47:22",
        tipo: "duda",
        texto: "¿Qué método usar si el cociente de derivadas oscila (como sin(1/x))?",
      },
    ],
  },
  {
    label: "Discretas — Inducción Matemática",
    materiaCodigo: "SIS-104",
    duracionMinutos: 92,
    driveUrl: "https://drive.google.com/file/d/1AulaGranolaDiscretasDemoWav/view",
    transcripcion: `[02:05] Bienvenidos a Matemáticas Discretas. Hoy trabajamos demostraciones por inducción matemática débil e inducción fuerte aplicada a sucesiones recursivas.
[18:30] Estructura obligatoria para puntaje completo: primero probar explícitamente el caso base P(n0), luego formular la hipótesis inductiva asumiendo P(k) verdadero y finalmente demostrar P(k+1) mostrando en qué línea se usa la hipótesis.
[36:14] Trampa clásica de quiz: omitir el caso base o verificar solo n=1 cuando la desigualdad 2^n > n^2 recién se cumple a partir de n=5.
[59:45] Ejemplo: demostrar que toda suma de los primeros n números impares es igual a n^2. En el paso inductivo sumamos (2k+1) a k^2 y obtenemos (k+1)^2.
[78:20] Recordatorio: el Parcial 1 de lógica, conjuntos e inducción será el miércoles 20 de enero de 2027 a las 07:00 AM en C-105.
[86:00] Para practicar entreguen la hoja de 6 demostraciones por inducción fuerte el viernes 15 de enero antes de medianoche.`,
    anclas: [
      {
        timestamp: "18:30",
        tipo: "importante",
        texto: "Marcar explícitamente dónde se usa la hipótesis inductiva para puntaje completo",
      },
      {
        timestamp: "36:14",
        tipo: "nota",
        texto: "Revisar desde qué n0 aplica cada desigualdad",
      },
    ],
  },
];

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
  const defaultMateriaId =
    materias.find((m) => m.codigo === "MAT-101")?.id ?? materias[0]?.id ?? "";

  const [materiaId, setMateriaId] = useState(defaultMateriaId);
  const [duracionMinutos, setDuracionMinutos] = useState(98);
  const [driveUrl, setDriveUrl] = useState(PRESET_SCENARIOS[0].driveUrl);
  const [apiKey, setApiKey] = useState("granola-uni-dev-key-2026");
  const [transcripcion, setTranscripcion] = useState(PRESET_SCENARIOS[0].transcripcion);
  const [anclas, setAnclas] = useState(PRESET_SCENARIOS[0].anclas);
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

  const applyPreset = (preset: PresetScenario) => {
    const mat = materias.find((m) => m.codigo === preset.materiaCodigo);
    if (mat) setMateriaId(mat.id);
    setDuracionMinutos(preset.duracionMinutos);
    setDriveUrl(preset.driveUrl);
    setTranscripcion(preset.transcripcion);
    setAnclas(preset.anclas.map((a) => ({ ...a })));
    setErrorMsg(null);
    setResultMsg(null);
  };

  const handleAddAnchor = () => {
    setAnclas((prev) => [
      ...prev,
      { timestamp: "50:00", tipo: "importante", texto: "" },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setResultMsg(null);

    try {
      const response = await fetch("/api/clases/ingest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-app-key": apiKey.trim(),
        },
        body: JSON.stringify({
          materia_id: materiaId,
          fecha: new Date().toISOString(),
          duracion_minutos: Number(duracionMinutos) || 95,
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
      setErrorMsg(err instanceof Error ? err.message : "Error de red al enviar ingesta.");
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
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <h2 id="ingest-modal-title" className="text-sm font-semibold text-[#F3F4F6]">
                Simulador de Ingesta · Redmi Note 14
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Envía un POST real a <code className="font-mono text-emerald-400">/api/clases/ingest</code> con <code className="font-mono">x-app-key</code>
              </p>
            </div>
          </div>
          <button
            id="close-ingest-modal"
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9CA3AF] transition hover:bg-[#1E232E] hover:text-white"
            aria-label="Cerrar simulador"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#9CA3AF]">Cargar escenario de prueba:</span>
            {PRESET_SCENARIOS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className="rounded-md border border-[#2A303D] bg-[#181C24] px-2.5 py-1 text-xs font-medium text-[#E5E7EB] transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="ingest-materia" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                Materia
              </label>
              <select
                id="ingest-materia"
                value={materiaId}
                onChange={(e) => setMateriaId(e.target.value)}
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
                max={300}
                value={duracionMinutos}
                onChange={(e) => setDuracionMinutos(Number(e.target.value))}
                className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 text-sm font-mono text-[#F3F4F6] outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ingest-drive-url" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                Enlace audio .wav (Google Drive)
              </label>
              <input
                id="ingest-drive-url"
                type="url"
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 text-xs font-mono text-[#F3F4F6] outline-none focus:border-emerald-500"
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
                className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 text-xs font-mono text-[#F3F4F6] outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-medium text-[#9CA3AF]">
                Notas ancla tomadas en vivo ({anclas.length})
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
                    className="w-20 rounded-md border border-[#262B38] bg-[#0F1115] px-2 py-1.5 text-xs font-mono text-amber-300 outline-none focus:border-amber-500"
                    placeholder="12:40"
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
                    placeholder="Apunte breve con timestamp..."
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
              Transcripción local de whisper.cpp (<code className="font-mono">[MM:SS]</code>)
            </label>
            <textarea
              id="ingest-transcript"
              rows={7}
              value={transcripcion}
              onChange={(e) => setTranscripcion(e.target.value)}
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
                <span>Clase procesada y guardada ({resultMsg.provider})</span>
              </div>
              <p className="text-[#E5E7EB]">{resultMsg.titulo}</p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="text-[#9CA3AF]">
                  {resultMsg.eventos} evento(s) enviados a la bandeja · {resultMsg.tareas} tarea(s) creadas
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    router.push(`/clases/${resultMsg.claseId}`);
                  }}
                  className="rounded-md bg-emerald-500/20 px-2.5 py-1 font-medium text-emerald-200 hover:bg-emerald-500/30"
                >
                  Abrir vista Granola →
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
              disabled={submitting || !materiaId}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Procesando resumen...
                </>
              ) : (
                <>
                  <Smartphone className="h-3.5 w-3.5" />
                  Enviar clase al backend
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import type { Materia } from "@/types/domain";

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Bogota",
  }).format(d);
}

export function formatDateTimeBogota(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("es-CO", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Bogota",
  }).format(d);
}

export function formatIsoDateOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "America/Bogota",
  }).format(d);
}

export function formatCitationLabel(
  materiaNombre: string,
  fechaIso: string,
  timestamp: string
): string {
  return `[${materiaNombre} - ${formatIsoDateOnly(fechaIso)} - ${timestamp}]`;
}

export interface NextClassRecommendation {
  materia: Materia;
  dia: string;
  hora_inicio: string;
  hora_fin: string;
  aula?: string;
  enCurso: boolean;
}

const DAY_NAME_TO_ISO: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((v) => Number.parseInt(v, 10));
  return (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m);
}

/**
 * Calcula la clase actual o la próxima clase según el horario de Bogotá (UTC-5).
 */
export function getCurrentOrNextClass(
  materias: Materia[],
  referenceDate = new Date()
): NextClassRecommendation | null {
  if (materias.length === 0) return null;

  const weekdayShort = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: "America/Bogota",
  }).format(referenceDate);
  const hourStr = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "America/Bogota",
  }).format(referenceDate);

  const nowIsoDay = DAY_NAME_TO_ISO[weekdayShort] ?? 1;
  const nowMinutes = toMinutes(hourStr);

  const candidates: Array<NextClassRecommendation & { distance: number }> = [];

  for (const materia of materias) {
    for (const slot of materia.horario_json ?? []) {
      const startMin = toMinutes(slot.hora_inicio);
      const endMin = toMinutes(slot.hora_fin);
      const enCurso = slot.dia_semana === nowIsoDay && nowMinutes >= startMin && nowMinutes <= endMin;

      let dayDelta = slot.dia_semana - nowIsoDay;
      if (dayDelta < 0 || (dayDelta === 0 && endMin < nowMinutes)) {
        dayDelta += 7;
      }

      const distance = enCurso ? -1 : dayDelta * 1440 + (startMin - nowMinutes);
      candidates.push({
        materia,
        dia: slot.dia,
        hora_inicio: slot.hora_inicio,
        hora_fin: slot.hora_fin,
        aula: slot.aula,
        enCurso,
        distance,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.distance - b.distance);
  const { distance: _unused, ...winner } = candidates[0];
  void _unused;
  return winner;
}

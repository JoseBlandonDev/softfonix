import type { LocalStoreState } from "@/types/domain";

/**
 * Estado inicial completamente limpio (sin materias, clases, tareas ni eventos falsos).
 * El usuario crea y organiza sus propias materias reales desde la app Android o el panel web.
 */
export function buildInitialSeedState(): LocalStoreState {
  return {
    materias: [],
    clases: [],
    clase_chunks: [],
    tareas: [],
    eventos_detectados: [],
  };
}

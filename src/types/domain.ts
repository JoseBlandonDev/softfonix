export type DayName =
  | "Lunes"
  | "Martes"
  | "Miércoles"
  | "Jueves"
  | "Viernes"
  | "Sábado"
  | "Domingo";

export interface HorarioSlot {
  dia: DayName;
  /** 1 = Lunes ... 7 = Domingo (ISO) */
  dia_semana: number;
  /** HH:mm (24h, America/Bogota) */
  hora_inicio: string;
  /** HH:mm (24h, America/Bogota) */
  hora_fin: string;
  aula?: string;
}

export interface Materia {
  id: string;
  nombre: string;
  codigo: string;
  color_hex: string;
  plantilla_prompt: string;
  horario_json: HorarioSlot[];
  created_at: string;
}

export type NotaAnclaTipo = "importante" | "duda" | "nota";

export interface NotaAncla {
  id: string;
  /** Marca de tiempo relativa a la grabación, ej. "14:22" o "01:12:05" */
  timestamp: string;
  tipo: NotaAnclaTipo;
  texto: string;
}

export interface TipoEjercicio {
  tipo: string;
  pasos_clave: string[];
}

export interface AclaracionClase {
  timestamp?: string;
  nota: string;
}

export interface ResumenClase {
  resumen_ejecutivo: string;
  temas_vistos: string[];
  tipos_ejercicios: TipoEjercicio[];
  aclaraciones: AclaracionClase[];
}

export type ClaseEstado = "procesando" | "completada" | "error";

export interface Clase {
  id: string;
  materia_id: string;
  fecha: string;
  titulo_generado: string;
  duracion_minutos: number;
  transcripcion_raw: string;
  notas_ancla_usuario: NotaAncla[];
  resumen_json: ResumenClase;
  drive_audio_url: string | null;
  estado: ClaseEstado;
  created_at: string;
}

export interface ClaseConMateria extends Clase {
  materia: Materia | null;
}

export interface ClaseChunk {
  id: string;
  clase_id: string;
  timestamp_inicio: string;
  contenido: string;
  embedding?: number[] | null;
  created_at?: string;
}

export interface Tarea {
  id: string;
  clase_id: string | null;
  materia_id: string;
  descripcion: string;
  fecha_limite: string | null;
  completada: boolean;
  created_at: string;
}

export interface TareaConContexto extends Tarea {
  materia: Pick<Materia, "id" | "nombre" | "codigo" | "color_hex"> | null;
  clase_titulo?: string | null;
}

export type EventoTipo = "parcial" | "quiz" | "entrega" | "recordatorio";
export type EventoEstado = "pendiente" | "aprobado" | "descartado";

export interface EventoDetectado {
  id: string;
  clase_id: string | null;
  materia_id: string;
  titulo: string;
  descripcion: string | null;
  fecha_hora_inicio: string;
  tipo: EventoTipo;
  estado: EventoEstado;
  google_calendar_event_id: string | null;
  created_at?: string;
}

export interface EventoConContexto extends EventoDetectado {
  materia: Pick<Materia, "id" | "nombre" | "codigo" | "color_hex"> | null;
  clase_titulo?: string | null;
}

export interface Citation {
  id: string;
  /** Formato estándar: [Materia - YYYY-MM-DD - MM:SS] */
  label: string;
  clase_id: string;
  clase_titulo: string;
  materia_id: string;
  materia_nombre: string;
  materia_codigo: string;
  materia_color: string;
  fecha: string;
  timestamp: string;
  snippet: string;
  score: number;
}

export interface IngestClasePayload {
  materia_id: string;
  fecha: string;
  duracion_minutos: number;
  transcripcion_raw: string;
  notas_ancla_usuario: NotaAncla[];
  drive_audio_url?: string | null;
}

export interface LocalStoreState {
  materias: Materia[];
  clases: Clase[];
  clase_chunks: ClaseChunk[];
  tareas: Tarea[];
  eventos_detectados: EventoDetectado[];
}

export interface DashboardSnapshot {
  mode: "supabase" | "local";
  materias: Materia[];
  clases: ClaseConMateria[];
  tareas: TareaConContexto[];
  eventos: EventoConContexto[];
  stats: {
    totalClases: number;
    eventosPendientes: number;
    tareasPendientes: number;
    anclasTotales: number;
  };
}

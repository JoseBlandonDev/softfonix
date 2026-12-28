import type { EventoDetectado, Materia } from "@/types/domain";

export interface CalendarCreateResult {
  calendarEventId: string;
  htmlLink: string;
  simulated: boolean;
  message: string;
}

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";

export function isGoogleCalendarConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_REFRESH_TOKEN?.trim()
  );
}

/**
 * Genera la URL de autorización OAuth2 para obtener el refresh token inicial
 * con permiso de escritura sobre eventos de Google Calendar.
 */
export function getGoogleOAuthConsentUrl(): string {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || "TU_GOOGLE_CLIENT_ID";
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI?.trim() || "http://localhost:3000/api/google/callback";
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: "https://www.googleapis.com/auth/calendar.events",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

async function fetchAccessToken(): Promise<string> {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN!.trim(),
      grant_type: "refresh_token",
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`No se pudo renovar el token OAuth2 de Google (${response.status}): ${errorText}`);
  }

  const data = (await response.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error("Respuesta OAuth2 de Google sin access_token.");
  }
  return data.access_token;
}

function getDurationMinutesByTipo(tipo: EventoDetectado["tipo"]): number {
  switch (tipo) {
    case "parcial":
      return 120;
    case "quiz":
      return 45;
    case "entrega":
      return 30;
    case "recordatorio":
      return 30;
  }
}

/**
 * Crea un evento en Google Calendar API v3 usando OAuth2.
 * Si faltan credenciales, opera automáticamente en modo simulación limpia.
 */
export async function createGoogleCalendarEvent(
  evento: EventoDetectado,
  materia: Pick<Materia, "nombre" | "codigo"> | null
): Promise<CalendarCreateResult> {
  const startDate = new Date(evento.fecha_hora_inicio);
  const durationMinutes = getDurationMinutesByTipo(evento.tipo);
  const endDate = new Date(startDate.getTime() + durationMinutes * 60_000);

  if (!isGoogleCalendarConfigured()) {
    const simId = `gcal_sim_${evento.id.slice(0, 8)}_${Date.now().toString(36)}`;
    return {
      calendarEventId: simId,
      htmlLink: `https://calendar.google.com/calendar/r/eventedit?text=${encodeURIComponent(
        `[${materia?.codigo ?? "UNI"}] ${evento.titulo}`
      )}`,
      simulated: true,
      message:
        "Evento aprobado en modo simulación (configura GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y GOOGLE_REFRESH_TOKEN para sincronizar con tu Google Calendar real).",
    };
  }

  const accessToken = await fetchAccessToken();
  const calendarId = encodeURIComponent(process.env.GOOGLE_CALENDAR_ID?.trim() || "primary");
  const summaryPrefix = materia ? `[${materia.codigo}] ` : "";
  const descriptionLines = [
    evento.descripcion || "",
    materia ? `Materia: ${materia.nombre} (${materia.codigo})` : "",
    `Tipo detectado: ${evento.tipo.toUpperCase()}`,
    "Creado automáticamente desde AulaGranola.",
  ].filter(Boolean);

  const response = await fetch(`${GOOGLE_CALENDAR_API}/calendars/${calendarId}/events`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      summary: `${summaryPrefix}${evento.titulo}`,
      description: descriptionLines.join("\n"),
      start: {
        dateTime: startDate.toISOString(),
        timeZone: "America/Bogota",
      },
      end: {
        dateTime: endDate.toISOString(),
        timeZone: "America/Bogota",
      },
      reminders: {
        useDefault: false,
        overrides: [
          { method: "popup", minutes: 1440 },
          { method: "popup", minutes: 60 },
        ],
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`Google Calendar API error (${response.status}): ${errorText}`);
  }

  const created = (await response.json()) as { id: string; htmlLink?: string };
  return {
    calendarEventId: created.id,
    htmlLink: created.htmlLink || "https://calendar.google.com",
    simulated: false,
    message: "Evento añadido exitosamente a tu Google Calendar.",
  };
}

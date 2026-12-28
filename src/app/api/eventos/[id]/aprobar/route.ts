import { NextRequest, NextResponse } from "next/server";
import { getEventoById, updateEventoEstado } from "@/lib/db/repository";
import { createGoogleCalendarEvent } from "@/lib/google/calendar";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const evento = await getEventoById(id);
    if (!evento) {
      return NextResponse.json({ error: "Evento no encontrado." }, { status: 404 });
    }

    if (evento.estado === "aprobado" && evento.google_calendar_event_id) {
      return NextResponse.json({
        ok: true,
        alreadyApproved: true,
        evento,
        calendar: {
          calendarEventId: evento.google_calendar_event_id,
          simulated: evento.google_calendar_event_id.startsWith("gcal_sim_"),
          message: "Este evento ya había sido aprobado previamente.",
        },
      });
    }

    const calendarResult = await createGoogleCalendarEvent(evento, evento.materia);
    const updated = await updateEventoEstado(id, "aprobado", calendarResult.calendarEventId);

    return NextResponse.json({
      ok: true,
      evento: updated,
      calendar: calendarResult,
    });
  } catch (err) {
    console.error("[api/eventos/aprobar] Error:", err);
    return NextResponse.json(
      {
        error: "No se pudo aprobar y crear el evento en Google Calendar.",
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}

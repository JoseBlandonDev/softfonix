import { NextRequest, NextResponse } from "next/server";
import { getEventoById, updateEventoEstado } from "@/lib/db/repository";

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

    const updated = await updateEventoEstado(id, "descartado");
    return NextResponse.json({ ok: true, evento: updated });
  } catch (err) {
    console.error("[api/eventos/descartar] Error:", err);
    return NextResponse.json(
      { error: "No se pudo descartar el evento." },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { deleteClase } from "@/lib/db/repository";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const ok = await deleteClase(id);
    if (!ok) {
      return NextResponse.json({ error: "Clase no encontrada." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/clases/[id]] DELETE error:", err);
    return NextResponse.json({ error: "No se pudo eliminar la clase." }, { status: 500 });
  }
}

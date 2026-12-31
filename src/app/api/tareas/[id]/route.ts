import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { deleteTarea, updateTarea } from "@/lib/db/repository";

const PatchTareaSchema = z.object({
  completada: z.boolean().optional(),
  descripcion: z.string().min(3).max(400).optional(),
  fecha_limite: z.string().nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = PatchTareaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos de actualización inválidos.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const updated = await updateTarea(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "Tarea no encontrada." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, tarea: updated });
  } catch (err) {
    console.error("[api/tareas/[id]] PATCH error:", err);
    return NextResponse.json({ error: "No se pudo actualizar la tarea." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const ok = await deleteTarea(id);
    if (!ok) {
      return NextResponse.json({ error: "Tarea no encontrada." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/tareas/[id]] DELETE error:", err);
    return NextResponse.json({ error: "No se pudo eliminar la tarea." }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { deleteMateria, getMateriaById, updateMateria } from "@/lib/db/repository";

const HorarioSlotSchema = z.object({
  dia: z.enum(["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]),
  dia_semana: z.number().int().min(1).max(7),
  hora_inicio: z.string().regex(/^\d{2}:\d{2}$/),
  hora_fin: z.string().regex(/^\d{2}:\d{2}$/),
  aula: z.string().max(40).optional(),
});

const PatchMateriaSchema = z.object({
  plantilla_prompt: z.string().max(2500).optional(),
  horario_json: z.array(HorarioSlotSchema).max(14).optional(),
  nombre: z.string().trim().min(2).max(120).optional(),
  codigo: z.string().trim().min(1).max(20).optional(),
  color_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const materia = await getMateriaById(id);
  if (!materia) {
    return NextResponse.json({ error: "Materia no encontrada." }, { status: 404 });
  }
  return NextResponse.json({ materia });
}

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

  const parsed = PatchMateriaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos de actualización inválidos.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const updated = await updateMateria(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "Materia no encontrada." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, materia: updated });
  } catch (err) {
    console.error("[api/materias/[id]] PATCH error:", err);
    return NextResponse.json({ error: "No se pudo actualizar la materia." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const ok = await deleteMateria(id);
    if (!ok) {
      return NextResponse.json({ error: "Materia no encontrada." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/materias/[id]] DELETE error:", err);
    return NextResponse.json({ error: "No se pudo eliminar la materia." }, { status: 500 });
  }
}

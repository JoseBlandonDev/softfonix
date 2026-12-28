import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createTarea, listTareas } from "@/lib/db/repository";

const CreateTareaSchema = z.object({
  materia_id: z.string().min(1),
  descripcion: z.string().min(3).max(400),
  fecha_limite: z.string().nullable().optional(),
  clase_id: z.string().nullable().optional(),
});

export async function GET(req: NextRequest) {
  const materiaId = req.nextUrl.searchParams.get("materia_id") || undefined;
  try {
    const tareas = await listTareas(materiaId);
    return NextResponse.json({ tareas });
  } catch (err) {
    console.error("[api/tareas] GET error:", err);
    return NextResponse.json({ error: "Error obteniendo tareas." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = CreateTareaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos de tarea inválidos.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const tarea = await createTarea(parsed.data);
    return NextResponse.json({ ok: true, tarea }, { status: 201 });
  } catch (err) {
    console.error("[api/tareas] POST error:", err);
    return NextResponse.json({ error: "No se pudo crear la tarea." }, { status: 500 });
  }
}

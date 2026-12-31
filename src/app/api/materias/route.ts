import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createMateria, listMaterias } from "@/lib/db/repository";

const HorarioSlotSchema = z.object({
  dia: z.enum(["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]),
  dia_semana: z.number().int().min(1).max(7),
  hora_inicio: z.string().regex(/^\d{2}:\d{2}$/),
  hora_fin: z.string().regex(/^\d{2}:\d{2}$/),
  aula: z.string().max(40).optional(),
});

const CreateMateriaSchema = z.object({
  nombre: z.string().trim().min(2, "Ingresa un nombre válido.").max(120),
  codigo: z.string().trim().min(1, "Ingresa un código corto.").max(20),
  color_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  plantilla_prompt: z.string().max(2500).optional(),
  horario_json: z.array(HorarioSlotSchema).max(14).optional(),
});

export async function GET() {
  try {
    const materias = await listMaterias();
    return NextResponse.json({ materias });
  } catch (err) {
    console.error("[api/materias] GET error:", err);
    return NextResponse.json({ error: "Error obteniendo materias." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = CreateMateriaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos inválidos para crear la materia.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const materia = await createMateria(parsed.data);
    return NextResponse.json({ ok: true, materia }, { status: 201 });
  } catch (err) {
    console.error("[api/materias] POST error:", err);
    return NextResponse.json({ error: "No se pudo crear la materia." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { listMaterias } from "@/lib/db/repository";

export async function GET() {
  try {
    const materias = await listMaterias();
    return NextResponse.json({ materias });
  } catch (err) {
    console.error("[api/materias] GET error:", err);
    return NextResponse.json({ error: "Error obteniendo materias." }, { status: 500 });
  }
}

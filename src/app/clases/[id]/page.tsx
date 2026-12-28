import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { ClassGranolaView } from "@/components/clases/ClassGranolaView";
import {
  getClaseById,
  getStorageMode,
  listEventos,
  listMaterias,
} from "@/lib/db/repository";
import { getCurrentOrNextClass } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ClaseDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;

  const [detail, materias, pendingEventos] = await Promise.all([
    getClaseById(id),
    listMaterias(),
    listEventos("pendiente"),
  ]);

  if (!detail) {
    notFound();
  }

  return (
    <AppShell
      materias={materias}
      mode={getStorageMode()}
      eventosPendientesCount={pendingEventos.length}
      nextClass={getCurrentOrNextClass(materias)}
    >
      <ClassGranolaView
        clase={detail.clase}
        initialTareas={detail.tareas}
        initialEventos={detail.eventos}
        initialTimestamp={sp.t}
      />
    </AppShell>
  );
}

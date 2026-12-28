import { AppShell } from "@/components/layout/AppShell";
import { ChatWorkspaceClient } from "@/components/chat/ChatWorkspaceClient";
import { getStorageMode, listEventos, listMaterias } from "@/lib/db/repository";
import { getCurrentOrNextClass } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function BuscarPage() {
  const [materias, pendingEventos] = await Promise.all([
    listMaterias(),
    listEventos("pendiente"),
  ]);

  return (
    <AppShell
      materias={materias}
      mode={getStorageMode()}
      eventosPendientesCount={pendingEventos.length}
      nextClass={getCurrentOrNextClass(materias)}
    >
      <ChatWorkspaceClient materias={materias} />
    </AppShell>
  );
}

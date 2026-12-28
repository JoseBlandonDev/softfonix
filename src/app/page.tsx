import { AppShell } from "@/components/layout/AppShell";
import { HomeDashboardClient } from "@/components/dashboard/HomeDashboardClient";
import { getDashboardSnapshot } from "@/lib/db/repository";
import { getCurrentOrNextClass } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const snapshot = await getDashboardSnapshot();
  const nextClass = getCurrentOrNextClass(snapshot.materias);

  return (
    <AppShell
      materias={snapshot.materias}
      mode={snapshot.mode}
      eventosPendientesCount={snapshot.stats.eventosPendientes}
      nextClass={nextClass}
    >
      <HomeDashboardClient snapshot={snapshot} />
    </AppShell>
  );
}

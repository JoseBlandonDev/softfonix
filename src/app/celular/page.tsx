import fs from "node:fs";
import path from "node:path";
import { AppShell } from "@/components/layout/AppShell";
import { PhoneIntegrationClient } from "@/components/celular/PhoneIntegrationClient";
import { isGeminiConfigured } from "@/lib/ai/gemini-adapter";
import { getStorageMode, listEventos, listMaterias } from "@/lib/db/repository";
import { isGoogleCalendarConfigured } from "@/lib/google/calendar";
import { getCurrentOrNextClass } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function CelularPage() {
  const [materias, pendingEventos] = await Promise.all([
    listMaterias(),
    listEventos("pendiente"),
  ]);

  const apkPath = path.join(
    process.cwd(),
    "public",
    "downloads",
    "AulaGranola-RedmiNote14-arm64.apk"
  );
  let apkAvailable = false;
  let apkSizeMb: string | null = null;
  try {
    const stat = fs.statSync(apkPath);
    if (stat.isFile() && stat.size > 0) {
      apkAvailable = true;
      apkSizeMb = (stat.size / (1024 * 1024)).toFixed(1);
    }
  } catch {
    apkAvailable = false;
  }

  return (
    <AppShell
      materias={materias}
      mode={getStorageMode()}
      eventosPendientesCount={pendingEventos.length}
      nextClass={getCurrentOrNextClass(materias)}
    >
      <PhoneIntegrationClient
        initialHealth={{
          storage_mode: getStorageMode(),
          gemini_configured: isGeminiConfigured(),
          google_calendar_configured: isGoogleCalendarConfigured(),
          materias_count: materias.length,
        }}
        apkAvailable={apkAvailable}
        apkSizeMb={apkSizeMb}
      />
    </AppShell>
  );
}

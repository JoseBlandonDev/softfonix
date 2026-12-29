import { NextRequest, NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/ai/gemini-adapter";
import { getStorageMode, listMaterias } from "@/lib/db/repository";
import { isGoogleCalendarConfigured } from "@/lib/google/calendar";

function getExpectedApiKey(): string {
  return process.env.INGEST_API_KEY?.trim() || "softfonix-uni-dev-key-2026";
}

export async function GET(req: NextRequest) {
  const providedKey = req.headers.get("x-app-key")?.trim();
  const authValid = providedKey ? providedKey === getExpectedApiKey() : null;

  let materiasCount = 0;
  let dbReachable = true;
  let dbError: string | null = null;

  try {
    const materias = await listMaterias();
    materiasCount = materias.length;
  } catch (err) {
    dbReachable = false;
    dbError = err instanceof Error ? err.message : String(err);
  }

  return NextResponse.json({
    ok: dbReachable && (authValid !== false),
    storage_mode: getStorageMode(),
    gemini_configured: isGeminiConfigured(),
    google_calendar_configured: isGoogleCalendarConfigured(),
    auth_valid: authValid,
    materias_count: materiasCount,
    db_reachable: dbReachable,
    db_error: dbError,
    server_time: new Date().toISOString(),
  });
}

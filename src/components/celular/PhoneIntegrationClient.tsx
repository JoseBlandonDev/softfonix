"use client";

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Terminal,
  Wifi,
} from "lucide-react";

interface HealthState {
  storage_mode: "supabase" | "local";
  gemini_configured: boolean;
  google_calendar_configured: boolean;
  materias_count: number;
  auth_valid?: boolean | null;
}

interface PhoneIntegrationClientProps {
  initialHealth: HealthState;
  apkAvailable: boolean;
  apkSizeMb: string | null;
}

const GITHUB_RELEASE_APK_URL =
  "https://github.com/JoseBlandonDev/softfonix/releases/latest/download/Softfonix-RedmiNote14-arm64.apk";

const ADB_SNIPPET = `adb install -r Softfonix-RedmiNote14-arm64.apk
adb shell pm grant com.softfonix.recorder android.permission.RECORD_AUDIO
adb shell pm grant com.softfonix.recorder android.permission.POST_NOTIFICATIONS
adb shell dumpsys deviceidle whitelist +com.softfonix.recorder
adb shell cmd appops set com.softfonix.recorder RUN_IN_BACKGROUND allow
adb shell rm -f /sdcard/Android/data/com.softfonix.recorder/files/models/ggml-tiny-q5_1.bin`;

const CHECKLIST_ITEMS = [
  {
    id: "apk",
    title: "Instalar Softfonix v0.4.0 en tu Xiaomi Redmi Note 14",
    detail:
      "Descarga Softfonix-RedmiNote14-arm64.apk e instálalo por cable USB (comandos ADB de abajo) o directamente en el teléfono.",
  },
  {
    id: "model",
    title: "Descargar el modelo Whisper Español (Wi-Fi, una vez)",
    detail:
      "Al abrir Softfonix elige 'Base Q8 (78 MB · Tiempo Real)' o 'Small Q5 (181 MB · Alta Precisión)'. Se guarda localmente y funciona 100% offline.",
  },
  {
    id: "subjects",
    title: "Crear tus materias reales (opcional)",
    detail:
      "En la pestaña 'Materias' crea tus cursos y horarios reales, o graba directo con 'Grabación libre'. No hay datos falsos precargados.",
  },
  {
    id: "miui",
    title: "Desactivar ahorro de batería en Xiaomi HyperOS",
    detail:
      "Información de la app → Ahorro de batería → 'Sin restricciones', activa 'Inicio automático' y bloquea la app con candado en recientes.",
  },
  {
    id: "pair",
    title: "Conectar API Web solo cuando tú decidas (opcional)",
    detail:
      "La sincronización está desactivada por defecto: todo se transcribe y guarda en tu celular. Actívala en Ajustes cuando quieras enviarlo al panel web.",
  },
];

export function PhoneIntegrationClient({
  initialHealth,
  apkAvailable,
  apkSizeMb,
}: PhoneIntegrationClientProps) {
  const [serverUrl, setServerUrl] = useState<string>(() =>
    typeof window !== "undefined" ? window.location.origin : "https://tu-app.vercel.app"
  );
  const [apiKey, setApiKey] = useState("softfonix-uni-dev-key-2026");
  const [driveUrl, setDriveUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [copiedAdb, setCopiedAdb] = useState(false);
  const [testing, setTesting] = useState(false);
  const [health, setHealth] = useState<HealthState>(initialHealth);
  const [testNotice, setTestNotice] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  const pairingPayload = JSON.stringify(
    {
      url: serverUrl.trim().replace(/\/+$/, ""),
      apiKey: apiKey.trim(),
      driveUrl: driveUrl.trim(),
    },
    null,
    2
  );

  const handleCopyPairing = async () => {
    try {
      await navigator.clipboard.writeText(pairingPayload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleCopyAdb = async () => {
    try {
      await navigator.clipboard.writeText(ADB_SNIPPET);
      setCopiedAdb(true);
      window.setTimeout(() => setCopiedAdb(false), 2200);
    } catch {
      setCopiedAdb(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestNotice(null);
    try {
      const target = serverUrl.trim().replace(/\/+$/, "");
      const res = await fetch(`${target}/api/health`, {
        headers: {
          "x-app-key": apiKey.trim(),
        },
      });
      const data = await res.json();
      setHealth({
        storage_mode: data.storage_mode ?? health.storage_mode,
        gemini_configured: Boolean(data.gemini_configured),
        google_calendar_configured: Boolean(data.google_calendar_configured),
        materias_count: Number(data.materias_count ?? 0),
        auth_valid: data.auth_valid,
      });

      if (data.auth_valid === false) {
        setTestNotice({
          ok: false,
          message:
            "El servidor responde, pero la clave x-app-key no coincide con INGEST_API_KEY.",
        });
      } else if (data.ok) {
        setTestNotice({
          ok: true,
          message: `Conexión verificada · ${data.materias_count} materias (${data.storage_mode}) · x-app-key válida.`,
        });
      } else {
        setTestNotice({
          ok: false,
          message: data.db_error || "Error verificando el estado del backend.",
        });
      }
    } catch (err) {
      setTestNotice({
        ok: false,
        message:
          err instanceof Error
            ? `No se pudo contactar ${serverUrl}: ${err.message}`
            : "Error de red probando conexión.",
      });
    } finally {
      setTesting(false);
    }
  };

  const statusPill = (active: boolean, activeText: string, inactiveText: string) => (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
        active
          ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-300"
          : "border-amber-500/30 bg-amber-500/12 text-amber-300"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          active ? "bg-emerald-400" : "bg-amber-400"
        }`}
      />
      {active ? activeText : inactiveText}
    </span>
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-[#F9FAFB]">
            <Smartphone className="h-6 w-6 text-emerald-400" />
            Integrar Celular · Softfonix en Redmi Note 14
          </h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Descarga el APK real (<code className="font-mono text-xs">arm64-v8a</code> con{" "}
            <code className="font-mono text-xs">whisper.cpp</code> ARMv8.2 DotProd + Silero VAD), instálalo por cable USB y vincúlalo en un clic con Vercel y Supabase.
          </p>
        </div>
      </header>

      {/* Live Infrastructure Status */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-card space-y-2 p-4">
          <div className="text-xs font-medium text-[#9CA3AF]">Base de datos</div>
          {statusPill(
            health.storage_mode === "supabase",
            "Supabase Live",
            "Modo Local (/tmp)"
          )}
          <div className="font-mono text-[11px] text-[#6B7280]">
            {health.materias_count} materias registradas
          </div>
        </div>
        <div className="surface-card space-y-2 p-4">
          <div className="text-xs font-medium text-[#9CA3AF]">Resúmenes IA</div>
          {statusPill(
            health.gemini_configured,
            "Gemini API activa",
            "Extractor offline"
          )}
          <div className="font-mono text-[11px] text-[#6B7280]">
            gemini-3.1-flash-lite
          </div>
        </div>
        <div className="surface-card space-y-2 p-4">
          <div className="text-xs font-medium text-[#9CA3AF]">Google Calendar</div>
          {statusPill(
            health.google_calendar_configured,
            "OAuth2 conectado",
            "Modo simulación"
          )}
          <div className="font-mono text-[11px] text-[#6B7280]">
            America/Bogota (UTC-5)
          </div>
        </div>
        <div className="surface-card space-y-2 p-4">
          <div className="text-xs font-medium text-[#9CA3AF]">Endpoint Móvil</div>
          {statusPill(true, "Activo (60s max)", "Inactivo")}
          <div className="font-mono text-[11px] text-[#6B7280]">
            POST /api/clases/ingest
          </div>
        </div>
      </div>

      {/* APK Download Card */}
      <section className="surface-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
            Build nativo compilado · ARMv8.2 DotProd (HyperOS)
          </div>
          <h2 className="text-base font-semibold text-[#F9FAFB]">
            Softfonix-RedmiNote14-arm64.apk
          </h2>
          <p className="max-w-xl text-xs leading-relaxed text-[#9CA3AF]">
            Paquete <code className="font-mono text-[#E5E7EB]">com.softfonix.recorder</code> v0.4.0 con transcripción en tiempo real en español,{" "}
            <code className="font-mono text-[#E5E7EB]">whisper.cpp</code> ARMv8.2-A FP16+DotProd (-O3, 4 hilos),{" "}
            <code className="font-mono text-[#E5E7EB]">silero_vad.onnx</code> con pre-roll de 320 ms, guardado incremental inmediato y soporte para{" "}
            <code className="font-mono text-[#E5E7EB]">ggml-base-q8_0.bin</code> (78 MB) o{" "}
            <code className="font-mono text-[#E5E7EB]">ggml-small-q5_1.bin</code> (181 MB).
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
          {apkAvailable ? (
            <a
              id="download-android-apk"
              href="/downloads/Softfonix-RedmiNote14-arm64.apk"
              download="Softfonix-RedmiNote14-arm64.apk"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
            >
              <Download className="h-4 w-4" />
              Descargar APK {apkSizeMb ? `(${apkSizeMb} MB)` : ""}
            </a>
          ) : (
            <a
              id="download-android-apk"
              href={GITHUB_RELEASE_APK_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
            >
              <Download className="h-4 w-4" />
              Descargar APK desde GitHub Release (39 MB)
            </a>
          )}
          <span className="font-mono text-[10px] text-[#6B7280]">
            com.softfonix.recorder · minSdk 26 · targetSdk 35
          </span>
        </div>
      </section>

      {/* USB / ADB Direct Setup Card */}
      <section className="surface-card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222631] pb-3">
          <div className="flex items-center gap-2.5">
            <Terminal className="h-4 w-4 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-[#F9FAFB]">
                Instalación rápida por Cable USB (ADB)
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                En HyperOS activa <strong className="text-[#E5E7EB]">Opciones de desarrollador → Depuración USB</strong> e <strong className="text-[#E5E7EB]">Instalar vía USB</strong>, luego ejecuta estos comandos en tu PC con el APK en la misma carpeta:
              </p>
            </div>
          </div>
          <button
            id="copy-adb-commands"
            type="button"
            onClick={handleCopyAdb}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3342] bg-[#161A22] px-3 py-1.5 text-xs font-medium text-[#E5E7EB] transition hover:border-emerald-500/40"
          >
            {copiedAdb ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ¡Comandos copiados!
              </>
            ) : (
              <>
                <ClipboardCopy className="h-3.5 w-3.5" />
                Copiar comandos ADB
              </>
            )}
          </button>
        </div>

        <pre className="overflow-x-auto rounded-lg border border-[#222631] bg-[#0B0D11] p-3 font-mono text-[11px] leading-relaxed text-[#E5E7EB]">
          {ADB_SNIPPET}
        </pre>
        <p className="text-[11px] text-[#6B7280]">
          También tienes los scripts listos en el repositorio: <code className="font-mono text-[#9CA3AF]">scripts/install-usb-windows.ps1</code> (PowerShell) y <code className="font-mono text-[#9CA3AF]">scripts/install-usb-unix.sh</code> (macOS/Linux).
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* 1-Click Pairing JSON Generator */}
        <section className="surface-card space-y-4 p-5 xl:col-span-7">
          <div className="flex items-center justify-between border-b border-[#222631] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F9FAFB]">
                Emparejamiento en 1 clic con Softfonix Android
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Genera el bloque JSON y pégalo dentro de Configuración en tu Redmi Note 14.
              </p>
            </div>
            <Wifi className="h-4 w-4 text-emerald-400" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="pair-url" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                URL de tu servidor (Vercel o IP LAN)
              </label>
              <input
                id="pair-url"
                type="url"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="https://tu-proyecto.vercel.app"
                className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 font-mono text-xs text-[#F3F4F6] outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="pair-apikey" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                Clave <code className="font-mono">x-app-key</code> (<code className="font-mono">INGEST_API_KEY</code>)
              </label>
              <input
                id="pair-apikey"
                type="text"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 font-mono text-xs text-[#F3F4F6] outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="pair-drive" className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                Carpeta Google Drive (opcional)
              </label>
              <input
                id="pair-drive"
                type="url"
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/..."
                className="w-full rounded-lg border border-[#262B38] bg-[#0F1115] px-3 py-2 font-mono text-xs text-[#F3F4F6] outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <pre className="overflow-x-auto rounded-lg border border-[#222631] bg-[#0B0D11] p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
            {pairingPayload}
          </pre>

          {testNotice && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                testNotice.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-200"
              }`}
            >
              {testNotice.message}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              id="copy-pairing-json"
              type="button"
              onClick={handleCopyPairing}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
            >
              {copied ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  ¡Copiado! Pégalo en la app
                </>
              ) : (
                <>
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  Copiar JSON de emparejamiento
                </>
              )}
            </button>
            <button
              id="test-health-btn"
              type="button"
              disabled={testing}
              onClick={handleTestConnection}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2C3342] bg-[#161A22] px-3.5 py-2 text-xs font-medium text-[#E5E7EB] transition hover:border-emerald-500/40"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Probar conexión (/api/health)
            </button>
          </div>
        </section>

        {/* Interactive Redmi Note 14 Checklist */}
        <section className="surface-card space-y-3 p-5 xl:col-span-5">
          <div className="border-b border-[#222631] pb-3">
            <h2 className="text-sm font-semibold text-[#F9FAFB]">
              Checklist de puesta en marcha (HyperOS)
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Marca cada paso al dejar listo tu Redmi Note 14 antes de ir a clase.
            </p>
          </div>

          <div className="space-y-2">
            {CHECKLIST_ITEMS.map((item) => {
              const done = Boolean(checkedSteps[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setCheckedSteps((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                  }
                  className="flex w-full items-start gap-3 rounded-lg border border-[#222631] bg-[#0F1115] p-3 text-left transition hover:border-[#343C4E]"
                >
                  <span
                    className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border ${
                      done
                        ? "border-emerald-500 bg-emerald-500 text-[#0A0B0D]"
                        : "border-[#384052]"
                    }`}
                  >
                    {done && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-medium ${
                        done ? "text-[#6B7280] line-through" : "text-[#F3F4F6]"
                      }`}
                    >
                      {item.title}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#9CA3AF]">
                      {item.detail}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

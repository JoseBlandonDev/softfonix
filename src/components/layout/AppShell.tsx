"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CalendarClock,
  Home,
  MessageSquareText,
  Mic,
  Plus,
  Smartphone,
  Upload,
  X,
} from "lucide-react";
import { IngestSimulatorModal } from "@/components/dashboard/IngestSimulatorModal";
import { CreateMateriaModal } from "@/components/materias/CreateMateriaModal";
import type { NextClassRecommendation } from "@/lib/utils";
import type { Materia } from "@/types/domain";

interface AppShellProps {
  materias: Materia[];
  mode: "supabase" | "local";
  eventosPendientesCount: number;
  nextClass: NextClassRecommendation | null;
  children: React.ReactNode;
}

export function AppShell({
  materias,
  mode,
  eventosPendientesCount,
  nextClass,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [ingestOpen, setIngestOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [mobileMateriasOpen, setMobileMateriasOpen] = useState(false);

  const isHome = pathname === "/";
  const isBuscar = pathname.startsWith("/buscar");
  const isCelular = pathname.startsWith("/celular");

  return (
    <div className="min-h-screen bg-[#0A0B0D] text-[#F3F4F6]">
      {/* Desktop Sidebar */}
      <aside className="surface-rail fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r lg:flex">
        {/* Brand */}
        <div className="flex items-center justify-between border-b border-[#1E222D] px-4 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/12 text-emerald-400">
              <Mic className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-[#F9FAFB]">
                Softfonix
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[#9CA3AF]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    mode === "supabase" ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {mode === "supabase" ? "Supabase Live" : "Modo Local"}
              </div>
            </div>
          </Link>
        </div>

        {/* Next / Current Class Widget */}
        {nextClass && (
          <div className="mx-3 mt-3 rounded-lg border border-[#222631] bg-[#14171D] p-3">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
              <CalendarClock className="h-3 w-3 text-emerald-400" />
              {nextClass.enCurso ? "En curso ahora" : "Próxima clase"}
            </div>
            <Link
              href={`/materias/${nextClass.materia.id}`}
              className="group block"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[#F3F4F6] group-hover:text-emerald-300">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: nextClass.materia.color_hex }}
                />
                <span className="truncate">{nextClass.materia.nombre}</span>
              </div>
              <p className="mt-1 font-mono text-[11px] text-[#9CA3AF]">
                {nextClass.dia} {nextClass.hora_inicio}–{nextClass.hora_fin}
                {nextClass.aula ? ` · ${nextClass.aula}` : ""}
              </p>
            </Link>
          </div>
        )}

        {/* Primary Nav */}
        <nav className="mt-4 space-y-0.5 px-3" aria-label="Navegación principal">
          <Link
            href="/"
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
              isHome
                ? "bg-[#1A1F29] text-white"
                : "text-[#9CA3AF] hover:bg-[#151922] hover:text-[#E5E7EB]"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Home className="h-4 w-4" />
              Inicio / Hoy
            </span>
            {eventosPendientesCount > 0 && (
              <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[11px] font-medium text-amber-300">
                {eventosPendientesCount}
              </span>
            )}
          </Link>
          <Link
            href="/buscar"
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              isBuscar
                ? "bg-[#1A1F29] text-white"
                : "text-[#9CA3AF] hover:bg-[#151922] hover:text-[#E5E7EB]"
            }`}
          >
            <MessageSquareText className="h-4 w-4" />
            Buscar & Chat IA
          </Link>
          <Link
            href="/celular"
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              isCelular
                ? "bg-[#1A1F29] text-white"
                : "text-[#9CA3AF] hover:bg-[#151922] hover:text-[#E5E7EB]"
            }`}
          >
            <Smartphone className="h-4 w-4" />
            Celular / APK
          </Link>
        </nav>

        {/* Subjects List */}
        <div className="mt-6 flex-1 overflow-y-auto px-3">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Materias ({materias.length})
            </span>
            <button
              id="btn-new-materia-sidebar"
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-emerald-400 hover:bg-emerald-500/10"
            >
              <Plus className="h-3 w-3" />
              Nueva
            </button>
          </div>
          {materias.length === 0 ? (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="w-full rounded-lg border border-dashed border-[#2A303D] px-3 py-3 text-left text-xs text-[#6B7280] transition hover:border-emerald-500/40 hover:text-emerald-300"
            >
              Sin materias aún · Pulsa + Nueva
            </button>
          ) : (
            <div className="space-y-0.5">
              {materias.map((m) => {
                const active = pathname === `/materias/${m.id}`;
                return (
                  <Link
                    key={m.id}
                    href={`/materias/${m.id}`}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition ${
                      active
                        ? "bg-[#1A1F29] text-white"
                        : "text-[#9CA3AF] hover:bg-[#151922] hover:text-[#E5E7EB]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: m.color_hex }}
                      />
                      <span className="truncate">{m.nombre}</span>
                    </span>
                    <span className="ml-2 shrink-0 font-mono text-[10px] text-[#6B7280]">
                      {m.codigo}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Action */}
        <div className="border-t border-[#1E222D] p-3">
          <button
            id="btn-open-ingest-desktop"
            type="button"
            onClick={() => setIngestOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/12 px-3 py-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
          >
            <Upload className="h-3.5 w-3.5" />
            Importar Transcripción
          </button>
          <p className="mt-2 text-center text-[10px] text-[#6B7280]">
            Redmi Note 14 · Offline-first
          </p>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#1E222D] bg-[#0F1115]/95 px-4 py-3 backdrop-blur-md lg:hidden">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md border border-emerald-500/25 bg-emerald-500/12 text-emerald-400">
            <Mic className="h-3.5 w-3.5" />
          </div>
          <span className="text-sm font-semibold text-white">Softfonix</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/celular"
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium ${
              isCelular
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-[#222631] bg-[#14171D] text-[#D1D5DB]"
            }`}
          >
            <Smartphone className="h-3 w-3" />
            APK
          </Link>
          <span className="flex items-center gap-1 rounded-md border border-[#222631] bg-[#14171D] px-2 py-1 text-[10px] text-[#9CA3AF]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                mode === "supabase" ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {mode === "supabase" ? "Supabase" : "Local"}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="pb-24 lg:pl-64 lg:pb-12">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Subjects Drawer */}
      {mobileMateriasOpen && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/70 lg:hidden">
          <div className="w-full rounded-t-2xl border-t border-[#222631] bg-[#12151B] p-4 pb-24">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                Tus Materias ({materias.length})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMateriasOpen(false);
                    setCreateOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nueva
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMateriasOpen(false)}
                  className="rounded-lg p-1.5 text-[#9CA3AF] hover:bg-[#1E232E]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            {materias.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#9CA3AF]">
                Aún no has creado materias. Pulsa &ldquo;Nueva&rdquo; para agregar la primera.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {materias.map((m) => (
                  <Link
                    key={m.id}
                    href={`/materias/${m.id}`}
                    onClick={() => setMobileMateriasOpen(false)}
                    className="flex items-center justify-between rounded-lg border border-[#222631] bg-[#161A22] px-3 py-2.5 text-sm text-[#E5E7EB]"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: m.color_hex }}
                      />
                      <span className="truncate">{m.nombre}</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#6B7280]">{m.codigo}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-[#222631] bg-[#0F1115]/95 px-2 py-2 backdrop-blur-md lg:hidden"
      >
        <Link
          href="/"
          className={`flex flex-col items-center gap-1 rounded-lg py-1 text-[11px] font-medium ${
            isHome ? "text-emerald-400" : "text-[#9CA3AF]"
          }`}
        >
          <Home className="h-4 w-4" />
          <span>Hoy</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMateriasOpen((v) => !v)}
          className={`flex flex-col items-center gap-1 rounded-lg py-1 text-[11px] font-medium ${
            pathname.startsWith("/materias") || mobileMateriasOpen
              ? "text-emerald-400"
              : "text-[#9CA3AF]"
          }`}
        >
          <BookOpen className="h-4 w-4" />
          <span>Materias</span>
        </button>
        <Link
          href="/buscar"
          className={`flex flex-col items-center gap-1 rounded-lg py-1 text-[11px] font-medium ${
            isBuscar ? "text-emerald-400" : "text-[#9CA3AF]"
          }`}
        >
          <MessageSquareText className="h-4 w-4" />
          <span>Chat IA</span>
        </Link>
        <button
          id="btn-open-ingest-mobile"
          type="button"
          onClick={() => setIngestOpen(true)}
          className="flex flex-col items-center gap-1 rounded-lg py-1 text-[11px] font-medium text-[#9CA3AF] hover:text-emerald-300"
        >
          <Upload className="h-4 w-4" />
          <span>Importar</span>
        </button>
      </nav>

      <IngestSimulatorModal
        open={ingestOpen}
        onClose={() => setIngestOpen(false)}
        materias={materias}
      />
      <CreateMateriaModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
}

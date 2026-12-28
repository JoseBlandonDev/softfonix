import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "AulaGranola — Notas Híbridas y Conocimiento Universitario",
    template: "%s | AulaGranola",
  },
  description:
    "Panel productivo estilo Granola AI para grabaciones locales (whisper.cpp), notas ancla en vivo, resúmenes con Gemini Flash-Lite, chat con citas y aprobación de eventos hacia Google Calendar.",
};

export const viewport: Viewport = {
  themeColor: "#0A0B0D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="font-sans antialiased bg-[#0A0B0D] text-[#F3F4F6] selection:bg-emerald-500/25 selection:text-emerald-100">
        {children}
      </body>
    </html>
  );
}

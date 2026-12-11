import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/fraunces/wght-italic.css";
import "@fontsource-variable/manrope";
import "./globals.css";
import { SyncProvider } from "@/components/SyncProvider";

export const metadata: Metadata = {
  title: "EngMan — Kendi alanında İngilizce",
  description: "İlgi alanına göre seçilen kelimelerle, her gün kısa ve akıllı tekrarlarla İngilizce öğren.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#f6f2ea",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body className="min-h-dvh">
        <SyncProvider />
        {children}
      </body>
    </html>
  );
}

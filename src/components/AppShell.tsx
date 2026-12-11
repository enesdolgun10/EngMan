"use client";

import clsx from "clsx";
import { BarChart3, BookOpen, Home, Settings, Zap } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { SyncBadge } from "@/components/Account";
import { useHydrated, useStore } from "@/lib/store";
import { currentStreak } from "@/lib/stats";

const NAV = [
  { href: "/bugun", label: "Bugün", icon: Home },
  { href: "/calis", label: "Çalış", icon: Zap },
  { href: "/kelimeler", label: "Kelimeler", icon: BookOpen },
  { href: "/istatistik", label: "İstatistik", icon: BarChart3 },
  { href: "/ayarlar", label: "Ayarlar", icon: Settings },
];

/** Logo: fosforlu izle işaretlenmiş bir kelime. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={clsx("font-display text-2xl font-extrabold leading-none", className)}>
      <span className="marker">EngMan</span>
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const hydrated = useHydrated();
  const profile = useStore((s) => s.profile);
  const daily = useStore((s) => s.daily);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (hydrated && !profile) router.replace("/baslangic");
  }, [hydrated, profile, router]);

  if (!hydrated || !profile) {
    return <div className="grid min-h-dvh place-items-center text-muted">Yükleniyor…</div>;
  }

  const streak = currentStreak(daily);
  const focus = pathname.startsWith("/calis");

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl">
      {/* Masaüstü yan menü */}
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-line px-5 py-7 md:flex">
        <Link href="/bugun" className="mb-10 self-start">
          <Logo />
        </Link>
        <nav className="-mx-2 flex flex-col gap-0.5">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "flex items-center gap-3 rounded-md px-2 py-2 transition-colors",
                  active ? "bg-accent-soft font-semibold text-accent" : "text-muted hover:text-ink",
                )}
              >
                <Icon size={18} strokeWidth={active ? 2.25 : 1.75} /> {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto text-sm">
          <div className="font-semibold">{profile.name}</div>
          <div className="text-muted">{profile.level} seviyesi</div>
          <div className="text-muted">{streak > 0 ? `${streak} günlük seri` : "Seri henüz başlamadı"}</div>
          <SyncBadge />
        </div>
      </aside>

      <main className={clsx("min-w-0 flex-1 px-4 pt-6 md:px-10 md:pb-10", focus ? "pb-6" : "pb-28")}>{children}</main>

      {/* Mobil alt menü (ileride mobil uygulamayla aynı yapı) */}
      {!focus && (
        <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={clsx(
                "flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px]",
                pathname.startsWith(href) ? "font-semibold text-accent" : "text-muted",
              )}
            >
              <Icon size={20} />
              {label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

"use client";

import clsx from "clsx";
import { BarChart3, BookOpen, Home, Settings, Zap } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { SyncBadge } from "@/components/Account";
import { WeekDots } from "@/components/charts";
import { Avatar } from "@/components/ui";
import { useNow } from "@/lib/use-now";
import { useUserPool } from "@/lib/pool";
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
  const poolReady = useUserPool(hydrated);
  const profile = useStore((s) => s.profile);
  const daily = useStore((s) => s.daily);
  const pathname = usePathname();
  const router = useRouter();
  const now = useNow();

  useEffect(() => {
    if (hydrated && !profile) router.replace("/baslangic");
  }, [hydrated, profile, router]);

  if (!hydrated || !profile || !poolReady) {
    return <div className="grid min-h-dvh place-items-center text-muted">Yükleniyor…</div>;
  }

  const streak = currentStreak(daily);
  const focus = pathname.startsWith("/calis");

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1400px]">
      {/* Masaüstü yan menü */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 p-4 md:flex">
        <div className="flex h-full flex-col rounded-2xl border border-line/70 bg-card p-4 shadow-panel">
          <Link href="/bugun" className="mb-8 self-start px-2 pt-1">
            <Logo />
          </Link>
          <nav className="flex flex-col gap-0.5">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors",
                    active ? "bg-night font-semibold text-white" : "text-muted hover:bg-sunk hover:text-ink",
                  )}
                >
                  <Icon size={18} strokeWidth={active ? 2.25 : 1.75} className={active ? "text-marker" : undefined} /> {label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto space-y-4">
            <div className="rounded-xl bg-sunk p-3.5">
              <div className="mb-3 flex items-baseline justify-between">
                <span className="text-sm font-semibold">Bu hafta</span>
                <span className="text-xs text-muted">{streak > 0 ? `${streak} günlük seri` : "Seri yok"}</span>
              </div>
              <WeekDots daily={daily} now={now} />
            </div>
            <div className="flex items-center gap-3 px-1">
              <Avatar name={profile.name} />
              <div className="min-w-0 text-sm">
                <div className="truncate font-semibold">{profile.name}</div>
                <div className="text-xs text-muted">{profile.level} seviyesi</div>
              </div>
            </div>
            <div className="px-1">
              <SyncBadge />
            </div>
          </div>
        </div>
      </aside>

      <main className={clsx("min-w-0 flex-1 px-4 pt-6 md:px-8 md:pt-8 md:pb-10", focus ? "pb-6" : "pb-28")}>{children}</main>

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

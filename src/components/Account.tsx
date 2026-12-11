"use client";

import { Cloud, CloudOff, Loader2, LogOut, RefreshCw, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { signOut, syncNow, useSync } from "@/lib/sync";
import { useNow } from "@/lib/use-now";

function ago(ts: number | null, now: number) {
  if (!ts) return "henüz eşitlenmedi";
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return "az önce eşitlendi";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} dk önce eşitlendi`;
  return `${Math.round(m / 60)} sa önce eşitlendi`;
}

/** Yan menü için küçük durum satırı. */
export function SyncBadge() {
  const status = useAuth((s) => s.status);
  const sync = useSync();
  if (status === "disabled" || status === "loading") return null;
  if (status === "guest") {
    return (
      <Link href="/giris" className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <CloudOff size={13} /> Misafir · kaydetmek için giriş yap
      </Link>
    );
  }
  return (
    <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">
      {sync.status === "syncing" ? (
        <>
          <Loader2 size={13} className="animate-spin" /> Eşitleniyor…
        </>
      ) : sync.status === "error" ? (
        <span className="text-bad">⚠ Eşitlenemedi</span>
      ) : sync.status === "offline" ? (
        <>
          <CloudOff size={13} /> Çevrimdışı
        </>
      ) : (
        <>
          <Cloud size={13} /> Bulutta kayıtlı
        </>
      )}
    </div>
  );
}

/** Mobilde Bugün sayfasının üstünde: misafir uyarısı. */
export function GuestBanner() {
  const status = useAuth((s) => s.status);
  if (status !== "guest") return null;
  return (
    <Link
      href="/giris"
      className="mb-4 flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent-soft p-3.5 text-sm md:hidden"
    >
      <CloudOff size={18} className="shrink-0 text-accent" />
      <span>
        İlerlemen sadece bu cihazda. <b className="text-accent">Kaybolmaması için hesap oluştur →</b>
      </span>
    </Link>
  );
}

/** Ayarlar sayfasındaki hesap kartı. */
export function AccountCard() {
  const status = useAuth((s) => s.status);
  const user = useAuth((s) => s.user);
  const sync = useSync();
  const router = useRouter();
  const now = useNow();
  const [leaving, setLeaving] = useState(false);

  if (status === "disabled" || status === "loading") return null;

  if (status === "guest") {
    return (
      <Card className="border-accent/30 bg-accent-soft/50">
        <h3 className="flex items-center gap-2 font-bold">
          <CloudOff size={18} className="text-accent" /> Misafir modundasın
        </h3>
        <p className="mt-1 text-sm text-muted">
          İlerlemen sadece bu tarayıcıda duruyor. Hesap oluşturursan buluta kaydedilir; başka cihazdan girince kaldığın
          yerden devam edersin. Şu ana kadarki çalışman da hesabına aktarılır.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href="/giris"
            className="inline-flex h-11 items-center rounded-xl bg-ink px-5 font-semibold text-paper hover:bg-ink/85"
          >
            Giriş yap / Kayıt ol
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <h3 className="flex items-center gap-2 font-bold">
        <UserRound size={18} /> Hesap
      </h3>
      <p className="mt-1 text-sm text-muted">{user?.email}</p>
      <div className="mt-3 flex items-center gap-2 text-sm">
        {sync.status === "syncing" ? (
          <>
            <Loader2 size={15} className="animate-spin text-muted" /> Eşitleniyor…
          </>
        ) : sync.status === "error" ? (
          <span className="text-bad">⚠ Eşitlenemedi: {sync.error}</span>
        ) : sync.status === "offline" ? (
          <>
            <CloudOff size={15} className="text-muted" /> Çevrimdışısın; değişiklikler internet gelince gönderilecek.
          </>
        ) : (
          <>
            <Cloud size={15} className="text-good" /> Bulutta kayıtlı · {ago(sync.lastSyncedAt, now)}
          </>
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => void syncNow()} disabled={sync.status === "syncing"}>
          <RefreshCw size={16} /> Şimdi eşitle
        </Button>
        <Button
          variant="ghost"
          disabled={leaving}
          onClick={async () => {
            if (!confirm("Çıkış yapılsın mı? İlerlemen hesabında kalır; bu cihazdan silinir.")) return;
            setLeaving(true);
            await signOut();
            router.replace("/");
          }}
        >
          {leaving ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />} Çıkış yap
        </Button>
      </div>
    </Card>
  );
}

"use client";

import clsx from "clsx";
import { Download, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { CATEGORIES } from "@/core/data/categories";
import { poolInfo } from "@/core/engine";
import { LEVELS } from "@/core/types";
import { AccountCard } from "@/components/Account";
import { Button, Card, PageTitle } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { deleteCloudData } from "@/lib/sync";
import { usePoolVersion } from "@/lib/pool";
import { useStore } from "@/lib/store";

export default function SettingsPage() {
  const profile = useStore((s) => s.profile)!;
  const progress = useStore((s) => s.progress);
  const update = useStore((s) => s.updateProfile);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const signedIn = useAuth((s) => s.status === "signedIn");
  usePoolVersion();
  const info = poolInfo(profile, progress);

  const toggleInterest = (id: string) => {
    const cur = profile.interests;
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    if (next.length === 0) return;
    update({ interests: next });
  };

  const exportData = () => {
    const { profile, progress, logs, daily } = useStore.getState();
    const blob = new Blob([JSON.stringify({ app: "engman", version: 1, profile, progress, logs, daily }, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `engman-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importData = async (file: File) => {
    try {
      useStore.getState().importData(await file.text());
      alert("Yedek yüklendi.");
    } catch (e) {
      alert((e as Error).message);
    }
  };

  return (
    <div className="pop-in max-w-3xl">
      <PageTitle title="Ayarlar" subtitle="Değişiklikler bugünün henüz başlanmamış kelimelerine hemen yansır." />

      <div className="space-y-4">
        <AccountCard />

        <Card>
          <h3 className="font-bold">Profil</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm text-muted">Ad</span>
              <input
                value={profile.name}
                onChange={(e) => update({ name: e.target.value })}
                className="mt-1 h-11 w-full rounded-lg border border-line bg-paper px-3 outline-none focus:border-accent"
              />
            </label>
            <div>
              <span className="text-sm text-muted">Seviye</span>
              <div className="mt-1 flex gap-1">
                {LEVELS.map((l) => (
                  <button
                    key={l}
                    onClick={() => update({ level: l })}
                    className={clsx(
                      "h-11 flex-1 rounded-lg border text-sm font-semibold",
                      profile.level === l ? "border-accent bg-accent-soft text-accent" : "border-line",
                    )}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <h3 className="font-bold">İlgi alanları</h3>
          <p className="text-sm text-muted">
            Alanlarında {info.interestRemaining} / alan dışında {info.otherRemaining} öğrenilmemiş kelime kaldı.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {CATEGORIES.map((c) => {
              const on = profile.interests.includes(c.id);
              return (
                <button
                  key={c.id}
                  onClick={() => toggleInterest(c.id)}
                  className={clsx(
                    "rounded-full border px-3.5 py-2 text-sm font-semibold transition",
                    on ? "border-accent bg-accent-soft text-accent" : "border-line bg-paper hover:border-accent/50",
                  )}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          <div className="mt-6">
            <div className="mb-2 flex justify-between font-semibold">
              <span>İlgi alanı oranı</span>
              <span className="text-accent">%{Math.round(profile.interestRatio * 100)}</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={1}
              step={0.1}
              value={profile.interestRatio}
              onChange={(e) => update({ interestRatio: Number(e.target.value) })}
              className="w-full accent-[var(--color-accent)]"
            />
            <p className="mt-1 text-sm text-muted">
              Yeni kelimelerin %{Math.round(profile.interestRatio * 100)}&apos;i alanlarından, kalanı genel İngilizce ve diğer alanlardan.
            </p>
          </div>
        </Card>

        <Card>
          <h3 className="font-bold">Günlük tempo</h3>
          <div className="mt-4 grid gap-6 sm:grid-cols-2">
            <div>
              <div className="mb-2 text-sm text-muted">Günlük yeni kelime</div>
              <div className="grid grid-cols-4 gap-1.5">
                {[5, 10, 15, 20].map((n) => (
                  <button
                    key={n}
                    onClick={() => update({ dailyNewWords: n })}
                    className={clsx(
                      "h-11 rounded-lg border font-semibold",
                      profile.dailyNewWords === n ? "border-accent bg-accent-soft text-accent" : "border-line",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 text-sm text-muted">Günlük en fazla tekrar</div>
              <div className="grid grid-cols-4 gap-1.5">
                {[30, 60, 100, 200].map((n) => (
                  <button
                    key={n}
                    onClick={() => update({ dailyReviewLimit: n })}
                    className={clsx(
                      "h-11 rounded-lg border font-semibold",
                      profile.dailyReviewLimit === n ? "border-accent bg-accent-soft text-accent" : "border-line",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <p className="mt-3 text-sm text-muted">
            Tekrarlar birikirse yeni kelime sayısı otomatik olarak azaltılır; önce eskileri pekiştirirsin.
          </p>
        </Card>

        <Card>
          <h3 className="font-bold">Veriler</h3>
          <p className="text-sm text-muted">
            {signedIn
              ? "İlerlemen hesabında (bulutta) saklanır. İstersen ayrıca bir yedek dosyası indirebilirsin."
              : "İlerlemen bu tarayıcıda saklanır. Başka cihaza taşımak için yedek al ya da hesap oluştur."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={exportData}>
              <Download size={17} /> Yedeği indir
            </Button>
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload size={17} /> Yedek yükle
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])}
            />
            <Button
              variant="ghost"
              className="text-bad hover:text-bad"
              onClick={async () => {
                const msg = signedIn
                  ? "Tüm ilerleme bu cihazdan VE hesabından (buluttan) silinecek. Bu işlem geri alınamaz. Emin misin?"
                  : "Tüm ilerleme silinecek ve bu işlem geri alınamaz. Emin misin?";
                if (!confirm(msg)) return;
                if (signedIn) {
                  try {
                    await deleteCloudData();
                  } catch (e) {
                    alert(`Buluttaki veri silinemedi: ${(e as Error).message}`);
                    return;
                  }
                }
                useStore.getState().resetAll();
                router.replace("/baslangic");
              }}
            >
              Her şeyi sıfırla
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

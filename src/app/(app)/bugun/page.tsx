"use client";

import { ArrowRight, Flame, Sparkles, Target } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { getCategory } from "@/core/data/categories";
import { DAY, dayKey, getWord, startOfDay, statusOf } from "@/core/engine";
import { GuestBanner } from "@/components/Account";
import { Card, MasteryBar, PageTitle, Pill } from "@/components/ui";
import { todayQueue } from "@/lib/session";
import { currentStreak } from "@/lib/stats";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/use-now";

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return "İyi geceler";
  if (h < 12) return "Günaydın";
  if (h < 18) return "İyi günler";
  return "İyi akşamlar";
}

export default function Today() {
  const profile = useStore((s) => s.profile)!;
  const progress = useStore((s) => s.progress);
  const daily = useStore((s) => s.daily);
  const plan = useStore((s) => s.plan);
  const ensureTodayPlan = useStore((s) => s.ensureTodayPlan);

  useEffect(() => {
    ensureTodayPlan();
  }, [ensureTodayPlan]);

  const now = useNow();
  const planIds = plan && plan.date === dayKey(now) ? plan.newWordIds : [];
  const { reviewIds, newIds } = todayQueue(profile, progress, planIds, now);
  const today = daily[dayKey(now)];
  const streak = currentStreak(daily);
  const total = reviewIds.length + newIds.length;

  const counts = useMemo(() => {
    const c = { learning: 0, reviewing: 0, mastered: 0 };
    for (const p of Object.values(progress)) {
      if (p.suspended) continue;
      const s = statusOf(p);
      if (s !== "new") c[s]++;
    }
    return c;
  }, [progress]);

  const forecast = useMemo(() => {
    const start = startOfDay(now);
    return Array.from({ length: 7 }, (_, i) => {
      const from = start + i * DAY;
      const to = from + DAY;
      const n = Object.values(progress).filter(
        (p) => !p.suspended && (i === 0 ? p.due < to : p.due >= from && p.due < to),
      ).length;
      const label = i === 0 ? "Bugün" : new Date(from).toLocaleDateString("tr-TR", { weekday: "short" });
      return { label, n };
    });
  }, [progress, now]);
  const maxF = Math.max(1, ...forecast.map((f) => f.n));

  const interestNew = newIds.filter((id) => profile.interests.includes(getWord(id)?.category ?? "")).length;

  return (
    <div className="pop-in">
      <GuestBanner />
      <PageTitle title={`${greeting()}, ${profile.name}`} subtitle="Bugünkü turun hazır." />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="relative overflow-hidden !bg-ink p-6 text-paper lg:col-span-2">
          <div className="text-sm font-semibold uppercase tracking-widest text-paper/60">Bugünkü tur</div>
          {total > 0 ? (
            <>
              <div className="mt-3 font-display text-5xl font-semibold">{total} kelime</div>
              <div className="mt-2 text-paper/70">
                {reviewIds.length} tekrar · {newIds.length} yeni
                {newIds.length > 0 && (
                  <>
                    {" "}
                    ({interestNew} ilgi alanından, {newIds.length - interestNew} alan dışından)
                  </>
                )}
              </div>
              <Link
                href="/calis"
                className="mt-6 inline-flex h-12 items-center gap-2 rounded-xl bg-accent px-6 font-semibold text-white hover:bg-accent/90"
              >
                Başla <ArrowRight size={18} />
              </Link>
            </>
          ) : (
            <>
              <div className="mt-3 font-display text-4xl font-semibold">Bugünlük tamam! 🎉</div>
              <div className="mt-2 text-paper/70">Yarın yeni kelimeler ve tekrarlar seni bekliyor.</div>
              <Link
                href="/calis?mod=ekstra"
                className="mt-6 inline-flex h-12 items-center gap-2 rounded-xl border border-paper/30 px-6 font-semibold hover:bg-paper/10"
              >
                Ekstra pratik yap <Sparkles size={18} />
              </Link>
            </>
          )}
        </Card>

        <div className="grid gap-4">
          <Card className="flex items-center gap-4">
            <div className="grid size-12 place-items-center rounded-xl bg-accent-soft text-accent">
              <Flame />
            </div>
            <div>
              <div className="font-display text-2xl font-semibold">{streak} gün</div>
              <div className="text-sm text-muted">Çalışma serisi</div>
            </div>
          </Card>
          <Card className="flex items-center gap-4">
            <div className="grid size-12 place-items-center rounded-xl bg-good-soft text-good">
              <Target />
            </div>
            <div>
              <div className="font-display text-2xl font-semibold">
                {today?.answered ?? 0} <span className="text-base text-muted">cevap</span>
              </div>
              <div className="text-sm text-muted">
                Bugün · %{today?.answered ? Math.round((today.correct / today.answered) * 100) : 0} doğru ·{" "}
                {today?.xp ?? 0} XP
              </div>
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <h3 className="font-bold">Kelime dağarcığın</h3>
          <div className="mt-4 space-y-3">
            {[
              { k: "Öğreniliyor", v: counts.learning, c: "bg-accent" },
              { k: "Pekiştiriliyor", v: counts.reviewing, c: "bg-warn" },
              { k: "Öğrenildi", v: counts.mastered, c: "bg-good" },
            ].map((r) => (
              <div key={r.k} className="flex items-center gap-3">
                <span className={`size-2.5 rounded-full ${r.c}`} />
                <span className="flex-1 text-muted">{r.k}</span>
                <span className="font-semibold">{r.v}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h3 className="font-bold">Önümüzdeki 7 gün</h3>
          <p className="text-sm text-muted">Tekrar edilecek kelime sayısı</p>
          <div className="mt-4 flex h-28 items-end gap-2">
            {forecast.map((f, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-xs font-semibold">{f.n || ""}</span>
                <div
                  className={i === 0 ? "w-full rounded-md bg-accent" : "w-full rounded-md bg-ink/15"}
                  style={{ height: `${Math.max(4, (f.n / maxF) * 80)}px` }}
                />
                <span className="text-[11px] text-muted">{f.label}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h3 className="font-bold">Bugünün yeni kelimeleri</h3>
          <div className="mt-3 space-y-2.5">
            {planIds.length === 0 && <p className="text-sm text-muted">Bugün yeni kelime planlanmadı.</p>}
            {planIds.slice(0, 6).map((id) => {
              const w = getWord(id);
              if (!w) return null;
              const p = progress[id];
              return (
                <div key={id} className="flex items-center gap-2">
                  <span className="text-lg">{getCategory(w.category).emoji}</span>
                  {/* Henüz görülmemiş kelimeler sürpriz kalsın diye bulanık */}
                  <span className={p ? "font-semibold" : "select-none font-semibold blur-[5px]"}>{w.word}</span>
                  <span className="ml-auto w-16">
                    <MasteryBar value={p?.mastery ?? 0} />
                  </span>
                </div>
              );
            })}
            {planIds.length > 6 && <Pill>+{planIds.length - 6} kelime daha</Pill>}
          </div>
        </Card>
      </div>
    </div>
  );
}

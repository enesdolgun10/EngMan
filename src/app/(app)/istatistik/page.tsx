"use client";

import { useMemo } from "react";
import { ALL_CATEGORIES } from "@/core/data/categories";
import { DAY, dayKey, getWord, startOfDay, statusOf } from "@/core/engine";
import { Card, MasteryBar, PageTitle } from "@/components/ui";
import { currentStreak, longestStreak } from "@/lib/stats";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/use-now";

export default function StatsPage() {
  const progress = useStore((s) => s.progress);
  const daily = useStore((s) => s.daily);
  const logs = useStore((s) => s.logs);
  const profile = useStore((s) => s.profile)!;
  const now = useNow();

  const data = useMemo(() => {
    const all = Object.values(progress).filter((p) => !p.suspended);
    const totalXp = Object.values(daily).reduce((s, d) => s + d.xp, 0);
    const answered = Object.values(daily).reduce((s, d) => s + d.answered, 0);
    const correct = Object.values(daily).reduce((s, d) => s + d.correct, 0);
    const mastered = all.filter((p) => statusOf(p) === "mastered").length;

    const start = startOfDay(now);
    const last14 = Array.from({ length: 14 }, (_, i) => {
      const t = start - (13 - i) * DAY;
      const d = daily[dayKey(t)];
      return {
        label: new Date(t).toLocaleDateString("tr-TR", { day: "numeric", month: "short" }),
        answered: d?.answered ?? 0,
        acc: d?.answered ? d.correct / d.answered : 0,
      };
    });

    const byCat = ALL_CATEGORIES.map((c) => {
      const ps = all.filter((p) => getWord(p.wordId)?.category === c.id);
      const avg = ps.length ? ps.reduce((s, p) => s + p.mastery, 0) / ps.length : 0;
      const ls = logs.filter((l) => getWord(l.wordId)?.category === c.id);
      const acc = ls.length ? ls.filter((l) => l.outcome !== "wrong").length / ls.length : null;
      return { c, n: ps.length, avg, acc };
    })
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n);

    const hardest = all
      .filter((p) => p.wrong > 0)
      .sort((a, b) => b.wrong / (b.correct + b.wrong) - a.wrong / (a.correct + a.wrong) || b.wrong - a.wrong)
      .slice(0, 8);

    // Skor dağılımı (10'luk dilimler)
    const buckets = Array.from({ length: 10 }, (_, i) => all.filter((p) => Math.min(9, Math.floor(p.mastery / 10)) === i).length);

    return { all, totalXp, answered, correct, mastered, last14, byCat, hardest, buckets };
  }, [progress, daily, logs, now]);

  const maxDay = Math.max(1, ...data.last14.map((d) => d.answered));
  const maxB = Math.max(1, ...data.buckets);

  return (
    <div className="pop-in">
      <PageTitle title="İstatistik" subtitle="İlerlemen, alanların ve zorlandığın kelimeler." />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { k: "Toplam kelime", v: data.all.length },
          { k: "Öğrenilen", v: data.mastered },
          { k: "Seri (en uzun)", v: `${currentStreak(daily)} (${longestStreak(daily)})` },
          { k: "Toplam XP", v: data.totalXp },
        ].map((s) => (
          <Card key={s.k}>
            <div className="font-display text-3xl font-semibold">{s.v}</div>
            <div className="text-sm text-muted">{s.k}</div>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="font-bold">Son 14 gün</h3>
          <p className="text-sm text-muted">
            Cevap sayısı · genel doğruluk %{data.answered ? Math.round((data.correct / data.answered) * 100) : 0}
          </p>
          <div className="mt-4 flex h-36 items-end gap-1.5">
            {data.last14.map((d, i) => (
              <div key={i} className="group relative flex flex-1 flex-col items-center gap-1">
                <div
                  className="w-full rounded-md bg-ink/80 transition group-hover:bg-accent"
                  style={{ height: `${Math.max(3, (d.answered / maxDay) * 110)}px`, opacity: d.answered ? 1 : 0.15 }}
                />
                <span className="pointer-events-none absolute -top-6 hidden whitespace-nowrap rounded bg-ink px-1.5 py-0.5 text-[11px] text-paper group-hover:block">
                  {d.label}: {d.answered} · %{Math.round(d.acc * 100)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-muted">
            <span>{data.last14[0].label}</span>
            <span>Bugün</span>
          </div>
        </Card>

        <Card>
          <h3 className="font-bold">Skor dağılımı</h3>
          <p className="text-sm text-muted">Kelimelerin doğru bilme skorlarına göre</p>
          <div className="mt-4 flex h-36 items-end gap-1.5">
            {data.buckets.map((n, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[11px] font-semibold">{n || ""}</span>
                <div
                  className="w-full rounded-md"
                  style={{
                    height: `${Math.max(3, (n / maxB) * 100)}px`,
                    background: i >= 8 ? "var(--color-good)" : i >= 4 ? "var(--color-warn)" : "var(--color-accent)",
                    opacity: n ? 1 : 0.2,
                  }}
                />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-muted">
            <span>0</span>
            <span>50</span>
            <span>100</span>
          </div>
        </Card>

        <Card>
          <h3 className="font-bold">Alanlara göre</h3>
          <div className="mt-4 space-y-3.5">
            {data.byCat.length === 0 && <p className="text-sm text-muted">Henüz veri yok.</p>}
            {data.byCat.map(({ c, n, avg, acc }) => (
              <div key={c.id}>
                <div className="mb-1 flex items-center gap-2 text-sm">
                  <span>{c.emoji}</span>
                  <span className="flex-1 font-semibold">
                    {c.label}
                    {profile.interests.includes(c.id) && <span className="ml-1.5 text-xs font-normal text-accent">ilgi alanı</span>}
                  </span>
                  <span className="text-muted">
                    {n} kelime{acc !== null && ` · %${Math.round(acc * 100)} doğru`}
                  </span>
                </div>
                <MasteryBar value={avg} />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h3 className="font-bold">En çok zorlandıkların</h3>
          <div className="mt-3 divide-y divide-line">
            {data.hardest.length === 0 && <p className="text-sm text-muted">Henüz yanlış cevap yok. Harika!</p>}
            {data.hardest.map((p) => {
              const w = getWord(p.wordId);
              if (!w) return null;
              return (
                <div key={p.wordId} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{w.word}</div>
                    <div className="truncate text-sm text-muted">{w.tr}</div>
                  </div>
                  <span className="text-sm text-bad">{p.wrong} yanlış</span>
                  <span className="text-sm text-good">{p.correct} doğru</span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}

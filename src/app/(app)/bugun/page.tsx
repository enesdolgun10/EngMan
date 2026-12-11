"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { getCategory } from "@/core/data/categories";
import { DAY, dayKey, getWord, startOfDay, statusOf } from "@/core/engine";
import { GuestBanner } from "@/components/Account";
import { buttonClass, MasteryBar, masteryColor } from "@/components/ui";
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
  const accuracy = today?.answered ? Math.round((today.correct / today.answered) * 100) : null;
  const list = [...reviewIds.map((id) => ({ id, isNew: false })), ...newIds.map((id) => ({ id, isNew: true }))];
  const shown = list.slice(0, 12);

  return (
    <div className="pop-in">
      <GuestBanner />
      <p className="text-muted">
        {greeting()}, {profile.name}
      </p>

      <div className="mt-2 grid gap-12 lg:grid-cols-[minmax(0,1fr)_260px]">
        <section>
          {total > 0 ? (
            <>
              <h1 className="font-display text-4xl font-extrabold md:text-5xl">Bugün {total} kelime</h1>
              <p className="mt-3 max-w-prose text-muted">
                {reviewIds.length > 0 && `${reviewIds.length} kelimenin tekrar zamanı geldi. `}
                {newIds.length > 0 &&
                  `${newIds.length} yeni kelime var: ${interestNew} tanesi senin alanlarından, ${newIds.length - interestNew} tanesi alan dışından.`}
              </p>
              <Link href="/calis" className={clsx(buttonClass("primary", "lg"), "mt-6 w-full sm:w-auto")}>
                Çalışmaya başla
              </Link>

              <ul className="mt-10 border-t border-line">
                {shown.map(({ id, isNew }) => {
                  const w = getWord(id);
                  if (!w) return null;
                  const p = progress[id];
                  return (
                    <li key={id} className="flex items-center gap-4 border-b border-line py-3">
                      {/* Henüz görülmemiş yeni kelimeler sürpriz kalsın diye bulanık */}
                      <span className={isNew && !p ? "select-none text-lg font-semibold blur-[6px]" : "text-lg font-semibold"} aria-hidden={isNew && !p}>
                        {w.word}
                      </span>
                      <span className="text-sm text-muted">{getCategory(w.category).label}</span>
                      <span className="ml-auto flex items-center gap-3">
                        {isNew ? (
                          <span className="text-sm font-semibold text-accent">yeni</span>
                        ) : (
                          <span className="w-20">
                            <MasteryBar value={p?.mastery ?? 0} />
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {list.length > shown.length && <p className="mt-3 text-sm text-muted">ve {list.length - shown.length} kelime daha</p>}

            </>
          ) : (
            <>
              <h1 className="font-display text-4xl font-extrabold md:text-5xl">Bugünlük bitti</h1>
              <p className="mt-3 max-w-prose text-muted">
                Bugünün tekrarlarını ve yeni kelimelerini tamamladın. Yarın sıradakiler hazır olacak. İstersen en zayıf kelimelerinle
                ek pratik yapabilirsin.
              </p>
              <Link href="/calis?mod=ekstra" className={clsx(buttonClass("secondary", "lg"), "mt-8")}>
                Zayıf kelimelerle pratik yap
              </Link>
            </>
          )}
        </section>

        <aside className="space-y-10">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-1">
            <div>
              <dt className="text-sm text-muted">Seri</dt>
              <dd className="font-display text-2xl font-extrabold tnum">{streak} gün</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Bugün cevapladığın</dt>
              <dd className="font-display text-2xl font-extrabold tnum">
                {today?.answered ?? 0}
                {accuracy !== null && <span className="ml-2 text-base font-semibold text-muted">%{accuracy} doğru</span>}
              </dd>
            </div>
          </dl>

          <div>
            <h2 className="font-semibold">Kelime dağarcığın</h2>
            <dl className="mt-3 space-y-2 text-sm">
              {[
                { k: "Öğreniliyor", v: counts.learning, m: 1 },
                { k: "Pekiştiriliyor", v: counts.reviewing, m: 40 },
                { k: "Öğrenildi", v: counts.mastered, m: 85 },
              ].map((r) => (
                <div key={r.k} className="flex items-center gap-3">
                  <span className="size-2.5 rounded-full" style={{ background: masteryColor(r.m) }} />
                  <dt className="flex-1 text-muted">{r.k}</dt>
                  <dd className="font-semibold tnum">{r.v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div>
            <h2 className="font-semibold">Önümüzdeki 7 günün tekrarları</h2>
            <div className="mt-4 flex h-24 items-end gap-1.5">
              {forecast.map((f, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-xs font-semibold tnum">{f.n || ""}</span>
                  <div
                    className={i === 0 ? "w-full rounded-sm bg-accent" : "w-full rounded-sm bg-accent/20"}
                    style={{ height: `${Math.max(3, (f.n / maxF) * 64)}px` }}
                  />
                  <span className="text-[11px] text-muted">{f.label}</span>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

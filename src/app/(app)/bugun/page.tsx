"use client";

import clsx from "clsx";
import { Volume2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { WORDS } from "@/core/data/words";
import { getCategory } from "@/core/data/categories";
import { DAY, dayKey, getWord, startOfDay, statusOf } from "@/core/engine";
import { GuestBanner } from "@/components/Account";
import { ActivityCalendar } from "@/components/charts";
import { MasteryBar, masteryColor, Panel, Ring } from "@/components/ui";
import { Highlight, WordMeta } from "@/components/word";
import { todayQueue } from "@/lib/session";
import { speak } from "@/lib/speech";
import { currentStreak, longestStreak, relativeDue } from "@/lib/stats";
import { usePoolVersion } from "@/lib/pool";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/use-now";

function greeting(now: number) {
  const h = new Date(now).getHours();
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
  const streak = currentStreak(daily, now);
  const total = reviewIds.length + newIds.length;
  const answered = today?.answered ?? 0;
  const accuracy = answered ? Math.round(((today?.correct ?? 0) / answered) * 100) : null;
  const interestNew = newIds.filter((id) => profile.interests.includes(getWord(id)?.category ?? "")).length;

  const pool = usePoolVersion();
  const stats = useMemo(() => {
    void pool; // havuz büyüyünce yeniden hesapla
    const active = Object.values(progress).filter((p) => !p.suspended);
    const counts = { learning: 0, reviewing: 0, mastered: 0 };
    for (const p of active) {
      const s = statusOf(p);
      if (s !== "new") counts[s]++;
    }

    // Alan bazında: tanışılan / toplam, öğrenilen
    const fields = [...profile.interests, "other"].map((id) => {
      const words = WORDS.filter((w) => (id === "other" ? !profile.interests.includes(w.category) : w.category === id));
      let met = 0;
      let mastered = 0;
      for (const w of words) {
        const p = progress[w.id];
        if (!p || p.suspended) continue;
        met++;
        if (statusOf(p) === "mastered") mastered++;
      }
      return {
        id,
        label: id === "other" ? "Alan dışı" : getCategory(id).label,
        total: words.length,
        met,
        mastered,
        left: words.length - met,
      };
    });

    // Öne çıkan kelime: vadesi gelmiş en zayıf tekrar, yoksa en son tanışılan kelime
    const due = active.filter((p) => p.due <= now && p.lastReviewedAt).sort((a, b) => a.mastery - b.mastery)[0];
    const recent = [...active].sort((a, b) => b.introducedAt - a.introducedAt)[0];
    const featured = due ? { p: due, kind: "Tekrar zamanı gelen" } : recent ? { p: recent, kind: "En son öğrendiğin" } : null;

    const start = startOfDay(now);
    const forecast = Array.from({ length: 7 }, (_, i) => {
      const from = start + i * DAY;
      const to = from + DAY;
      const n = active.filter((p) => (i === 0 ? p.due < to : p.due >= from && p.due < to)).length;
      const label = i === 0 ? "Bugün" : new Date(from).toLocaleDateString("tr-TR", { weekday: "short" });
      return { label, n };
    });

    const totalAnswered = Object.values(daily).reduce((s, d) => s + d.answered, 0);
    return { counts, fields, featured, forecast, totalAnswered, met: active.length };
  }, [progress, daily, profile.interests, now, pool]);

  const maxF = Math.max(1, ...stats.forecast.map((f) => f.n));
  const goal = answered + total ? answered / (answered + total) : 1;
  const list = [...reviewIds.map((id) => ({ id, isNew: false })), ...newIds.map((id) => ({ id, isNew: true }))];
  const featuredWord = stats.featured ? getWord(stats.featured.p.wordId) : undefined;
  const dateLabel = new Date(now).toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="pop-in">
      <GuestBanner />
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted first-letter:uppercase">{dateLabel}</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold md:text-4xl">
            {greeting(now)}, {profile.name}
          </h1>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Bugünkü tur */}
        <section className="relative overflow-hidden rounded-2xl bg-night p-6 text-white shadow-lift md:p-8 lg:col-span-8">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full opacity-[0.12]"
            style={{ background: "radial-gradient(circle, var(--color-marker) 0%, transparent 70%)" }}
          />
          <div className="relative grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <div className="flex flex-col">
              <p className="text-sm text-white/60">Bugünkü tur</p>
              {total > 0 ? (
                <>
                  <p className="mt-2 font-display text-5xl font-extrabold md:text-6xl">{total}</p>
                  <p className="text-lg text-white/80">kelime seni bekliyor</p>
                  <div className="mt-5 flex flex-wrap gap-2 text-sm">
                    <span className="rounded-full bg-white/10 px-3 py-1">{reviewIds.length} tekrar</span>
                    <span className="rounded-full bg-white/10 px-3 py-1">{newIds.length} yeni</span>
                    {newIds.length > 0 && (
                      <span className="rounded-full bg-white/10 px-3 py-1">
                        {interestNew} alanından, {newIds.length - interestNew} alan dışı
                      </span>
                    )}
                  </div>
                  <Link
                    href="/calis"
                    className="mt-auto inline-flex h-12 w-full items-center justify-center rounded-lg bg-white px-6 font-semibold text-night transition-colors hover:bg-marker sm:w-auto sm:self-start"
                    style={{ marginTop: "2rem" }}
                  >
                    Çalışmaya başla
                  </Link>
                </>
              ) : (
                <>
                  <p className="mt-2 font-display text-4xl font-extrabold">Bugünlük bitti</p>
                  <p className="mt-2 max-w-sm text-white/70">Tekrarların ve yeni kelimelerin tamam. Yarın sıradakiler hazır olacak.</p>
                  <Link
                    href="/calis?mod=ekstra"
                    className="inline-flex h-12 items-center justify-center self-start rounded-lg border border-white/25 px-6 font-semibold hover:bg-white/10"
                    style={{ marginTop: "2rem" }}
                  >
                    Zayıf kelimelerle pratik yap
                  </Link>
                </>
              )}
            </div>

            {featuredWord && stats.featured ? (
              <div className="rounded-xl bg-white p-5 text-ink shadow-lift">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-muted">{stats.featured.kind}</p>
                  <button
                    onClick={() => speak(featuredWord.word)}
                    className="rounded-md p-1.5 text-muted hover:bg-accent-soft hover:text-accent"
                    aria-label="Telaffuzu dinle"
                  >
                    <Volume2 size={18} />
                  </button>
                </div>
                <p className="mt-2 font-display text-3xl font-extrabold break-words">{featuredWord.word}</p>
                <div className="mt-1">
                  <WordMeta word={featuredWord} />
                </div>
                <p className="mt-3 font-medium">{featuredWord.tr}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink/75">
                  <Highlight text={featuredWord.example} word={featuredWord.word} />
                </p>
                <div className="mt-4 flex items-center gap-3 border-t border-line pt-3 text-xs text-muted">
                  <span className="w-20">
                    <MasteryBar value={stats.featured.p.mastery} />
                  </span>
                  Skor {Math.round(stats.featured.p.mastery)}
                  <span className="ml-auto">Sıradaki soru {relativeDue(stats.featured.p.due, now)}</span>
                </div>
              </div>
            ) : (
              <div className="grid place-items-center rounded-xl border border-dashed border-white/20 p-6 text-center text-white/70">
                İlk turunu bitirince öğrendiğin kelimeler burada görünecek.
              </div>
            )}
          </div>
        </section>

        {/* Günlük hedef */}
        <Panel title="Günlük hedef" hint="Bugünkü turun ne kadarı bitti" className="lg:col-span-4">
          <div className="flex items-center gap-5">
            <Ring value={goal} size={112} stroke={10} color={goal >= 1 ? "var(--color-good)" : "var(--color-accent)"}>
              <div>
                <div className="font-display text-2xl font-extrabold">%{Math.round(goal * 100)}</div>
                <div className="text-[11px] text-muted">tamam</div>
              </div>
            </Ring>
            <dl className="grid flex-1 gap-3 text-sm">
              <div>
                <dt className="text-muted">Bugün cevapladığın</dt>
                <dd className="text-lg font-bold">{answered}</dd>
              </div>
              <div>
                <dt className="text-muted">Doğru oranı</dt>
                <dd className="text-lg font-bold">{accuracy === null ? "Henüz yok" : `%${accuracy}`}</dd>
              </div>
            </dl>
          </div>
          <dl className="mt-6 grid grid-cols-3 gap-2 border-t border-line pt-4 text-center">
            {[
              { k: "Öğreniliyor", v: stats.counts.learning, m: 1 },
              { k: "Pekişiyor", v: stats.counts.reviewing, m: 40 },
              { k: "Öğrenildi", v: stats.counts.mastered, m: 85 },
            ].map((r) => (
              <div key={r.k}>
                <dd className="text-xl font-bold">{r.v}</dd>
                <dt className="mt-0.5 flex items-center justify-center gap-1.5 text-xs text-muted">
                  <span className="size-2 rounded-full" style={{ background: masteryColor(r.m) }} />
                  {r.k}
                </dt>
              </div>
            ))}
          </dl>
        </Panel>

        {/* Çalışma takvimi */}
        <Panel
          title="Çalışma takvimi"
          hint="Son aylar, günlük cevap sayısına göre"
          className="lg:col-span-8"
          action={
            <dl className="hidden gap-6 text-right text-sm sm:flex">
              <div>
                <dt className="text-xs text-muted">Seri</dt>
                <dd className="font-bold">{streak} gün</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">En uzun</dt>
                <dd className="font-bold">{longestStreak(daily)} gün</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Toplam cevap</dt>
                <dd className="font-bold">{stats.totalAnswered}</dd>
              </div>
            </dl>
          }
        >
          <ActivityCalendar daily={daily} now={now} />
        </Panel>

        {/* Alanlar */}
        <Panel title="Alanların" hint="Tanıştığın kelimeler, havuzdakilere göre" className="flex flex-col lg:col-span-4">
          <ul className="mb-6 space-y-4">
            {stats.fields.map((f) => (
              <li key={f.id}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate font-semibold">{f.label}</span>
                  <span className="shrink-0 text-muted">
                    {f.met}/{f.total}
                  </span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-line">
                  <span style={{ width: `${(f.mastered / f.total) * 100}%`, background: masteryColor(85) }} />
                  <span style={{ width: `${((f.met - f.mastered) / f.total) * 100}%`, background: masteryColor(40) }} />
                </div>
                {f.id !== "other" && f.left <= 10 && (
                  <p className="mt-1.5 text-xs text-warn">
                    {f.left === 0 ? "Bu alandaki tüm kelimelerle tanıştın, yarın yenileri eklenecek." : `Bu alanda ${f.left} yeni kelime kaldı.`}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex items-center justify-between gap-3 rounded-lg bg-sunk px-3.5 py-3 text-sm lg:mt-auto">
            <span className="text-muted">
              İlgi alanı oranı <b className="text-ink">%{Math.round(profile.interestRatio * 100)}</b>
            </span>
            <Link href="/ayarlar" className="font-semibold text-accent hover:underline">
              Alanları düzenle
            </Link>
          </div>
        </Panel>

        {/* Bugünün listesi */}
        <Panel
          title="Bugünün kelimeleri"
          hint="Yeni kelimeler, onlarla tanışana kadar gizli"
          className="lg:col-span-7"
          action={total > 0 ? <span className="rounded-full bg-sunk px-2.5 py-1 text-xs font-semibold text-muted">{total}</span> : undefined}
        >
          {list.length === 0 ? (
            <p className="text-sm text-muted">Bugün çalışılacak kelime kalmadı.</p>
          ) : (
            <ul className="-mx-2 grid gap-1 sm:grid-cols-2">
              {list.slice(0, 12).map(({ id, isNew }) => {
                const w = getWord(id);
                if (!w) return null;
                const p = progress[id];
                const hidden = isNew && !p;
                return (
                  <li key={id} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-sunk">
                    <span
                      className={clsx(
                        "grid size-8 shrink-0 place-items-center rounded-md text-xs font-bold",
                        isNew ? "bg-accent-soft text-accent" : "bg-sunk text-muted",
                      )}
                    >
                      {w.level}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={clsx("block truncate font-semibold", hidden && "select-none blur-[5px]")} aria-hidden={hidden}>
                        {w.word}
                      </span>
                      <span className="block truncate text-xs text-muted">{getCategory(w.category).label}</span>
                    </span>
                    {isNew ? (
                      <span className="text-xs font-semibold text-accent">yeni</span>
                    ) : (
                      <span className="w-14">
                        <MasteryBar value={p?.mastery ?? 0} />
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {list.length > 12 && <p className="mt-3 text-sm text-muted">ve {list.length - 12} kelime daha</p>}
        </Panel>

        {/* Önümüzdeki 7 gün */}
        <Panel title="Önümüzdeki 7 gün" hint="Tekrar zamanı gelecek kelimeler" className="lg:col-span-5">
          <div className="flex h-40 items-end gap-2">
            {stats.forecast.map((f, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <span className="text-xs font-semibold">{f.n || ""}</span>
                <div
                  className={clsx("w-full rounded-md", i === 0 ? "bg-accent" : "bg-accent/20")}
                  style={{ height: `${Math.max(4, (f.n / maxF) * 100)}px` }}
                />
                <span className="text-[11px] text-muted">{f.label}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 border-t border-line pt-3 text-sm text-muted">
            Listende {stats.met} kelime var. Skoru yükseldikçe her kelime daha seyrek sorulur.
          </p>
        </Panel>
      </div>
    </div>
  );
}

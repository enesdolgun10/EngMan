"use client";

import clsx from "clsx";
import { Check, Volume2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Logo } from "@/components/AppShell";
import { ActivityCalendar } from "@/components/charts";
import { buttonClass, masteryColor, Panel, Ring, Sheet } from "@/components/ui";
import { Highlight, WordMeta } from "@/components/word";
import { CATEGORIES } from "@/core/data/categories";
import { POOL_TOTAL, poolCount } from "@/core/data/pool";
import { WORDS } from "@/core/data/words";
import { applyAnswer, buildQuestion, DAY, dayKey, intervalFromMastery, newProgress, rng, startOfDay } from "@/core/engine";
import type { DailyStat, Word } from "@/core/types";
import { speak } from "@/lib/speech";
import { relativeDue } from "@/lib/stats";
import { useHydrated, useStore } from "@/lib/store";

const DEMO_FIELDS = ["software", "finance", "health", "law", "marketing", "engineering"];
const shortLabel = (id: string) => CATEGORIES.find((c) => c.id === id)!.label.split(" & ")[0];

export default function Landing() {
  const hydrated = useHydrated();
  const profile = useStore((s) => s.profile);
  const router = useRouter();

  useEffect(() => {
    if (hydrated && profile) router.replace("/bugun");
  }, [hydrated, profile, router]);

  return (
    <div className="overflow-x-clip">
      <div className="mx-auto max-w-6xl px-5 pt-6 md:px-10">
        <header className="flex items-center justify-between">
          <Logo />
          <nav className="flex items-center gap-6 text-sm font-semibold">
            <a href="#nasil" className="hidden text-muted hover:text-ink sm:inline">
              Nasıl çalışır
            </a>
            <a href="#alanlar" className="hidden text-muted hover:text-ink sm:inline">
              Alanlar
            </a>
            <Link href="/giris" className="text-muted hover:text-accent">
              Giriş yap
            </Link>
          </nav>
        </header>

        <section className="mt-12 grid items-center gap-12 md:mt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,500px)] lg:gap-16">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-sm text-muted shadow-panel">
              <span className="size-1.5 rounded-full bg-good" /> {CATEGORIES.length} alan, {POOL_TOTAL} kelime, kayıt gerekmez
            </p>
            <h1 className="max-w-[14ch] font-display text-[2.6rem] leading-[1.02] font-extrabold md:text-5xl lg:text-6xl">
              İşinde kullanacağın İngilizceyi unutmadan öğren
            </h1>
            <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-muted">
              Alanını seç, kelimelerin çoğu oradan gelsin. Her gün birkaç dakika kelime kelime çalış. İyi bildiğin kelimeler
              daha seyrek, zorlandıkların daha sık karşına çıkar.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/baslangic" className={buttonClass("primary", "lg")}>
                Ücretsiz başla
              </Link>
              <Link href="/giris" className={buttonClass("secondary", "lg")}>
                Hesabım var
              </Link>
            </div>
            <p className="mt-4 max-w-[46ch] text-sm text-muted">
              Kayıt olmadan başlayabilirsin. Hesap açarsan ilerlemen telefonda ve bilgisayarda aynı kalır.
            </p>
          </div>

          <Demo />
        </section>

        <dl className="mt-20 grid grid-cols-2 overflow-hidden rounded-2xl border border-line/70 bg-card shadow-panel md:grid-cols-4">
          {[
            { v: CATEGORIES.length, k: "ilgi alanı", d: "Yazılımdan hukuka" },
            { v: POOL_TOTAL, k: "kelime", d: "Örnek cümlesiyle" },
            { v: 5, k: "soru tipi", d: "Seçmekten yazmaya" },
            { v: "A1–C2", k: "seviye", d: "Kısa testle belirlenir" },
          ].map((s, i) => (
            <div key={s.k} className={clsx("p-5 md:p-6", i % 2 === 1 && "border-l border-line", i >= 2 && "border-t border-line md:border-t-0", i === 2 && "md:border-l")}>
              <dd className="font-display text-3xl font-extrabold">{s.v}</dd>
              <dt className="mt-1 font-semibold">{s.k}</dt>
              <p className="text-sm text-muted">{s.d}</p>
            </div>
          ))}
        </dl>

        <section id="nasil" className="mt-28 scroll-mt-8">
          <h2 className="max-w-[24ch] font-display text-3xl font-extrabold md:text-4xl">Her gün kısa bir tur, ilerlemen tek bakışta</h2>
          <p className="mt-3 max-w-[60ch] text-muted">
            Bugün kaç kelimenin seni beklediğini, hangi alanda ne kadar ilerlediğini ve hangi günler çalıştığını aynı ekranda görürsün.
          </p>
          <Preview />
        </section>

        <section className="mt-28">
          <h2 className="font-display text-3xl font-extrabold md:text-4xl">Bildikçe daha seyrek sorulur</h2>
          <p className="mt-3 max-w-[60ch] text-muted">
            Her kelimenin 0 ile 100 arasında bir doğru bilme skoru var. Doğru cevap skoru artırır, yanlış cevap düşürür. Kelimenin
            bir sonraki sorulma zamanı bu skora göre belirlenir.
          </p>
          <div className="mt-8 rounded-2xl border border-line/70 bg-card p-6 shadow-panel md:p-8">
            <IntervalScale />
          </div>
        </section>

        <section className="mt-28">
          <h2 className="font-display text-3xl font-extrabold md:text-4xl">Üç adımda başla</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              {
                t: "Alanını ve seviyeni seç",
                d: "En fazla dört alan seçersin. Kısa bir testle seviyen belirlenir; bildiğin kelimeler baştan öğrenilmiş sayılır.",
              },
              {
                t: "Her gün kısa bir tur",
                d: "Yeni kelimelerle tanışır, vakti gelenleri tekrar edersin. Yeni kelimelerin bir kısmı alanının dışından gelir, kelime dağarcığın daralmasın.",
              },
              {
                t: "Sorular seninle zorlaşır",
                d: "Önce anlamını seçersin, sonra cümlede boşluk doldurur, en sonunda kelimeyi yazar ya da dinleyip yazarsın.",
              },
            ].map((s, i) => (
              <li key={s.t} className="rounded-2xl border border-line/70 bg-card p-6 shadow-panel">
                <span className="grid size-9 place-items-center rounded-lg bg-night font-bold text-marker">{i + 1}</span>
                <h3 className="mt-5 font-semibold">{s.t}</h3>
                <p className="mt-2 text-muted">{s.d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="alanlar" className="mt-28 scroll-mt-8">
          <h2 className="font-display text-3xl font-extrabold md:text-4xl">Hangi alanda çalışıyorsun?</h2>
          <p className="mt-3 max-w-[60ch] text-muted">
            Seçtiğin alanlar yeni kelimelerin çoğunu belirler. Gerisi genel İngilizceden ve diğer alanlardan gelir.
          </p>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORIES.map((c) => {
              const sample = WORDS.filter((w) => w.category === c.id && w.pos !== "phr").slice(0, 3);
              return (
                <li key={c.id} className="rounded-xl border border-line/70 bg-card p-4 shadow-panel">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-semibold">{c.label}</h3>
                    <span className="shrink-0 text-xs text-muted">{poolCount(c.id)} kelime</span>
                  </div>
                  <p className="mt-1 text-sm text-muted">{c.description}</p>
                  <p className="mt-3 flex flex-wrap gap-1.5">
                    {sample.map((w) => (
                      <span key={w.id} className="rounded-md bg-sunk px-2 py-0.5 text-xs font-medium">
                        {w.word}
                      </span>
                    ))}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section className="mt-28 bg-night text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 px-5 py-16 md:flex-row md:items-center md:justify-between md:px-10">
          <div>
            <h2 className="max-w-[20ch] font-display text-3xl font-extrabold md:text-4xl">
              Bugünkü ilk turuna şimdi başla
            </h2>
            <p className="mt-3 max-w-[50ch] text-white/70">İki dakikalık kurulum, kayıt olmadan. Hesabı istediğin zaman açarsın.</p>
          </div>
          <Link
            href="/baslangic"
            className="inline-flex h-14 shrink-0 items-center rounded-lg bg-white px-8 text-lg font-semibold text-night transition-colors hover:bg-marker"
          >
            Ücretsiz başla
          </Link>
        </div>
        <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-6 text-sm text-white/50 md:px-10">
          <span>EngMan</span>
          <span>İlerlemen önce kendi cihazında saklanır.</span>
        </footer>
      </section>
    </div>
  );
}

/** Ana sayfadaki canlı örnek: gerçek kelime havuzundan, gerçek skor hesabıyla. */
function Demo() {
  const [field, setField] = useState("software");
  const [turn, setTurn] = useState(0);
  const words = useMemo(
    () => WORDS.filter((w) => w.category === field && (w.level === "B1" || w.level === "B2") && w.pos !== "phr"),
    [field],
  );
  const word = words[turn % words.length];

  return (
    <div className="relative rounded-3xl bg-night p-4 shadow-lift sm:p-6">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-16 -left-16 size-60 rounded-full opacity-[0.14]"
        style={{ background: "radial-gradient(circle, var(--color-marker) 0%, transparent 70%)" }}
      />
      <p className="relative mb-3 text-sm text-white/60">Bir alan seç ve dene</p>
      <div className="relative mb-5 flex flex-wrap gap-1.5" role="group" aria-label="Örnek alan">
        {DEMO_FIELDS.map((id) => (
          <button
            key={id}
            onClick={() => {
              setField(id);
              setTurn(0);
            }}
            aria-pressed={field === id}
            className={clsx(
              "rounded-full border px-3 py-1 text-sm transition-colors",
              field === id ? "border-white bg-white font-semibold text-night" : "border-white/20 text-white/70 hover:border-white/50 hover:text-white",
            )}
          >
            {shortLabel(id)}
          </button>
        ))}
      </div>
      <div className="relative">
        <DemoCard key={word.id} word={word} onNext={() => setTurn((t) => t + 1)} />
      </div>
    </div>
  );
}

function DemoCard({ word, onNext }: { word: Word; onNext: () => void }) {
  // Sunucuda ve tarayıcıda aynı şıklar çıksın diye kelimeye bağlı sabit tohum
  const q = useMemo(() => buildQuestion(word, "mc_en_tr", rng(`demo-${word.id}`)), [word]);
  const [picked, setPicked] = useState<string | null>(null);
  const [result, setResult] = useState<{ mastery: number; due: number } | null>(null);
  const correct = picked === q.answer;

  const answer = (opt: string) => {
    if (picked) return;
    // eslint-disable-next-line react-hooks/purity -- tıklama anında çalışır, render sırasında değil
    const now = Date.now();
    const after = applyAnswer(newProgress(word.id, now), "mc_en_tr", opt === q.answer ? "correct" : "wrong", 5000, now);
    setPicked(opt);
    setResult({ mastery: after.mastery, due: after.due });
  };

  return (
    <Sheet remaining={2} className="p-6 md:p-7">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-display text-4xl font-extrabold">{word.word}</div>
          <div className="mt-2">
            <WordMeta word={word} showCategory={false} />
          </div>
        </div>
        <button onClick={() => speak(word.word)} className="rounded-md p-2 text-muted hover:bg-accent-soft hover:text-accent" aria-label="Telaffuzu dinle">
          <Volume2 size={20} />
        </button>
      </div>

      <p className="mt-5 leading-relaxed text-ink/80">
        <Highlight text={word.example} word={word.word} />
      </p>

      <p className="mt-6 text-sm text-muted">Anlamı hangisi?</p>
      <div className="mt-2 grid gap-2">
        {q.options!.map((opt) => {
          const isAnswer = opt === q.answer;
          const isPicked = opt === picked;
          return (
            <button
              key={opt}
              disabled={!!picked}
              onClick={() => answer(opt)}
              className={clsx(
                "flex min-h-11 items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-left transition-colors",
                !picked && "border-line hover:border-accent hover:text-accent",
                picked && isAnswer && "border-good/40",
                picked && isPicked && !isAnswer && "border-bad/40",
                picked && !isAnswer && !isPicked && "border-line text-muted",
              )}
            >
              <span className={clsx(picked && isAnswer && "marker marker-draw font-semibold", isPicked && !isAnswer && "redpen")}>{opt}</span>
              {picked && isAnswer && <Check size={18} className="shrink-0 text-good" />}
              {isPicked && !isAnswer && <X size={18} className="shrink-0 text-bad" />}
            </button>
          );
        })}
      </div>

      {result && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-sm">
            {correct ? (
              <>
                <span className="font-semibold text-good">Doğru.</span> Skor <span className="tnum">0 → {Math.round(result.mastery)}</span>,
                bir dahaki soru <b>{relativeDue(result.due)}</b>.
              </>
            ) : (
              <>
                <span className="font-semibold text-bad">Doğrusu: {q.answer}.</span> Bu kelime <b>{relativeDue(result.due)}</b> tekrar
                sorulur.
              </>
            )}
          </p>
          <button onClick={onNext} className="text-sm font-semibold text-accent hover:underline">
            Başka kelime
          </button>
        </div>
      )}
    </Sheet>
  );
}

/** Skor → tekrar aralığı ölçeği (gerçek formülden). */
function IntervalScale() {
  // Renk geçişleri (40, 85) birer işarete denk gelir
  const ticks = [0, 20, 40, 60, 85, 100];
  const hideOnMobile = (m: number) => m === 20 || m === 60;
  const fmt = (m: number) => {
    const d = Math.round(intervalFromMastery(m));
    return d >= 30 ? `${Math.round(d / 30)} ay` : `${d} gün`;
  };
  const segments = [
    { from: 0, to: 40, m: 1, label: "Öğreniliyor" },
    { from: 40, to: 85, m: 40, label: "Pekiştiriliyor" },
    { from: 85, to: 100, m: 85, label: "Öğrenildi" },
  ];
  return (
    <div>
      {/* Uçlardaki etiketler taşmasın diye ölçek iki yandan içeride */}
      <div className="mx-5">
        <div className="relative flex h-2.5 gap-[3px]">
          {segments.map((g, i) => (
            <span
              key={g.label}
              className={clsx("h-full", i === 0 && "rounded-l-full", i === segments.length - 1 && "rounded-r-full")}
              style={{ flex: `${g.to - g.from} 1 0`, background: masteryColor(g.m) }}
            />
          ))}
          {ticks.map((m) => (
            <span
              key={m}
              className={clsx("absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] bg-card", hideOnMobile(m) && "hidden sm:block")}
              style={{ left: `${m}%`, borderColor: masteryColor(m === 0 ? 1 : m) }}
            />
          ))}
        </div>
        <div className="relative mt-4 h-11 text-sm">
          {ticks.map((m) => (
            <div
              key={m}
              className={clsx("absolute -translate-x-1/2 text-center", hideOnMobile(m) && "hidden sm:block")}
              style={{ left: `${m}%` }}
            >
              <div className="font-semibold">{m}</div>
              <div className="whitespace-nowrap text-muted">{fmt(m)}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-4 text-sm text-muted">
        {segments.map((g) => (
          <span key={g.label} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: masteryColor(g.m) }} /> {g.label}
            <span className="text-xs">
              (skor {g.from}–{g.to})
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

// Örnek görünüm için sabit tarih ve veri: sunucu ile tarayıcıda aynı çıksın
const PREVIEW_NOW = new Date(2026, 11, 11, 12).getTime();
const PREVIEW_DAILY: Record<string, DailyStat> = (() => {
  const r = rng("preview");
  const out: Record<string, DailyStat> = {};
  for (let i = 0; i < 36 * 7; i++) {
    const t = startOfDay(PREVIEW_NOW) - i * DAY;
    const ramp = 1 - i / (36 * 7);
    if (r() < 0.25 + ramp * 0.6) {
      const answered = Math.round(4 + r() * 50 * ramp + 6);
      out[dayKey(t)] = { date: dayKey(t), answered, correct: Math.round(answered * 0.8), newWords: 8, xp: answered * 3 };
    }
  }
  return out;
})();

/** Uygulama panosundan bir kesit (örnek veriyle). */
function Preview() {
  const fields = [
    { label: "Yazılım & Teknoloji", met: 21, mastered: 9, total: 30 },
    { label: "Finans & Ekonomi", met: 12, mastered: 3, total: 30 },
    { label: "Alan dışı", met: 34, mastered: 11, total: 392 },
  ];
  return (
    <div className="relative mt-10">
      <div className="grid gap-4 rounded-3xl border border-line/70 bg-paper/60 p-3 shadow-panel sm:p-5 lg:grid-cols-12">
        <Panel title="Günlük hedef" className="lg:col-span-4">
          <div className="flex items-center gap-5">
            <Ring value={0.72} size={104} stroke={10}>
              <div>
                <div className="font-display text-2xl font-extrabold">%72</div>
                <div className="text-[11px] text-muted">tamam</div>
              </div>
            </Ring>
            <dl className="grid gap-3 text-sm">
              <div>
                <dt className="text-muted">Bugün cevapladığın</dt>
                <dd className="text-lg font-bold">26</dd>
              </div>
              <div>
                <dt className="text-muted">Doğru oranı</dt>
                <dd className="text-lg font-bold">%85</dd>
              </div>
            </dl>
          </div>
        </Panel>
        <Panel title="Çalışma takvimi" className="lg:col-span-8" action={<span className="text-sm font-semibold">23 günlük seri</span>}>
          <ActivityCalendar daily={PREVIEW_DAILY} now={PREVIEW_NOW} weeks={30} mobileWeeks={14} />
        </Panel>
        <Panel title="Alanların" className="lg:col-span-6">
          <ul className="space-y-4">
            {fields.map((f) => (
              <li key={f.label}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="font-semibold">{f.label}</span>
                  <span className="text-muted">
                    {f.met}/{f.total}
                  </span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-line">
                  <span style={{ width: `${(f.mastered / f.total) * 100}%`, background: masteryColor(85) }} />
                  <span style={{ width: `${((f.met - f.mastered) / f.total) * 100}%`, background: masteryColor(40) }} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Önümüzdeki 7 gün" className="lg:col-span-6">
          <div className="flex h-28 items-end gap-2">
            {[14, 9, 11, 6, 8, 4, 7].map((n, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-xs font-semibold">{n}</span>
                <div className={clsx("w-full rounded-md", i === 0 ? "bg-accent" : "bg-accent/20")} style={{ height: `${(n / 14) * 72}px` }} />
                <span className="text-[11px] text-muted">{["Bugün", "Cmt", "Paz", "Pzt", "Sal", "Çar", "Per"][i]}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <p className="mt-3 text-center text-xs text-muted">Örnek görünüm</p>
    </div>
  );
}

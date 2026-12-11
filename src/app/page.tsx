"use client";

import clsx from "clsx";
import { Check, Volume2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Logo } from "@/components/AppShell";
import { buttonClass, masteryColor, Sheet } from "@/components/ui";
import { Highlight, WordMeta } from "@/components/word";
import { CATEGORIES } from "@/core/data/categories";
import { WORDS } from "@/core/data/words";
import { applyAnswer, buildQuestion, intervalFromMastery, newProgress, rng } from "@/core/engine";
import type { Word } from "@/core/types";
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
    <div className="mx-auto max-w-6xl px-5 pt-6 pb-16 md:px-10">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/giris" className="text-sm font-semibold text-muted hover:text-accent">
          Giriş yap
        </Link>
      </header>

      <section className="mt-14 grid items-start gap-12 md:mt-24 md:grid-cols-[minmax(0,1fr)_minmax(0,430px)] lg:gap-20">
        <div>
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

      <section className="mt-24 border-t border-line pt-10 md:mt-32">
        <h2 className="font-display text-2xl font-extrabold md:text-3xl">Bildikçe daha seyrek sorulur</h2>
        <p className="mt-3 max-w-[60ch] text-muted">
          Her kelimenin 0 ile 100 arasında bir doğru bilme skoru var. Doğru cevap skoru artırır, yanlış cevap düşürür.
          Kelimenin bir sonraki sorulma zamanı bu skora göre belirlenir.
        </p>
        <IntervalScale />
      </section>

      <section className="mt-20 border-t border-line pt-10">
        <h2 className="font-display text-2xl font-extrabold md:text-3xl">Nasıl çalışır</h2>
        <ol className="mt-8 grid gap-10 md:grid-cols-3">
          {[
            {
              t: "Alanını ve seviyeni seç",
              d: "Yazılım, finans, sağlık gibi en fazla dört alan seçersin. Kısa bir testle seviyen belirlenir; bildiğin kelimeler baştan öğrenilmiş sayılır.",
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
            <li key={s.t} className="flex gap-4">
              <span className="font-display text-lg font-extrabold text-accent tnum">{i + 1}</span>
              <div>
                <h3 className="font-semibold">{s.t}</h3>
                <p className="mt-2 text-muted">{s.d}</p>
              </div>
            </li>
          ))}
        </ol>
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
    <div>
      <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Örnek alan">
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
              field === id ? "border-accent bg-accent-soft font-semibold text-accent" : "border-line bg-card text-muted hover:text-ink",
            )}
          >
            {shortLabel(id)}
          </button>
        ))}
      </div>
      <DemoCard key={word.id} word={word} onNext={() => setTurn((t) => t + 1)} />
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
  const ticks = [0, 25, 50, 70, 85, 100];
  const fmt = (m: number) => {
    const d = Math.round(intervalFromMastery(m));
    return d >= 30 ? `${Math.round(d / 30)} ay` : `${d} gün`;
  };
  return (
    <div className="mt-10 max-w-3xl">
      <div className="relative h-2 rounded-full" style={{ background: `linear-gradient(90deg, ${masteryColor(1)} 0 40%, ${masteryColor(40)} 40% 85%, ${masteryColor(85)} 85% 100%)` }}>
        {ticks.map((m) => (
          <span key={m} className="absolute top-1/2 h-4 w-px -translate-y-1/2 bg-ink/40" style={{ left: `${m}%` }} />
        ))}
      </div>
      <div className="relative mt-3 h-12 text-sm">
        {ticks.map((m, i) => (
          <div
            key={m}
            className={clsx("absolute", i === 0 ? "" : i === ticks.length - 1 ? "-translate-x-full text-right" : "-translate-x-1/2 text-center")}
            style={{ left: `${m}%` }}
          >
            <div className="font-semibold tnum">{m}</div>
            <div className="whitespace-nowrap text-muted">{fmt(m)}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-6 text-sm text-muted">
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-full" style={{ background: masteryColor(1) }} /> Öğreniliyor
        </span>
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-full" style={{ background: masteryColor(40) }} /> Pekiştiriliyor
        </span>
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-full" style={{ background: masteryColor(85) }} /> Öğrenildi
        </span>
      </div>
    </div>
  );
}

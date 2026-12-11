"use client";

import clsx from "clsx";
import { Check, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CATEGORIES } from "@/core/data/categories";
import { estimateLevel, placementWords } from "@/core/engine";
import { LEVELS, type CEFRLevel } from "@/core/types";
import { Button } from "@/components/ui";
import { useStore } from "@/lib/store";

const LEVEL_DESC: Record<CEFRLevel, string> = {
  A1: "Başlangıç",
  A2: "Temel",
  B1: "Orta",
  B2: "Orta üstü",
  C1: "İleri",
  C2: "Uzman",
};

export default function Onboarding() {
  const router = useRouter();
  const setProfile = useStore((s) => s.setProfile);
  const markKnown = useStore((s) => s.markKnown);

  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [ratio, setRatio] = useState(0.7);
  const [daily, setDaily] = useState(10);
  const testWords = useMemo(() => placementWords("placement-v1"), []);
  const [known, setKnown] = useState<Set<string>>(new Set());
  const [level, setLevel] = useState<CEFRLevel | null>(null);

  const estimated = estimateLevel(known, testWords);
  const finalLevel = level ?? estimated;

  const toggleInterest = (id: string) =>
    setInterests((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 4 ? cur : [...cur, id]));

  const finish = () => {
    setProfile({
      name: name.trim() || "Öğrenci",
      level: finalLevel,
      interests,
      interestRatio: ratio,
      dailyNewWords: daily,
      dailyReviewLimit: 60,
      createdAt: Date.now(),
    });
    // Seviye testinde bildiği kelimeler yüksek skorla başlar
    known.forEach((id) => markKnown(id));
    router.replace("/bugun");
  };

  const steps = [
    {
      title: "Merhaba! Sana nasıl hitap edelim?",
      valid: true,
      body: (
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && setStep(1)}
          placeholder="Adın"
          className="h-14 w-full rounded-xl border border-line bg-card px-4 text-lg outline-none focus:border-ink"
        />
      ),
      footer: (
        <p className="mt-6 text-sm text-muted">
          Zaten hesabın var mı?{" "}
          <Link href="/giris" className="font-semibold text-ink underline-offset-4 hover:underline">
            Giriş yap
          </Link>{" "}
          — ilerlemen kaldığı yerden gelsin.
        </p>
      ),
    },
    {
      title: "Hangi alanlarda İngilizce öğrenmek istiyorsun?",
      sub: "En fazla 4 alan seç. Yeni kelimelerin çoğu bu alanlardan gelecek.",
      valid: interests.length > 0,
      body: (
        <div className="grid gap-2 sm:grid-cols-2">
          {CATEGORIES.map((c) => {
            const on = interests.includes(c.id);
            return (
              <button
                key={c.id}
                onClick={() => toggleInterest(c.id)}
                className={clsx(
                  "flex items-center gap-3 rounded-xl border p-3 text-left transition",
                  on ? "border-ink bg-ink text-paper" : "border-line bg-card hover:border-ink/40",
                  !on && interests.length >= 4 && "opacity-50",
                )}
              >
                <span className="text-2xl">{c.emoji}</span>
                <span className="flex-1">
                  <span className="block font-semibold">{c.label}</span>
                  <span className={clsx("block text-sm", on ? "text-paper/70" : "text-muted")}>{c.description}</span>
                </span>
                {on && <Check size={18} />}
              </button>
            );
          })}
        </div>
      ),
    },
    {
      title: "Günlük çalışma ayarların",
      sub: "Bunları daha sonra Ayarlar'dan değiştirebilirsin.",
      valid: true,
      body: (
        <div className="space-y-8">
          <div>
            <div className="mb-2 flex justify-between font-semibold">
              <span>İlgi alanı oranı</span>
              <span className="text-accent">%{Math.round(ratio * 100)}</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={1}
              step={0.1}
              value={ratio}
              onChange={(e) => setRatio(Number(e.target.value))}
              className="w-full accent-[var(--color-accent)]"
            />
            <p className="mt-2 text-sm text-muted">
              Her 10 yeni kelimenin <b>{Math.round(ratio * 10)}</b> tanesi seçtiğin alanlardan,{" "}
              <b>{10 - Math.round(ratio * 10)}</b> tanesi genel İngilizce ve diğer alanlardan gelir.
            </p>
          </div>
          <div>
            <div className="mb-2 font-semibold">Günde kaç yeni kelime?</div>
            <div className="grid grid-cols-4 gap-2">
              {[5, 10, 15, 20].map((n) => (
                <button
                  key={n}
                  onClick={() => setDaily(n)}
                  className={clsx(
                    "rounded-xl border py-3 font-semibold",
                    daily === n ? "border-ink bg-ink text-paper" : "border-line bg-card",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">
              {daily <= 5 ? "Rahat tempo, günde ~5 dk." : daily <= 10 ? "Dengeli tempo, günde ~10 dk." : "Yoğun tempo, günde 15+ dk."}
            </p>
          </div>
        </div>
      ),
    },
    {
      title: "Kısa seviye testi",
      sub: "Anlamını kesin bildiğin kelimelere dokun. Bilmediklerini boş bırak, tahmin etme.",
      valid: true,
      body: (
        <div>
          <div className="flex flex-wrap gap-2">
            {testWords.map((w) => {
              const on = known.has(w.id);
              return (
                <button
                  key={w.id}
                  onClick={() =>
                    setKnown((cur) => {
                      const n = new Set(cur);
                      if (n.has(w.id)) n.delete(w.id);
                      else n.add(w.id);
                      return n;
                    })
                  }
                  className={clsx(
                    "rounded-full border px-4 py-2 font-semibold transition",
                    on ? "border-good bg-good text-white" : "border-line bg-card hover:border-ink/40",
                  )}
                >
                  {w.word}
                </button>
              );
            })}
          </div>
          <div className="mt-8 rounded-2xl border border-line bg-card p-5">
            <div className="text-sm text-muted">Tahmini öğrenme seviyen</div>
            <div className="mt-1 font-display text-3xl font-semibold">
              {finalLevel} <span className="text-lg text-muted">· {LEVEL_DESC[finalLevel]}</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {LEVELS.map((l) => (
                <button
                  key={l}
                  onClick={() => setLevel(l)}
                  className={clsx(
                    "rounded-lg border px-3 py-1 text-sm font-semibold",
                    finalLevel === l ? "border-accent bg-accent text-white" : "border-line",
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">İstersen seviyeni elle değiştirebilirsin.</p>
          </div>
        </div>
      ),
    },
  ];

  const s = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 py-8">
      <div className="mb-10 flex items-center gap-3">
        {step > 0 ? (
          <button onClick={() => setStep(step - 1)} className="rounded-lg p-1 text-muted hover:text-ink" aria-label="Geri">
            <ChevronLeft />
          </button>
        ) : (
          <div className="w-8" />
        )}
        <div className="flex flex-1 gap-1.5">
          {steps.map((_, i) => (
            <div key={i} className={clsx("h-1.5 flex-1 rounded-full", i <= step ? "bg-accent" : "bg-line")} />
          ))}
        </div>
      </div>

      <div key={step} className="pop-in flex-1">
        <h1 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">{s.title}</h1>
        {s.sub && <p className="mt-2 text-muted">{s.sub}</p>}
        <div className="mt-8">{s.body}</div>
        {"footer" in s && s.footer}
      </div>

      <div className="sticky bottom-0 mt-8 bg-paper py-4">
        <Button size="lg" className="w-full" disabled={!s.valid} onClick={() => (last ? finish() : setStep(step + 1))}>
          {last ? "Öğrenmeye başla" : "Devam"}
        </Button>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useHydrated, useStore } from "@/lib/store";

const STEPS = [
  { n: "01", t: "Alanını seç", d: "Yazılım, finans, sağlık… Kelime havuzun işine ve ilgine göre kurulur. Bir kısmı da alan dışından gelir, ufkun daralmasın." },
  { n: "02", t: "Her gün kısa bir tur", d: "Yeni kelimelerle tanış, eskileri tekrar et. Sorular kelime kelime gelir, 5-10 dakikada biter." },
  { n: "03", t: "Bildikçe daha az sorulur", d: "Her kelimenin 0-100 arası bir doğru bilme skoru var. Skor arttıkça kelime daha seyrek ve daha zor sorularla gelir." },
];

export default function Landing() {
  const hydrated = useHydrated();
  const profile = useStore((s) => s.profile);
  const router = useRouter();

  useEffect(() => {
    if (hydrated && profile) router.replace("/bugun");
  }, [hydrated, profile, router]);

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 md:py-14">
      <header className="flex items-center justify-between">
        <div className="font-display text-2xl font-semibold">
          Eng<span className="text-accent">Man</span>
        </div>
        <Link href="/giris" className="text-sm font-semibold text-muted hover:text-ink">
          Giriş yap
        </Link>
      </header>

      <section className="mt-16 md:mt-24">
        <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-accent">Kendi alanında İngilizce</p>
        <h1 className="max-w-3xl font-display text-5xl font-semibold leading-[1.05] tracking-tight md:text-7xl">
          İşinde kullanacağın kelimeleri, <em className="text-accent">unutmadan</em> öğren.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted">
          EngMan kelime havuzunu ilgi alanlarına göre kurar, her gün kelime kelime sorar ve ne kadar iyi bildiğini ölçer.
          İyi bildiklerini daha seyrek, zorlandıklarını daha sık görürsün.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/baslangic"
            className="inline-flex h-14 items-center rounded-xl bg-ink px-7 text-lg font-semibold text-paper hover:bg-ink/85"
          >
            Ücretsiz başla
          </Link>
          <Link
            href="/giris"
            className="inline-flex h-14 items-center rounded-xl border border-line bg-card px-7 text-lg font-semibold hover:border-ink/40"
          >
            Giriş yap
          </Link>
        </div>
        <p className="mt-4 text-sm text-muted">
          Kayıt olmadan da başlayabilirsin · 2 dakikada kurulum · hesap açınca ilerlemen tüm cihazlarında
        </p>
      </section>

      <section className="mt-24 grid gap-4 md:grid-cols-3">
        {STEPS.map((s) => (
          <div key={s.n} className="rounded-2xl border border-line bg-card p-6">
            <div className="font-display text-3xl text-accent">{s.n}</div>
            <h3 className="mt-3 text-lg font-bold">{s.t}</h3>
            <p className="mt-2 text-muted">{s.d}</p>
          </div>
        ))}
      </section>
    </div>
  );
}

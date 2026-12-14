"use client";

import clsx from "clsx";
import { EyeOff, Plus, RotateCcw, Search, Volume2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ALL_CATEGORIES, getCategory } from "@/core/data/categories";
import { loadPool, POOL_TOTAL } from "@/core/data/pool";
import { WORDS } from "@/core/data/words";
import { STATUS_LABEL, statusOf, type WordStatus } from "@/core/engine";
import { MasteryBar, PageTitle, Pill, POS_LABEL } from "@/components/ui";
import { speak } from "@/lib/speech";
import { relativeDue } from "@/lib/stats";
import { usePoolVersion } from "@/lib/pool";
import { useStore } from "@/lib/store";

type Filter = "mine" | WordStatus | "suspended";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "mine", label: "Listem" },
  { id: "learning", label: "Öğreniliyor" },
  { id: "reviewing", label: "Pekiştiriliyor" },
  { id: "mastered", label: "Öğrenildi" },
  { id: "new", label: "Keşfet" },
  { id: "suspended", label: "Gizlenenler" },
];

export default function WordsPage() {
  const profile = useStore((s) => s.profile)!;
  const progress = useStore((s) => s.progress);
  const plan = useStore((s) => s.plan);
  const { setSuspended, resetWord, addToPlan } = useStore.getState();

  const [filter, setFilter] = useState<Filter>("mine");
  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");

  const pool = usePoolVersion();
  // Alan seçilince o alanın kelimeleri de indirilir
  useEffect(() => {
    if (cat !== "all") void loadPool([cat]);
  }, [cat]);

  const list = useMemo(() => {
    void pool; // havuz büyüyünce yeniden hesapla
    const query = q.trim().toLowerCase();
    return WORDS.filter((w) => {
      const p = progress[w.id];
      if (cat !== "all" && w.category !== cat) return false;
      if (query && !w.word.toLowerCase().includes(query) && !w.tr.toLowerCase().includes(query)) return false;
      if (filter === "suspended") return !!p?.suspended;
      if (p?.suspended) return false;
      if (filter === "mine") return !!p;
      if (filter === "new") return !p;
      return statusOf(p) === filter && !!p;
    }).sort((a, b) => {
      const pa = progress[a.id];
      const pb = progress[b.id];
      if (filter === "new") {
        // İlgi alanları önce
        const ia = profile.interests.includes(a.category) ? 0 : 1;
        const ib = profile.interests.includes(b.category) ? 0 : 1;
        return ia - ib || a.word.localeCompare(b.word);
      }
      return (pa?.due ?? 0) - (pb?.due ?? 0);
    });
  }, [progress, filter, cat, q, profile.interests, pool]);

  const inPlan = new Set(plan?.newWordIds ?? []);

  return (
    <div className="pop-in">
      <PageTitle
        title="Kelimeler"
        subtitle={`${Object.values(progress).filter((p) => !p.suspended).length} kelime listende, havuzda ${POOL_TOTAL} kelime var`}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={clsx(
              "rounded-full border px-4 py-1.5 text-sm font-semibold",
              filter === f.id ? "border-accent bg-accent-soft text-accent" : "border-line bg-card text-muted hover:text-ink",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="mb-5 flex flex-col gap-2 sm:flex-row">
        <label className="flex h-11 flex-1 items-center gap-2 rounded-lg border border-line bg-card px-3">
          <Search size={18} className="text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="İngilizce veya Türkçe ara…"
            className="flex-1 bg-transparent outline-none"
          />
        </label>
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value)}
          className="h-11 rounded-lg border border-line bg-card px-3 font-medium"
        >
          <option value="all">Tüm alanlar</option>
          {ALL_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {list.length === 0 ? (
        <div className="rounded-md border border-dashed border-line p-10 text-center text-muted">
          {filter === "mine" ? "Henüz kelime yok. Bugünkü turu başlatınca kelimeler burada görünecek." : "Bu filtrede kelime yok."}
        </div>
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-md border border-line bg-card">
          {list.slice(0, 200).map((w) => {
            const p = progress[w.id];
            const c = getCategory(w.category);
            return (
              <div key={w.id} className="group flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{w.word}</span>
                    <span className="text-xs text-muted">
                      <i>{POS_LABEL[w.pos]}</i> {w.level} <span className="ml-1">{c.label}</span>
                    </span>
                    {p?.known && <Pill className="!py-0">biliyordum</Pill>}
                  </div>
                  <div className="truncate text-sm text-muted">{w.tr}</div>
                </div>
                {p && !p.suspended && (
                  <div className="hidden w-40 sm:block">
                    <div className="flex justify-between text-xs text-muted">
                      <span>{STATUS_LABEL[statusOf(p)]}</span>
                      <span>{Math.round(p.mastery)}</span>
                    </div>
                    <MasteryBar value={p.mastery} className="mt-1" />
                    <div className="mt-1 text-xs text-muted">Sıradaki: {relativeDue(p.due)}</div>
                  </div>
                )}
                <div className="flex gap-0.5">
                  <IconBtn label="Dinle" onClick={() => speak(w.word)}>
                    <Volume2 size={17} />
                  </IconBtn>
                  {!p && (
                    <IconBtn label={inPlan.has(w.id) ? "Bugünkü listede" : "Bugünkü listeye ekle"} onClick={() => addToPlan(w.id)} disabled={inPlan.has(w.id)}>
                      <Plus size={17} />
                    </IconBtn>
                  )}
                  {p && !p.suspended && (
                    <IconBtn label="Sıfırla (baştan öğren)" onClick={() => confirm(`"${w.word}" sıfırlansın mı?`) && resetWord(w.id)}>
                      <RotateCcw size={17} />
                    </IconBtn>
                  )}
                  {p && (
                    <IconBtn label={p.suspended ? "Tekrar göster" : "Bir daha sorma"} onClick={() => setSuspended(w.id, !p.suspended)}>
                      <EyeOff size={17} className={p.suspended ? "text-accent" : ""} />
                    </IconBtn>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {list.length > 200 && <p className="mt-3 text-center text-sm text-muted">İlk 200 sonuç gösteriliyor. Aramayı daralt.</p>}
    </div>
  );
}

function IconBtn({ label, children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      title={label}
      aria-label={label}
      className="rounded-lg p-2 text-muted transition hover:bg-accent-soft hover:text-ink disabled:opacity-30"
      {...props}
    >
      {children}
    </button>
  );
}

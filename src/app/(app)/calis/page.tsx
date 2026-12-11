"use client";

import clsx from "clsx";
import { Check, Volume2, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCategory } from "@/core/data/categories";
import {
  buildQuestion,
  buildSession,
  checkTyped,
  chooseQuestionType,
  dayKey,
  getWord,
  rng,
  shuffle,
  STATUS_LABEL,
  statusOf,
  xpFor,
  type SessionItem,
} from "@/core/engine";
import type { AnswerOutcome, Question, Word, WordProgress } from "@/core/types";
import { Button, MasteryBar, Pill, POS_LABEL } from "@/components/ui";
import { todayQueue } from "@/lib/session";
import { canSpeak, speak } from "@/lib/speech";
import { relativeDue } from "@/lib/stats";
import { useStore } from "@/lib/store";

const TYPE_LABEL: Record<string, string> = {
  mc_en_tr: "Anlamını seç",
  mc_tr_en: "İngilizcesini seç",
  cloze: "Boşluğu doldur",
  type_en: "İngilizcesini yaz",
  listen: "Dinle ve yaz",
};

interface Result {
  wordId: string;
  outcome: AnswerOutcome;
  before: number;
  after: WordProgress;
  xp: number;
}

export default function StudyPage() {
  return (
    <Suspense fallback={null}>
      <Study />
    </Suspense>
  );
}

function Study() {
  const params = useSearchParams();
  const extraMode = params.get("mod") === "ekstra";
  const store = useStore;
  const profile = useStore((s) => s.profile)!;

  const [items, setItems] = useState<SessionItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Result[]>([]);

  // Oturumu bir kez kur (çalışma sırasında liste sabit kalsın)
  const start = useCallback(
    (mode: "normal" | "extra" | "more") => {
      const s = store.getState();
      let reviewIds: string[] = [];
      let newIds: string[] = [];
      if (mode === "normal") {
        const plan = s.ensureTodayPlan();
        ({ reviewIds, newIds } = todayQueue(s.profile!, s.progress, plan));
      } else if (mode === "more") {
        newIds = s.addExtraNewWords(5);
      } else {
        // Ekstra pratik: en zayıf 10 kelime
        reviewIds = shuffle(
          Object.values(s.progress)
            .filter((p) => !p.suspended && p.mastery < 85)
            .sort((a, b) => a.mastery - b.mastery)
            .slice(0, 10)
            .map((p) => p.wordId),
        );
      }
      setItems(buildSession(reviewIds, newIds));
      setIndex(0);
      setResults([]);
    },
    [store],
  );

  useEffect(() => {
    // Oturum, yüklenmiş kalıcı veriden (dış kaynak) bir kez kurulur
    // eslint-disable-next-line react-hooks/set-state-in-effect
    start(extraMode ? "extra" : "normal");
  }, [start, extraMode]);

  const next = () => setIndex((i) => i + 1);

  const onLearnDone = (wordId: string, known: boolean) => {
    const s = store.getState();
    if (known) {
      s.markKnown(wordId);
      // Bildiği kelimenin sorusunu bu oturumdan çıkar
      setItems((cur) => cur!.filter((it, i) => i <= index || it.wordId !== wordId));
    } else {
      s.introduce(wordId);
    }
    next();
  };

  const onAnswered = (item: SessionItem, q: Question, outcome: AnswerOutcome, ms: number) => {
    const s = store.getState();
    if (!s.progress[item.wordId]) s.introduce(item.wordId);
    const before = store.getState().progress[item.wordId]?.mastery ?? 0;
    const after = s.answer(item.wordId, q.type, outcome, ms);
    setResults((r) => [...r, { wordId: item.wordId, outcome, before, after, xp: xpFor(q.type, outcome) }]);
    if (outcome === "wrong") {
      // Yanlış bilinen kelime 3 soru sonra (en fazla 2 kez) tekrar gelir
      const retries = items!.filter((it) => it.wordId === item.wordId && it.retry).length;
      if (retries < 2) {
        setItems((cur) => {
          const copy = [...cur!];
          copy.splice(Math.min(copy.length, index + 4), 0, {
            key: `${item.key}-retry${retries}`,
            wordId: item.wordId,
            kind: "question",
            retry: true,
          });
          return copy;
        });
      }
    }
  };

  if (!items) return null;

  const done = index >= items.length;
  const pct = items.length ? Math.round((Math.min(index, items.length) / items.length) * 100) : 100;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-3rem)] max-w-2xl flex-col">
      <div className="mb-8 flex items-center gap-4">
        <Link href="/bugun" className="rounded-lg p-1 text-muted hover:text-ink" aria-label="Çık">
          <X />
        </Link>
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
        <span className="w-14 text-right text-sm font-semibold text-muted">
          {Math.min(index, items.length)}/{items.length}
        </span>
      </div>

      {done ? (
        <Summary results={results} empty={items.length === 0} extraMode={extraMode} onMore={() => start("more")} onExtra={() => start("extra")} />
      ) : (
        <ItemView
          key={items[index].key}
          item={items[index]}
          profileLevel={profile.level}
          onLearnDone={onLearnDone}
          onAnswered={onAnswered}
          onNext={next}
        />
      )}
    </div>
  );
}

function ItemView(props: {
  item: SessionItem;
  profileLevel: string;
  onLearnDone: (wordId: string, known: boolean) => void;
  onAnswered: (item: SessionItem, q: Question, outcome: AnswerOutcome, ms: number) => void;
  onNext: () => void;
}) {
  const word = getWord(props.item.wordId);
  if (!word) {
    // Havuzdan kaldırılmış bir kelime
    return <Button onClick={props.onNext}>Devam</Button>;
  }
  if (props.item.kind === "learn") return <LearnCard word={word} onDone={(k) => props.onLearnDone(word.id, k)} />;
  return <QuestionCard word={word} {...props} />;
}

function Highlight({ text, word }: { text: string; word: string }) {
  const stem = word.split(" ").length > 1 ? word : word.replace(/e$/, "");
  const re = new RegExp(`(\\b${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[a-z]*\\b)`, "i");
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) =>
        re.test(p) ? (
          <mark key={i} className="rounded bg-accent-soft px-0.5 text-ink">
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

function WordMeta({ word }: { word: Word }) {
  const c = getCategory(word.category);
  return (
    <div className="flex flex-wrap gap-1.5">
      <Pill>
        {c.emoji} {c.label}
      </Pill>
      <Pill>{POS_LABEL[word.pos]}</Pill>
      <Pill>{word.level}</Pill>
    </div>
  );
}

function LearnCard({ word, onDone }: { word: Word; onDone: (known: boolean) => void }) {
  useEffect(() => {
    speak(word.word);
  }, [word.word]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Enter") onDone(false);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onDone]);

  return (
    <div className="pop-in flex flex-1 flex-col">
      <div className="text-sm font-bold uppercase tracking-widest text-accent">Yeni kelime</div>
      <div className="mt-4 rounded-3xl border border-line bg-card p-7 md:p-10">
        <WordMeta word={word} />
        <div className="mt-6 flex items-center gap-3">
          <h2 className="font-display text-5xl font-semibold tracking-tight md:text-6xl">{word.word}</h2>
          <button onClick={() => speak(word.word)} className="rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink" aria-label="Dinle">
            <Volume2 />
          </button>
        </div>
        <div className="mt-3 text-2xl text-muted">{word.tr}</div>
        <div className="mt-8 border-l-4 border-accent pl-4 text-lg">
          <button onClick={() => speak(word.example)} className="text-left hover:text-accent">
            <Highlight text={word.example} word={word.word} />
          </button>
        </div>
      </div>
      <div className="mt-auto grid grid-cols-2 gap-3 pt-8">
        <Button variant="secondary" size="lg" onClick={() => onDone(true)}>
          Zaten biliyorum
        </Button>
        <Button size="lg" onClick={() => onDone(false)}>
          Anladım
        </Button>
      </div>
    </div>
  );
}

function QuestionCard({
  word,
  item,
  onAnswered,
  onNext,
}: {
  word: Word;
  item: SessionItem;
  onAnswered: (item: SessionItem, q: Question, outcome: AnswerOutcome, ms: number) => void;
  onNext: () => void;
}) {
  const progress = useStore((s) => s.progress[word.id]);
  // Soru tipi, kelimenin o anki skoruna göre bir kez seçilir
  const [q] = useState<Question>(() => {
    const rand = rng(item.key + dayKey(Date.now()) + Math.random());
    const type = chooseQuestionType(progress?.mastery ?? 0, { retry: item.retry, canSpeak: canSpeak(), rand });
    return buildQuestion(word, type, rand);
  });
  const [before] = useState(progress?.mastery ?? 0);
  const [startedAt] = useState(() => ({ current: Date.now() }));
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [outcome, setOutcome] = useState<AnswerOutcome | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = useCallback(
    (value: string) => {
      if (outcome) return;
      const ms = Date.now() - startedAt.current;
      const res: AnswerOutcome = q.options
        ? value === q.answer
          ? "correct"
          : "wrong"
        : checkTyped(value, q.answer);
      setPicked(value);
      setOutcome(res);
      onAnswered(item, q, res, ms);
      speak(word.word);
    },
    [outcome, q, item, onAnswered, word.word, startedAt],
  );

  useEffect(() => {
    if (q.type === "listen") setTimeout(() => speak(word.word, 0.8), 250);
    if (!q.options) inputRef.current?.focus();
  }, [q, word.word]);

  // Klavye: 1-4 şık seçer, Enter devam eder
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (outcome && e.key === "Enter") {
        e.preventDefault();
        onNext();
        return;
      }
      if (!outcome && q.options && ["1", "2", "3", "4"].includes(e.key)) {
        const opt = q.options[Number(e.key) - 1];
        if (opt) submit(opt);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [outcome, q, submit, onNext]);

  const after = outcome ? progress : undefined;

  return (
    <div className={clsx("pop-in flex flex-1 flex-col", outcome === "wrong" && "shake")}>
      <div className="flex items-center justify-between">
        <div className="text-sm font-bold uppercase tracking-widest text-muted">{TYPE_LABEL[q.type]}</div>
        <div className="flex w-28 items-center gap-2 text-xs text-muted">
          <MasteryBar value={after?.mastery ?? before} /> {Math.round(after?.mastery ?? before)}
        </div>
      </div>

      <div className="mt-6">
        {q.type === "mc_en_tr" && (
          <div className="flex items-center gap-3">
            <h2 className="font-display text-5xl font-semibold tracking-tight">{q.prompt}</h2>
            <button onClick={() => speak(word.word)} className="rounded-full p-2 text-muted hover:bg-ink/5" aria-label="Dinle">
              <Volume2 />
            </button>
          </div>
        )}
        {(q.type === "mc_tr_en" || q.type === "type_en") && (
          <h2 className="font-display text-4xl font-semibold tracking-tight">{q.prompt}</h2>
        )}
        {q.type === "cloze" && (
          <>
            <p className="font-display text-2xl leading-snug md:text-3xl">
              {q.sentence!.split("_____").map((part, i, arr) => (
                <span key={i}>
                  {part}
                  {i < arr.length - 1 && (
                    <span className={clsx("mx-1 inline-block min-w-24 border-b-2 text-center", outcome ? "border-good text-good" : "border-ink")}>
                      {outcome ? word.word : " "}
                    </span>
                  )}
                </span>
              ))}
            </p>
            <p className="mt-3 text-muted">İpucu: {word.tr}</p>
          </>
        )}
        {q.type === "listen" && (
          <button
            onClick={() => speak(word.word, 0.8)}
            className="grid size-24 place-items-center rounded-full bg-ink text-paper transition hover:scale-105"
            aria-label="Tekrar dinle"
          >
            <Volume2 size={36} />
          </button>
        )}
      </div>

      <div className="mt-8">
        {q.options ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {q.options.map((opt, i) => {
              const isAnswer = opt === q.answer;
              const isPicked = opt === picked;
              return (
                <button
                  key={opt}
                  disabled={!!outcome}
                  onClick={() => submit(opt)}
                  className={clsx(
                    "flex min-h-16 items-center gap-3 rounded-2xl border-2 p-4 text-left text-lg font-semibold transition",
                    !outcome && "border-line bg-card hover:border-ink/50",
                    outcome && isAnswer && "border-good bg-good-soft",
                    outcome && isPicked && !isAnswer && "border-bad bg-bad-soft",
                    outcome && !isAnswer && !isPicked && "border-line bg-card opacity-50",
                  )}
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-line text-sm text-muted">{i + 1}</span>
                  {opt}
                </button>
              );
            })}
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!outcome) submit(typed);
            }}
            className="flex gap-2"
          >
            <input
              ref={inputRef}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={!!outcome}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="Kelimeyi yaz…"
              className={clsx(
                "h-16 flex-1 rounded-2xl border-2 bg-card px-5 text-2xl font-semibold outline-none",
                !outcome && "border-line focus:border-ink",
                outcome === "correct" && "border-good bg-good-soft",
                outcome === "almost" && "border-warn bg-warn-soft",
                outcome === "wrong" && "border-bad bg-bad-soft",
              )}
            />
            {!outcome && (
              <Button type="submit" size="lg" className="h-16">
                Kontrol
              </Button>
            )}
          </form>
        )}
        {!outcome && (
          <button onClick={() => submit("")} className="mt-4 text-sm font-semibold text-muted hover:text-ink">
            Bilmiyorum
          </button>
        )}
      </div>

      {outcome && after && <Feedback word={word} outcome={outcome} before={before} after={after} onNext={onNext} />}
    </div>
  );
}

function Feedback({
  word,
  outcome,
  before,
  after,
  onNext,
}: {
  word: Word;
  outcome: AnswerOutcome;
  before: number;
  after: WordProgress;
  onNext: () => void;
}) {
  const delta = Math.round(after.mastery - before);
  const tone =
    outcome === "correct"
      ? { bg: "bg-good-soft border-good/30", title: "Doğru!", icon: <Check className="text-good" /> }
      : outcome === "almost"
        ? { bg: "bg-warn-soft border-warn/30", title: "Neredeyse! Yazımına dikkat", icon: <Check className="text-warn" /> }
        : { bg: "bg-bad-soft border-bad/30", title: "Doğru cevap", icon: <X className="text-bad" /> };

  return (
    <div className={clsx("pop-in mt-auto rounded-3xl border p-5 md:p-6", tone.bg)} style={{ marginTop: "2rem" }}>
      <div className="flex items-start gap-3">
        {tone.icon}
        <div className="flex-1">
          <div className="font-bold">{tone.title}</div>
          <div className="mt-1 text-xl">
            <b>{word.word}</b> — {word.tr}
          </div>
          <div className="mt-2 text-muted">
            <Highlight text={word.example} word={word.word} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className={clsx("font-semibold", delta > 0 ? "text-good" : delta < 0 ? "text-bad" : "text-muted")}>
              Skor {Math.round(before)} → {Math.round(after.mastery)} ({delta >= 0 ? "+" : ""}
              {delta})
            </span>
            <span className="text-muted">
              {STATUS_LABEL[statusOf(after)]} · Bir dahaki soru: <b>{relativeDue(after.due)}</b>
            </span>
          </div>
        </div>
      </div>
      <Button size="lg" className="mt-5 w-full" onClick={onNext}>
        Devam <span className="text-paper/50">↵</span>
      </Button>
    </div>
  );
}

function Summary({
  results,
  empty,
  extraMode,
  onMore,
  onExtra,
}: {
  results: Result[];
  empty: boolean;
  extraMode: boolean;
  onMore: () => void;
  onExtra: () => void;
}) {
  const stats = useMemo(() => {
    const correct = results.filter((r) => r.outcome !== "wrong").length;
    const xp = results.reduce((s, r) => s + r.xp, 0);
    // Kelime başına son durum
    const last = new Map<string, Result>();
    const first = new Map<string, number>();
    for (const r of results) {
      if (!first.has(r.wordId)) first.set(r.wordId, r.before);
      last.set(r.wordId, r);
    }
    const words = [...last.values()].map((r) => ({ ...r, start: first.get(r.wordId)! }));
    const hard = words.filter((w) => results.some((r) => r.wordId === w.wordId && r.outcome === "wrong"));
    return { correct, xp, words, hard };
  }, [results]);

  if (empty) {
    return (
      <div className="pop-in text-center">
        <div className="text-6xl">🎉</div>
        <h2 className="mt-4 font-display text-3xl font-semibold">{extraMode ? "Pratik yapılacak zayıf kelime yok" : "Bugün çalışılacak kelime kalmadı"}</h2>
        <p className="mt-2 text-muted">Tekrarlar, kelimeleri unutmaya başlamadan hemen önce planlanır.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button onClick={onMore}>+5 yeni kelime öğren</Button>
          <Link href="/bugun" className="inline-flex h-11 items-center rounded-xl border border-line bg-card px-5 font-semibold">
            Ana sayfa
          </Link>
        </div>
      </div>
    );
  }

  const acc = results.length ? Math.round((stats.correct / results.length) * 100) : 0;
  return (
    <div className="pop-in">
      <div className="text-center">
        <div className="text-6xl">{acc >= 80 ? "🏆" : acc >= 50 ? "💪" : "🌱"}</div>
        <h2 className="mt-4 font-display text-4xl font-semibold">Tur tamamlandı!</h2>
      </div>
      <div className="mt-8 grid grid-cols-3 gap-3 text-center">
        {[
          { k: "Doğruluk", v: `%${acc}` },
          { k: "Cevap", v: results.length },
          { k: "XP", v: `+${stats.xp}` },
        ].map((s) => (
          <div key={s.k} className="rounded-2xl border border-line bg-card p-4">
            <div className="font-display text-3xl font-semibold">{s.v}</div>
            <div className="text-sm text-muted">{s.k}</div>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h3 className="font-bold">Kelimelerin son durumu</h3>
        <div className="mt-3 divide-y divide-line">
          {stats.words.map((w) => {
            const word = getWord(w.wordId)!;
            return (
              <div key={w.wordId} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{word.word}</div>
                  <div className="truncate text-sm text-muted">{word.tr}</div>
                </div>
                <div className="w-24">
                  <MasteryBar value={w.after.mastery} />
                </div>
                <div className="w-24 text-right text-xs text-muted">{relativeDue(w.after.due)}</div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/bugun" className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-ink px-5 font-semibold text-paper">
          Bitir
        </Link>
        <Button variant="secondary" className="flex-1" onClick={onMore}>
          +5 yeni kelime
        </Button>
        {stats.hard.length > 0 && (
          <Button variant="secondary" className="flex-1" onClick={onExtra}>
            Zayıflarla pratik
          </Button>
        )}
      </div>
    </div>
  );
}

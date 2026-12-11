"use client";

import clsx from "clsx";
import { Check, Volume2, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { Button, buttonClass, Mark, MasteryBar, Sheet } from "@/components/ui";
import { Highlight, WordMeta } from "@/components/word";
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
  const pos = Math.min(index, items.length);
  const pct = items.length ? Math.round((pos / items.length) * 100) : 100;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-3rem)] max-w-2xl flex-col">
      <div className="mb-8 flex items-center gap-4">
        <Link href="/bugun" className="-ml-1 rounded-md p-1 text-muted hover:text-ink" aria-label="Turdan çık">
          <X size={22} />
        </Link>
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pos} aria-valuemax={items.length}>
          <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
        <span className="w-14 text-right text-sm text-muted tnum">
          {pos}/{items.length}
        </span>
      </div>

      {done ? (
        <Summary results={results} empty={items.length === 0} extraMode={extraMode} onMore={() => start("more")} onExtra={() => start("extra")} />
      ) : (
        <ItemView
          key={items[index].key}
          item={items[index]}
          remaining={items.length - index - 1}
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
  remaining: number;
  onLearnDone: (wordId: string, known: boolean) => void;
  onAnswered: (item: SessionItem, q: Question, outcome: AnswerOutcome, ms: number) => void;
  onNext: () => void;
}) {
  const word = getWord(props.item.wordId);
  if (!word) {
    // Havuzdan kaldırılmış bir kelime
    return <Button onClick={props.onNext}>Devam</Button>;
  }
  if (props.item.kind === "learn")
    return <LearnCard word={word} remaining={props.remaining} onDone={(k) => props.onLearnDone(word.id, k)} />;
  return <QuestionCard word={word} {...props} />;
}

function SpeakButton({ text, rate, size = 20 }: { text: string; rate?: number; size?: number }) {
  return (
    <button
      onClick={() => speak(text, rate)}
      className="rounded-md p-2 text-muted hover:bg-accent-soft hover:text-accent"
      aria-label="Telaffuzu dinle"
    >
      <Volume2 size={size} />
    </button>
  );
}

function LearnCard({ word, remaining, onDone }: { word: Word; remaining: number; onDone: (known: boolean) => void }) {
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
      <p className="mb-3 text-sm text-muted">Yeni kelime</p>
      <Sheet remaining={remaining} className="p-6 md:p-9">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-5xl font-extrabold break-words md:text-6xl">{word.word}</h2>
          <SpeakButton text={word.word} size={22} />
        </div>
        <div className="mt-3">
          <WordMeta word={word} />
        </div>
        <p className="mt-6 text-2xl">{word.tr}</p>
        <button onClick={() => speak(word.example)} className="mt-8 block text-left text-lg leading-relaxed text-ink/80 hover:text-ink">
          <Highlight text={word.example} word={word.word} />
        </button>
      </Sheet>
      <div className="mt-auto grid grid-cols-2 gap-3 pt-8">
        <Button variant="secondary" size="lg" onClick={() => onDone(true)}>
          Zaten biliyorum
        </Button>
        <Button size="lg" onClick={() => onDone(false)}>
          Öğrendim, devam
        </Button>
      </div>
    </div>
  );
}

function QuestionCard({
  word,
  item,
  remaining,
  onAnswered,
  onNext,
}: {
  word: Word;
  item: SessionItem;
  remaining: number;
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
  const score = after?.mastery ?? before;

  return (
    <div className={clsx("pop-in flex flex-1 flex-col", outcome === "wrong" && "shake")}>
      <div className="mb-3 flex items-center justify-between gap-4 text-sm text-muted">
        <span>{TYPE_LABEL[q.type]}</span>
        <span className="flex w-32 items-center gap-2" title="Bu kelimenin doğru bilme skoru">
          <MasteryBar value={score} /> <span className="w-6 text-right tnum">{Math.round(score)}</span>
        </span>
      </div>

      <Sheet remaining={remaining} className="p-6 md:p-8">
        {q.type === "mc_en_tr" && (
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-5xl font-extrabold break-words">{q.prompt}</h2>
            <SpeakButton text={word.word} size={22} />
          </div>
        )}
        {(q.type === "mc_tr_en" || q.type === "type_en") && <h2 className="text-3xl font-semibold md:text-4xl">{q.prompt}</h2>}
        {q.type === "cloze" && (
          <>
            <p className="text-2xl leading-snug md:text-3xl">
              {q.sentence!.split("_____").map((part, i, arr) => (
                <span key={i}>
                  {part}
                  {i < arr.length - 1 &&
                    (outcome ? (
                      <mark className="marker marker-draw font-semibold text-inherit">{word.word}</mark>
                    ) : (
                      <span className="mx-1 inline-block min-w-24 border-b-2 border-accent align-baseline">&nbsp;</span>
                    ))}
                </span>
              ))}
            </p>
            <p className="mt-4 text-muted">İpucu: {word.tr}</p>
          </>
        )}
        {q.type === "listen" && (
          <button
            onClick={() => speak(word.word, 0.8)}
            className="grid size-20 place-items-center rounded-full bg-accent text-white hover:bg-[#1b2b8f]"
            aria-label="Tekrar dinle"
          >
            <Volume2 size={32} />
          </button>
        )}

        <div className="mt-8">
          {q.options ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {q.options.map((opt, i) => {
                const isAnswer = opt === q.answer;
                const isPicked = opt === picked;
                return (
                  <button
                    key={opt}
                    disabled={!!outcome}
                    onClick={() => submit(opt)}
                    className={clsx(
                      "flex min-h-14 items-center gap-3 rounded-lg border px-3.5 py-3 text-left text-lg transition-colors hover:bg-sunk",
                      !outcome && "border-line hover:border-accent hover:text-accent",
                      outcome && isAnswer && "border-good/50",
                      outcome && isPicked && !isAnswer && "border-bad/50",
                      outcome && !isAnswer && !isPicked && "border-line text-muted",
                    )}
                  >
                    <kbd className="grid size-6 shrink-0 place-items-center rounded border border-line font-sans text-xs text-muted">{i + 1}</kbd>
                    <span className="flex-1">
                      <span className={clsx(outcome && isAnswer && "marker marker-draw font-semibold", isPicked && !isAnswer && "redpen")}>{opt}</span>
                    </span>
                    {outcome && isAnswer && <Check size={18} className="shrink-0 text-good" />}
                    {isPicked && !isAnswer && <X size={18} className="shrink-0 text-bad" />}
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
                placeholder="Kelimeyi yaz"
                aria-label="Cevabın"
                className={clsx(
                  "h-14 min-w-0 flex-1 rounded-lg border bg-card px-4 text-2xl font-semibold outline-none",
                  !outcome && "border-line focus:border-accent",
                  outcome === "correct" && "border-good/50",
                  outcome === "almost" && "border-warn/50",
                  outcome === "wrong" && "border-bad/50 text-bad redpen",
                )}
              />
              {!outcome && (
                <Button type="submit" size="lg" className="h-14">
                  Kontrol et
                </Button>
              )}
            </form>
          )}
          {!outcome && (
            <button onClick={() => submit("")} className="mt-4 text-sm font-semibold text-muted hover:text-ink">
              Bilmiyorum, cevabı göster
            </button>
          )}
        </div>
      </Sheet>

      {outcome && after && <Feedback word={word} outcome={outcome} typedAnswer={!q.options} before={before} after={after} onNext={onNext} />}
    </div>
  );
}

function Feedback({
  word,
  outcome,
  typedAnswer,
  before,
  after,
  onNext,
}: {
  word: Word;
  outcome: AnswerOutcome;
  typedAnswer: boolean;
  before: number;
  after: WordProgress;
  onNext: () => void;
}) {
  const delta = Math.round(after.mastery - before);
  const title =
    outcome === "correct" ? (
      <span className="text-good">Doğru</span>
    ) : outcome === "almost" ? (
      <span className="text-warn">Neredeyse, yazımına dikkat</span>
    ) : (
      <span className="text-bad">Yanlış</span>
    );

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-semibold">{title}</span>
        {typedAnswer && (
          <span className="text-lg">
            <Mark draw className="font-semibold">{word.word}</Mark> <span className="text-muted">{word.tr}</span>
          </span>
        )}
      </div>
      <p className="mt-2 text-muted">
        <Highlight text={word.example} word={word.word} />
      </p>
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <div>
          <dt className="text-muted">Skor</dt>
          <dd className="font-semibold tnum">
            {Math.round(before)} → {Math.round(after.mastery)}{" "}
            <span className={delta > 0 ? "text-good" : delta < 0 ? "text-bad" : "text-muted"}>
              ({delta >= 0 ? "+" : ""}
              {delta})
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-muted">Durum</dt>
          <dd className="font-semibold">{STATUS_LABEL[statusOf(after)]}</dd>
        </div>
        <div>
          <dt className="text-muted">Bir dahaki soru</dt>
          <dd className="font-semibold">{relativeDue(after.due)}</dd>
        </div>
      </dl>
      <Button size="lg" className="mt-6 w-full" onClick={onNext}>
        Devam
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
      <div className="pop-in">
        <h2 className="font-display text-3xl font-extrabold">
          {extraMode ? "Pratik yapılacak zayıf kelime yok" : "Bugünlük tekrarların bitti"}
        </h2>
        <p className="mt-3 max-w-prose text-muted">
          Tekrarlar, kelimeleri unutmaya başlamadan hemen önce planlanır. Yarın yeni tekrarların olacak. İstersen şimdi birkaç yeni
          kelime daha öğrenebilirsin.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button onClick={onMore}>5 yeni kelime öğren</Button>
          <Link href="/bugun" className={buttonClass("secondary")}>
            Ana sayfaya dön
          </Link>
        </div>
      </div>
    );
  }

  const acc = results.length ? Math.round((stats.correct / results.length) * 100) : 0;
  return (
    <div className="pop-in">
      <h2 className="font-display text-4xl font-extrabold">Tur bitti</h2>
      <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-3">
        {[
          { k: "Doğru cevap", v: `%${acc}` },
          { k: "Cevap", v: results.length },
          { k: "Puan", v: `+${stats.xp}` },
        ].map((s) => (
          <div key={s.k}>
            <dt className="text-sm text-muted">{s.k}</dt>
            <dd className="font-display text-3xl font-extrabold tnum">{s.v}</dd>
          </div>
        ))}
      </dl>

      <h3 className="mt-10 font-semibold">Kelimelerin son durumu</h3>
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {stats.words.map((w) => {
          const word = getWord(w.wordId)!;
          const mastered = w.after.mastery >= 85;
          return (
            <li key={w.wordId} className="flex items-center gap-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{mastered ? <span className="marker">{word.word}</span> : word.word}</div>
                <div className="truncate text-sm text-muted">{word.tr}</div>
              </div>
              <div className="hidden w-24 sm:block">
                <MasteryBar value={w.after.mastery} />
              </div>
              <div className="w-24 text-right text-sm text-muted">{relativeDue(w.after.due)}</div>
            </li>
          );
        })}
      </ul>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/bugun" className={clsx(buttonClass("primary"), "flex-1")}>
          Bitir
        </Link>
        <Button variant="secondary" className="flex-1" onClick={onMore}>
          5 yeni kelime öğren
        </Button>
        {stats.hard.length > 0 && (
          <Button variant="secondary" className="flex-1" onClick={onExtra}>
            Zorlandıklarımı çalış
          </Button>
        )}
      </div>
    </div>
  );
}

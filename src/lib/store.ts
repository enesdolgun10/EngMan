"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  adjustedNewCount,
  applyAnswer,
  dayKey,
  dueWords,
  markKnown,
  newProgress,
  pickNewWords,
  xpFor,
} from "@/core/engine";
import { uuid } from "@/core/sync";
import type { AnswerOutcome, DailyStat, QuestionType, ReviewLog, UserProfile, WordProgress } from "@/core/types";

/**
 * Sunucuya gönderilmeyi bekleyen değişiklikler. Her değişiklik önce burada
 * işaretlenir; senkron motoru (lib/sync.ts) gönderince temizler.
 */
export interface Pending {
  profile: boolean;
  words: Record<string, true>;
  days: Record<string, true>;
  logs: Record<string, true>;
}

/** Her tablo için "en son bu sunucu zamanına kadar olanı aldım" işareti. */
export interface Cursors {
  profile?: string;
  words?: string;
  logs?: string;
  daily?: string;
}

/**
 * Uygulama durumu. Her şey önce tarayıcıya (localStorage) yazılır; böylece
 * uygulama internetsiz de çalışır. Giriş yapılmışsa lib/sync.ts bunu buluta taşır.
 */
interface State {
  profile: UserProfile | null;
  progress: Record<string, WordProgress>;
  logs: ReviewLog[];
  daily: Record<string, DailyStat>;
  /** Bugün için seçilmiş yeni kelimeler (gün içinde sabit kalır, cihaza özel). */
  plan: { date: string; newWordIds: string[] } | null;

  /** Bu cihazdaki verinin sahibi olan hesap (null = misafir). */
  ownerId: string | null;
  pending: Pending;
  cursors: Cursors;

  setProfile: (p: UserProfile) => void;
  updateProfile: (p: Partial<UserProfile>) => void;
  ensureTodayPlan: () => string[];
  introduce: (wordId: string) => void;
  answer: (wordId: string, type: QuestionType, outcome: AnswerOutcome, ms: number) => WordProgress;
  markKnown: (wordId: string) => void;
  setSuspended: (wordId: string, suspended: boolean) => void;
  resetWord: (wordId: string) => void;
  addExtraNewWords: (n: number) => string[];
  addToPlan: (wordId: string) => void;
  importData: (json: string) => void;
  /** Öğrenme verisini siler (hesap bağlantısı ve senkron işaretleri de sıfırlanır). */
  resetAll: () => void;
}

export const MAX_LOGS = 3000;

export const emptyPending = (): Pending => ({ profile: false, words: {}, days: {}, logs: {} });

/** Var olan her şeyi "gönderilecek" olarak işaretler (misafir verisi hesaba aktarılırken). */
export function allPending(s: Pick<State, "profile" | "progress" | "logs" | "daily">): Pending {
  return {
    profile: !!s.profile,
    words: Object.fromEntries(Object.keys(s.progress).map((k) => [k, true as const])),
    days: Object.fromEntries(Object.keys(s.daily).map((k) => [k, true as const])),
    logs: Object.fromEntries(s.logs.flatMap((l) => (l.id ? [[l.id, true as const]] : []))),
  };
}

function mark(p: Pending, m: { profile?: boolean; words?: string[]; days?: string[]; logs?: string[] }): Pending {
  const add = (rec: Record<string, true>, ids?: string[]) => {
    if (!ids?.length) return rec;
    const out = { ...rec };
    for (const id of ids) out[id] = true;
    return out;
  };
  return {
    profile: p.profile || !!m.profile,
    words: add(p.words, m.words),
    days: add(p.days, m.days),
    logs: add(p.logs, m.logs),
  };
}

function bumpDaily(daily: Record<string, DailyStat>, now: number, patch: Partial<DailyStat>) {
  const key = dayKey(now);
  const cur = daily[key] ?? { date: key, answered: 0, correct: 0, newWords: 0, xp: 0 };
  return {
    key,
    daily: {
      ...daily,
      [key]: {
        ...cur,
        answered: cur.answered + (patch.answered ?? 0),
        correct: cur.correct + (patch.correct ?? 0),
        newWords: cur.newWords + (patch.newWords ?? 0),
        xp: cur.xp + (patch.xp ?? 0),
      },
    },
  };
}

const blank = {
  profile: null,
  progress: {},
  logs: [],
  daily: {},
  plan: null,
  ownerId: null,
  cursors: {},
};

export const useStore = create<State>()(
  persist(
    (set, get) => {
      /** Bir kelimenin kaydını değiştirir: zaman damgası + gönderilecek işareti. */
      const putWord = (wp: WordProgress, now: number, daily?: { key: string; daily: Record<string, DailyStat> }) => {
        set({
          progress: { ...get().progress, [wp.wordId]: { ...wp, updatedAt: now } },
          ...(daily ? { daily: daily.daily } : {}),
          pending: mark(get().pending, { words: [wp.wordId], days: daily ? [daily.key] : [] }),
        });
      };

      return {
        ...blank,
        pending: emptyPending(),

        setProfile: (profile) =>
          set({ profile: { ...profile, updatedAt: Date.now() }, plan: null, pending: mark(get().pending, { profile: true }) }),

        updateProfile: (p) => {
          const cur = get().profile;
          if (!cur) return;
          const interestsChanged =
            p.interests && p.interests.slice().sort().join() !== cur.interests.slice().sort().join();
          const shouldReplan =
            interestsChanged || p.interestRatio !== undefined || p.level !== undefined || p.dailyNewWords !== undefined;
          const plan = get().plan;
          set({
            profile: { ...cur, ...p, updatedAt: Date.now() },
            pending: mark(get().pending, { profile: true }),
            // Bugünün henüz başlanmamış yeni kelimelerini yeni ayarlara göre yeniden seç
            plan: shouldReplan && plan ? { ...plan, newWordIds: plan.newWordIds.filter((id) => get().progress[id]) } : plan,
          });
          if (shouldReplan && plan) get().ensureTodayPlan();
        },

        ensureTodayPlan: () => {
          const { profile, progress, plan } = get();
          if (!profile) return [];
          const now = Date.now();
          const today = dayKey(now);
          const existing = plan && plan.date === today ? plan.newWordIds : [];
          const target = adjustedNewCount(profile, dueWords(progress, now).length);
          if (existing.length >= target) return existing;
          const missing = target - existing.length;
          const extra = pickNewWords(
            profile,
            progress,
            missing,
            `${today}-${profile.createdAt}-${existing.length}`,
            new Set(existing),
          );
          const ids = [...existing, ...extra];
          set({ plan: { date: today, newWordIds: ids } });
          return ids;
        },

        introduce: (wordId) => {
          const { progress, daily } = get();
          if (progress[wordId]) return;
          const now = Date.now();
          putWord(newProgress(wordId, now), now, bumpDaily(daily, now, { newWords: 1 }));
        },

        answer: (wordId, type, outcome, ms) => {
          const now = Date.now();
          const { progress, logs, daily, pending } = get();
          const prev = progress[wordId] ?? newProgress(wordId, now);
          const next = { ...applyAnswer(prev, type, outcome, ms, now), updatedAt: now };
          const id = uuid();
          const log: ReviewLog = {
            id,
            wordId,
            at: now,
            type,
            outcome,
            ms,
            masteryBefore: prev.mastery,
            masteryAfter: next.mastery,
          };
          const d = bumpDaily(daily, now, {
            answered: 1,
            correct: outcome === "wrong" ? 0 : 1,
            xp: xpFor(type, outcome),
          });
          set({
            progress: { ...progress, [wordId]: next },
            logs: [...logs, log].slice(-MAX_LOGS),
            daily: d.daily,
            pending: mark(pending, { words: [wordId], days: [d.key], logs: [id] }),
          });
          return next;
        },

        markKnown: (wordId) => {
          const now = Date.now();
          putWord(markKnown(get().progress[wordId], wordId, now), now);
        },

        setSuspended: (wordId, suspended) => {
          const now = Date.now();
          const p = get().progress[wordId] ?? newProgress(wordId, now);
          putWord({ ...p, suspended }, now);
        },

        resetWord: (wordId) => {
          const now = Date.now();
          putWord(newProgress(wordId, now), now);
        },

        addExtraNewWords: (n) => {
          const { profile, progress, plan } = get();
          if (!profile) return [];
          const today = dayKey(Date.now());
          const existing = plan && plan.date === today ? plan.newWordIds : [];
          const extra = pickNewWords(
            profile,
            progress,
            n,
            `${today}-extra-${existing.length}-${Date.now()}`,
            new Set(existing),
          );
          set({ plan: { date: today, newWordIds: [...existing, ...extra] } });
          return extra;
        },

        addToPlan: (wordId) => {
          const { plan, progress } = get();
          if (progress[wordId]) return;
          const today = dayKey(Date.now());
          const existing = plan && plan.date === today ? plan.newWordIds : [];
          if (existing.includes(wordId)) return;
          set({ plan: { date: today, newWordIds: [wordId, ...existing] } });
        },

        importData: (json) => {
          const data = JSON.parse(json);
          if (!data || typeof data !== "object" || !data.progress) throw new Error("Geçersiz yedek dosyası");
          // Yedekten gelen her şey "şimdi değişti" sayılır ki buluttaki eski hâlin üstüne yazılsın.
          const now = Date.now();
          const progress: Record<string, WordProgress> = {};
          for (const [k, v] of Object.entries(data.progress as Record<string, WordProgress>)) {
            progress[k] = { ...v, updatedAt: now };
          }
          const logs: ReviewLog[] = (data.logs ?? []).map((l: ReviewLog) => ({ ...l, id: l.id ?? uuid() }));
          const next = {
            profile: data.profile ? { ...data.profile, updatedAt: now } : null,
            progress,
            logs,
            daily: data.daily ?? {},
          };
          set({ ...next, plan: null, pending: allPending(next) });
        },

        resetAll: () => set({ ...blank, pending: emptyPending() }),
      };
    },
    {
      name: "engman-v1",
      version: 2,
      migrate: (persisted, version) => {
        const s = persisted as Partial<State>;
        if (version < 2) {
          // v2: senkron alanları + cevap kayıtlarına kimlik
          s.logs = (s.logs ?? []).map((l) => ({ ...l, id: l.id ?? uuid() }));
          s.ownerId = null;
          s.pending = emptyPending();
          s.cursors = {};
        }
        return s as State;
      },
    },
  ),
);

/** localStorage yüklenene kadar beklemek için (SSR ile uyumsuzluğu önler). */
export function useHydrated() {
  return useSyncExternalStore(
    (cb) => useStore.persist.onFinishHydration(cb),
    () => useStore.persist.hasHydrated(),
    () => false,
  );
}

/**
 * Cihazlar arası senkronizasyonun saf (React'ten ve Supabase'den bağımsız)
 * kısmı: veritabanı satırı <-> uygulama nesnesi dönüşümleri ve birleştirme
 * kuralları. Mobil uygulamada da aynen kullanılabilir.
 *
 * Kurallar (sunucudaki tetikleyicilerle aynı):
 *   - Profil ve kelime ilerlemesi: updatedAt'i büyük olan kazanır.
 *   - Günlük sayaçlar: alan alan büyük olan tutulur.
 *   - Cevap geçmişi: yalnızca eklenir, id ile tekilleştirilir.
 */
import type { AnswerOutcome, CEFRLevel, DailyStat, QuestionType, ReviewLog, UserProfile, WordProgress } from "./types.ts";

// ------------------------------------------------------------------ satırlar

export interface ProfileRow {
  user_id: string;
  name: string;
  level: CEFRLevel;
  interests: string[];
  interest_ratio: number;
  daily_new_words: number;
  daily_review_limit: number;
  created_at: number;
  updated_at: number;
  server_updated_at?: string;
}

export interface ProgressRow {
  user_id: string;
  word_id: string;
  mastery: number;
  due: number;
  interval_days: number;
  correct: number;
  wrong: number;
  streak: number;
  lapses: number;
  introduced_at: number;
  last_reviewed_at: number | null;
  known: boolean;
  suspended: boolean;
  updated_at: number;
  server_updated_at?: string;
}

export interface LogRow {
  id: string;
  user_id: string;
  word_id: string;
  at: number;
  type: QuestionType;
  outcome: AnswerOutcome;
  ms: number;
  mastery_before: number;
  mastery_after: number;
  server_updated_at?: string;
}

export interface DailyRow {
  user_id: string;
  day: string;
  answered: number;
  correct: number;
  new_words: number;
  xp: number;
  server_updated_at?: string;
}

const int = (n: number) => Math.round(n);

export const profileToRow = (p: UserProfile, userId: string): ProfileRow => ({
  user_id: userId,
  name: p.name,
  level: p.level,
  interests: p.interests,
  interest_ratio: p.interestRatio,
  daily_new_words: p.dailyNewWords,
  daily_review_limit: p.dailyReviewLimit,
  created_at: int(p.createdAt),
  updated_at: int(p.updatedAt ?? 0),
});

export const rowToProfile = (r: ProfileRow): UserProfile => ({
  name: r.name,
  level: r.level,
  interests: r.interests ?? [],
  // real sütunu 0.7'yi 0.699999988 gibi döndürebilir
  interestRatio: Math.round(Number(r.interest_ratio) * 100) / 100,
  dailyNewWords: Number(r.daily_new_words),
  dailyReviewLimit: Number(r.daily_review_limit),
  createdAt: Number(r.created_at),
  updatedAt: Number(r.updated_at),
});

export const progressToRow = (p: WordProgress, userId: string): ProgressRow => ({
  user_id: userId,
  word_id: p.wordId,
  mastery: p.mastery,
  due: int(p.due),
  interval_days: p.intervalDays,
  correct: p.correct,
  wrong: p.wrong,
  streak: p.streak,
  lapses: p.lapses,
  introduced_at: int(p.introducedAt),
  last_reviewed_at: p.lastReviewedAt === null ? null : int(p.lastReviewedAt),
  known: !!p.known,
  suspended: !!p.suspended,
  updated_at: int(p.updatedAt ?? 0),
});

export const rowToProgress = (r: ProgressRow): WordProgress => ({
  wordId: r.word_id,
  mastery: Number(r.mastery),
  due: Number(r.due),
  intervalDays: Number(r.interval_days),
  correct: r.correct,
  wrong: r.wrong,
  streak: r.streak,
  lapses: r.lapses,
  introducedAt: Number(r.introduced_at),
  lastReviewedAt: r.last_reviewed_at === null ? null : Number(r.last_reviewed_at),
  ...(r.known ? { known: true } : {}),
  ...(r.suspended ? { suspended: true } : {}),
  updatedAt: Number(r.updated_at),
});

export const logToRow = (l: ReviewLog, userId: string): LogRow => ({
  id: l.id ?? uuid(),
  user_id: userId,
  word_id: l.wordId,
  at: int(l.at),
  type: l.type,
  outcome: l.outcome,
  ms: int(l.ms),
  mastery_before: l.masteryBefore,
  mastery_after: l.masteryAfter,
});

export const rowToLog = (r: LogRow): ReviewLog => ({
  id: r.id,
  wordId: r.word_id,
  at: Number(r.at),
  type: r.type,
  outcome: r.outcome,
  ms: r.ms,
  masteryBefore: Number(r.mastery_before),
  masteryAfter: Number(r.mastery_after),
});

export const dailyToRow = (d: DailyStat, userId: string): DailyRow => ({
  user_id: userId,
  day: d.date,
  answered: d.answered,
  correct: d.correct,
  new_words: d.newWords,
  xp: d.xp,
});

export const rowToDaily = (r: DailyRow): DailyStat => ({
  date: r.day,
  answered: r.answered,
  correct: r.correct,
  newWords: r.new_words,
  xp: r.xp,
});

// ----------------------------------------------------------- birleştirme

/** Profil: yeni olan kazanır; eşitlikte sunucudaki. */
export function mergeProfile(local: UserProfile | null, remote: UserProfile | null): UserProfile | null {
  if (!remote) return local;
  if (!local) return remote;
  return (local.updatedAt ?? 0) > (remote.updatedAt ?? 0) ? local : remote;
}

/**
 * Sunucudan gelen kelime ilerlemelerini yerel kayıtlara işler.
 * Yerelde daha yeni olan kayıt korunur (zaten gönderilmeyi bekliyordur).
 */
export function mergeProgress(
  local: Record<string, WordProgress>,
  remote: WordProgress[],
): { progress: Record<string, WordProgress>; changed: number } {
  let changed = 0;
  const out = { ...local };
  for (const r of remote) {
    const l = out[r.wordId];
    if (!l || (r.updatedAt ?? 0) > (l.updatedAt ?? 0)) {
      out[r.wordId] = r;
      changed++;
    }
  }
  return { progress: changed ? out : local, changed };
}

/** Günlük sayaçlar: alan alan büyük olan. */
export function mergeDaily(local: Record<string, DailyStat>, remote: DailyStat[]): Record<string, DailyStat> {
  if (!remote.length) return local;
  const out = { ...local };
  for (const r of remote) {
    const l = out[r.date];
    out[r.date] = l
      ? {
          date: r.date,
          answered: Math.max(l.answered, r.answered),
          correct: Math.max(l.correct, r.correct),
          newWords: Math.max(l.newWords, r.newWords),
          xp: Math.max(l.xp, r.xp),
        }
      : r;
  }
  return out;
}

/** Cevap geçmişi: id ile birleşim, zamana göre sıralı, en fazla `max` kayıt. */
export function mergeLogs(local: ReviewLog[], remote: ReviewLog[], max: number): ReviewLog[] {
  if (!remote.length) return local;
  const seen = new Set(local.map((l) => l.id));
  const added = remote.filter((r) => r.id && !seen.has(r.id));
  if (!added.length) return local;
  return [...local, ...added].sort((a, b) => a.at - b.at).slice(-max);
}

// ----------------------------------------------------------------- yardımcı

/**
 * uuid v4. crypto.randomUUID yalnızca güvenli bağlamda (https/localhost) var;
 * telefondan yerel ağ adresiyle (http://192.168...) açıldığında da çalışsın diye.
 */
export function uuid(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) {
    try {
      return c.randomUUID();
    } catch {
      /* güvenli olmayan bağlam */
    }
  }
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * EngMan çekirdek tipleri.
 * Bu klasör (src/core) React'e bağımlı değildir; ileride mobil uygulamada
 * (React Native) aynen kullanılabilir.
 */

export type CEFRLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export const LEVELS: CEFRLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export type PartOfSpeech = "n" | "v" | "adj" | "adv" | "phr";

export interface Category {
  id: string;
  label: string;
  emoji: string;
  description: string;
}

export interface Word {
  id: string; // "software:deploy"
  word: string;
  pos: PartOfSpeech;
  level: CEFRLevel;
  tr: string; // Türkçe anlam(lar), "/" ile ayrılmış
  example: string; // İngilizce örnek cümle (kelimeyi içerir)
  category: string;
}

/** Bir kelimenin kullanıcıya özel öğrenme durumu. */
export interface WordProgress {
  wordId: string;
  /** 0-100 arası "doğru bilme skoru". */
  mastery: number;
  /** Bir sonraki sorulma zamanı (ms). */
  due: number;
  /** Mevcut tekrar aralığı (gün). */
  intervalDays: number;
  correct: number;
  wrong: number;
  /** Art arda doğru sayısı. */
  streak: number;
  lapses: number;
  introducedAt: number;
  lastReviewedAt: number | null;
  /** Kullanıcı "zaten biliyorum" dedi. */
  known?: boolean;
  /** Kullanıcı bu kelimeyi havuzdan çıkardı. */
  suspended?: boolean;
  /** Son değişiklik zamanı (ms). Cihazlar arası senkronda en yeni olan kazanır. */
  updatedAt?: number;
}

export type QuestionType =
  | "learn" // ilk tanışma kartı (soru değil)
  | "mc_en_tr" // İngilizce kelime -> Türkçe anlam seç
  | "mc_tr_en" // Türkçe anlam -> İngilizce kelime seç
  | "cloze" // cümlede boşluk -> kelime seç
  | "type_en" // Türkçe anlam -> kelimeyi yaz
  | "listen"; // dinle -> kelimeyi yaz

export interface Question {
  id: string;
  type: QuestionType;
  wordId: string;
  prompt: string;
  sentence?: string;
  options?: string[];
  answer: string;
}

export type AnswerOutcome = "correct" | "almost" | "wrong";

export interface ReviewLog {
  /** Senkron için benzersiz kimlik (uuid). */
  id?: string;
  wordId: string;
  at: number;
  type: QuestionType;
  outcome: AnswerOutcome;
  ms: number;
  masteryBefore: number;
  masteryAfter: number;
}

export interface UserProfile {
  name: string;
  level: CEFRLevel;
  interests: string[];
  /** Yeni kelimelerin ne kadarı ilgi alanlarından gelsin (0-1). */
  interestRatio: number;
  /** Günde kaç yeni kelime. */
  dailyNewWords: number;
  /** Günde en fazla kaç tekrar. */
  dailyReviewLimit: number;
  createdAt: number;
  /** Son değişiklik zamanı (ms). */
  updatedAt?: number;
}

export interface DailyStat {
  date: string; // YYYY-MM-DD
  answered: number;
  correct: number;
  newWords: number;
  xp: number;
}

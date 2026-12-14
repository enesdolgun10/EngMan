/**
 * EngMan öğrenme motoru.
 *
 * 1) Kelime havuzu: Yeni kelimeler, kullanıcının ilgi alanlarından
 *    (profile.interestRatio oranında) ve alan dışından (genel + seçilmemiş
 *    alanlar) seçilir. Kullanıcının seviyesine yakın kelimeler öne çıkar.
 *
 * 2) Doğru bilme skoru (mastery, 0-100): Her cevap skoru günceller.
 *    Zor soru tipleri ve hızlı cevaplar daha çok puan kazandırır;
 *    yanlış cevap skoru düşürür.
 *
 * 3) Sorulma sıklığı: Bir sonraki sorulma aralığı doğrudan skordan
 *    hesaplanır. Skor yükseldikçe aralık üstel olarak uzar, yani kelime
 *    daha seyrek sorulur. (0 → 1 gün, 50 → ~6 gün, 85 → ~24 gün, 100 → ~44 gün)
 *
 * 4) Soru zorluğu skorla artar: önce çoktan seçmeli, sonra cümlede boşluk
 *    doldurma, en sonda yazarak ve dinleyerek hatırlama.
 */
import { WORDS, WORDS_BY_ID } from "./data/words.ts";
import {
  LEVELS,
  type AnswerOutcome,
  type CEFRLevel,
  type Question,
  type QuestionType,
  type UserProfile,
  type Word,
  type WordProgress,
} from "./types.ts";

export const DAY = 24 * 60 * 60 * 1000;

// ───────────────────────── Zaman & rastgelelik ─────────────────────────

export function dayKey(ts: number): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function endOfDay(ts: number): number {
  return startOfDay(ts) + DAY - 1;
}

/** Tohumlu (deterministik) rastgele sayı üreteci. */
export function rng(seed: string | number): () => number {
  let h = 1779033703;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function weightedPick<T>(items: T[], weight: (t: T) => number, rand: () => number): T | undefined {
  const total = items.reduce((s, it) => s + weight(it), 0);
  if (total <= 0) return items[0];
  let r = rand() * total;
  for (const it of items) {
    r -= weight(it);
    if (r <= 0) return it;
  }
  return items[items.length - 1];
}

// ───────────────────────── Skor & aralık ─────────────────────────

export const MASTERED_AT = 85;

export type WordStatus = "new" | "learning" | "reviewing" | "mastered";

export function statusOf(p: WordProgress | undefined): WordStatus {
  if (!p) return "new";
  if (p.mastery >= MASTERED_AT) return "mastered";
  if (p.mastery >= 40) return "reviewing";
  return "learning";
}

export const STATUS_LABEL: Record<WordStatus, string> = {
  new: "Yeni",
  learning: "Öğreniliyor",
  reviewing: "Pekiştiriliyor",
  mastered: "Öğrenildi",
};

/** Skordan tekrar aralığı (gün). Skor arttıkça kelime daha seyrek sorulur. */
export function intervalFromMastery(mastery: number, lapses = 0): number {
  const base = 0.8 * Math.exp(mastery / 25);
  const lapsePenalty = 1 / (1 + 0.15 * lapses);
  return Math.max(1, base * lapsePenalty);
}

/** Soru tiplerinin zorluk katsayısı. */
export const DIFFICULTY: Record<QuestionType, number> = {
  learn: 0,
  mc_en_tr: 1,
  mc_tr_en: 1.15,
  cloze: 1.3,
  type_en: 1.6,
  listen: 1.6,
};

export function xpFor(type: QuestionType, outcome: AnswerOutcome): number {
  if (outcome === "wrong") return 1;
  const base = Math.round(10 * DIFFICULTY[type]);
  return outcome === "almost" ? Math.round(base / 2) : base;
}

export function newProgress(wordId: string, now: number): WordProgress {
  return {
    wordId,
    mastery: 0,
    due: now,
    intervalDays: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    lapses: 0,
    introducedAt: now,
    lastReviewedAt: null,
  };
}

/**
 * Bir cevabın ardından kelimenin yeni durumunu hesaplar.
 * Aynı gün içinde tekrar doğru bilmek az puan kazandırır (ezber değil,
 * zamana yayılmış hatırlama ödüllendirilir).
 */
export function applyAnswer(
  prev: WordProgress,
  type: QuestionType,
  outcome: AnswerOutcome,
  ms: number,
  now: number,
): WordProgress {
  const p = { ...prev };
  const sameDayRepeat =
    p.lastReviewedAt !== null && startOfDay(p.lastReviewedAt) === startOfDay(now) && p.streak > 0;

  if (outcome === "wrong") {
    p.mastery = Math.max(0, p.mastery - (10 + p.mastery * 0.3));
    p.wrong += 1;
    p.lapses += p.correct > 0 ? 1 : 0;
    p.streak = 0;
    p.intervalDays = 1;
    p.due = startOfDay(now) + DAY; // yarın tekrar sor
  } else {
    const speed = ms < 4000 ? 1.15 : ms < 9000 ? 1 : 0.8;
    let gain = 14 * DIFFICULTY[type] * speed * (1 - p.mastery / 115);
    if (outcome === "almost") gain *= 0.5;
    if (sameDayRepeat) gain *= 0.35;
    p.mastery = Math.min(100, p.mastery + Math.max(1, gain));
    p.correct += 1;
    p.streak += 1;
    p.intervalDays = intervalFromMastery(p.mastery, p.lapses);
    // Aynı günü dolduran yükleri dağıtmak için küçük bir sapma (±%10)
    const fuzz = 1 + (rng(p.wordId + now)() - 0.5) * 0.2;
    const days = Math.max(1, Math.round(p.intervalDays * fuzz));
    p.due = startOfDay(now) + days * DAY;
  }
  p.mastery = Math.round(p.mastery * 10) / 10;
  p.lastReviewedAt = now;
  return p;
}

/** "Zaten biliyorum" → yüksek skorla başlar, ileride bir kez kontrol edilir. */
export function markKnown(prev: WordProgress | undefined, wordId: string, now: number): WordProgress {
  const p = prev ? { ...prev } : newProgress(wordId, now);
  p.mastery = Math.max(p.mastery, MASTERED_AT);
  p.known = true;
  p.intervalDays = intervalFromMastery(p.mastery, p.lapses);
  p.due = startOfDay(now) + Math.round(p.intervalDays) * DAY;
  p.lastReviewedAt = now;
  return p;
}

// ───────────────────────── Kelime havuzu seçimi ─────────────────────────

function levelWeight(word: CEFRLevel, user: CEFRLevel): number {
  const d = LEVELS.indexOf(word) - LEVELS.indexOf(user);
  if (d === 0) return 1;
  if (d === -1) return 0.55;
  if (d === 1) return 0.45;
  if (d === -2) return 0.15;
  if (d === 2) return 0.12;
  return 0.03;
}

export interface PoolInfo {
  interestTotal: number;
  interestRemaining: number;
  otherTotal: number;
  otherRemaining: number;
}

export function poolInfo(profile: UserProfile, progress: Record<string, WordProgress>): PoolInfo {
  const info: PoolInfo = { interestTotal: 0, interestRemaining: 0, otherTotal: 0, otherRemaining: 0 };
  for (const w of WORDS) {
    const inInterest = profile.interests.includes(w.category);
    if (inInterest) {
      info.interestTotal++;
      if (!progress[w.id]) info.interestRemaining++;
    } else {
      info.otherTotal++;
      if (!progress[w.id]) info.otherRemaining++;
    }
  }
  return info;
}

/**
 * Bugünün yeni kelimelerini seçer.
 * - count * interestRatio kadarı ilgi alanlarından (alanlar arasında sırayla),
 * - kalanı alan dışından (genel kelimeler 2 kat ağırlıklı).
 * Bir grup biterse diğerinden tamamlanır.
 */
export function pickNewWords(
  profile: UserProfile,
  progress: Record<string, WordProgress>,
  count: number,
  seed: string,
  exclude: Set<string> = new Set(),
): string[] {
  const rand = rng(seed);
  // Aynı kelime başka bir alanda çalışılıyorsa yeniden "yeni" diye sorulmasın
  const knownText = new Set([...Object.keys(progress), ...exclude].map((id) => id.slice(id.indexOf(":") + 1)));
  const available = WORDS.filter((w) => !knownText.has(w.word));
  const taken = new Set<string>();
  const result: string[] = [];

  const interestCats = shuffle(profile.interests, rand);
  const byCat = new Map<string, Word[]>();
  for (const w of available) {
    if (!byCat.has(w.category)) byCat.set(w.category, []);
    byCat.get(w.category)!.push(w);
  }
  // Aynı İngilizce kelime iki alanda varsa ikisini birden aynı gün verme
  const takenText = new Set<string>();

  const pickFrom = (words: Word[], extraWeight: (w: Word) => number = () => 1) => {
    const pool = words.filter((w) => !taken.has(w.id) && !takenText.has(w.word));
    const w = weightedPick(pool, (x) => levelWeight(x.level, profile.level) * extraWeight(x), rand);
    if (w) {
      taken.add(w.id);
      takenText.add(w.word);
      result.push(w.id);
    }
    return w;
  };

  const interestWords = () => interestCats.flatMap((c) => byCat.get(c) ?? []);
  const otherWords = () => available.filter((w) => !profile.interests.includes(w.category));

  const wantInterest = interestCats.length ? Math.round(count * profile.interestRatio) : 0;
  let catIdx = 0;
  let guard = 0;
  while (result.length < wantInterest && guard++ < count * 4) {
    // Alanlar arasında sırayla (dengeli dağılım)
    const cat = interestCats[catIdx++ % interestCats.length];
    if (!pickFrom(byCat.get(cat) ?? [])) {
      if (!pickFrom(interestWords())) break;
    }
  }
  while (result.length < count) {
    if (!pickFrom(otherWords(), (w) => (w.category === "general" ? 2 : 1))) {
      if (!pickFrom(interestWords())) break;
    }
  }
  return shuffle(result, rand);
}

// ───────────────────────── Günlük oturum ─────────────────────────

export interface SessionItem {
  key: string;
  wordId: string;
  kind: "learn" | "question";
  /** Yanlış sonrası tekrar mı? */
  retry?: boolean;
}

/** Tekrar önceliği: ne kadar gecikmişse ve skoru ne kadar düşükse o kadar önce. */
export function reviewPriority(p: WordProgress, now: number): number {
  const overdueDays = (now - p.due) / DAY;
  const relOverdue = overdueDays / Math.max(1, p.intervalDays);
  return relOverdue + (1 - p.mastery / 100);
}

export function dueWords(progress: Record<string, WordProgress>, now: number): WordProgress[] {
  const limit = endOfDay(now);
  return Object.values(progress)
    // Alanı henüz yüklenmemiş kelime sorulamaz
    .filter((p) => WORDS_BY_ID.has(p.wordId) && !p.suspended && p.due <= limit && p.introducedAt < startOfDay(now) + DAY)
    .sort((a, b) => reviewPriority(b, now) - reviewPriority(a, now));
}

/**
 * Tekrar yükü çok birikmişse yeni kelime sayısı otomatik azalır,
 * böylece kullanıcı boğulmaz.
 */
export function adjustedNewCount(profile: UserProfile, dueCount: number): number {
  if (dueCount > profile.dailyReviewLimit * 1.5) return Math.ceil(profile.dailyNewWords / 3);
  if (dueCount > profile.dailyReviewLimit) return Math.ceil(profile.dailyNewWords / 2);
  return profile.dailyNewWords;
}

export function buildSession(
  reviewIds: string[],
  newIds: string[],
  rand: () => number = Math.random,
): SessionItem[] {
  const items: SessionItem[] = [];
  const pending: { id: string; wait: number }[] = [];
  let n = 0;

  const push = (it: SessionItem) => {
    items.push(it);
    for (const p of pending) p.wait--;
    // Bekleme süresi dolan yeni kelime sorularını sırayla ekle
    let i = pending.findIndex((p) => p.wait <= 0);
    while (i !== -1) {
      const [p] = pending.splice(i, 1);
      items.push({ key: `q-${p.id}-${n++}`, wordId: p.id, kind: "question" });
      for (const o of pending) o.wait--;
      i = pending.findIndex((o) => o.wait <= 0);
    }
  };

  const reviews = [...reviewIds];
  const news = [...newIds];
  // 2 tekrar + 1 yeni kelime şeklinde harmanla
  while (reviews.length || news.length) {
    for (let i = 0; i < 2 && reviews.length; i++) {
      const id = reviews.shift()!;
      push({ key: `r-${id}`, wordId: id, kind: "question" });
    }
    if (news.length) {
      const id = news.shift()!;
      push({ key: `l-${id}`, wordId: id, kind: "learn" });
      // Yeni kelimenin ilk sorusu 1-2 adım sonra gelir (kısa süreli hafızayı zorlar)
      pending.push({ id, wait: 1 + Math.floor(rand() * 2) });
    }
  }
  // Kalan sorular sona
  for (const p of pending) items.push({ key: `q-${p.id}-${n++}`, wordId: p.id, kind: "question" });
  return items;
}

// ───────────────────────── Soru üretimi ─────────────────────────

const BANDS: { min: number; types: QuestionType[] }[] = [
  { min: 75, types: ["type_en", "listen", "cloze"] },
  { min: 55, types: ["cloze", "type_en"] },
  { min: 35, types: ["mc_tr_en", "cloze"] },
  { min: 15, types: ["mc_en_tr", "mc_tr_en"] },
  { min: 0, types: ["mc_en_tr"] },
];

export function chooseQuestionType(
  mastery: number,
  opts: { retry?: boolean; canSpeak?: boolean; rand?: () => number } = {},
): QuestionType {
  const rand = opts.rand ?? Math.random;
  let idx = BANDS.findIndex((b) => mastery >= b.min);
  if (opts.retry) idx = Math.min(BANDS.length - 1, idx + 1); // yanlıştan sonra bir kademe kolay
  let types = BANDS[idx].types;
  if (!opts.canSpeak) types = types.filter((t) => t !== "listen");
  return types[Math.floor(rand() * types.length)];
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Örnek cümlede kelimeyi (çekimli hâli dahil) boşlukla değiştirir. */
export function makeCloze(word: Word): { sentence: string; answer: string } | null {
  const parts = word.word.split(" ");
  // Phrasal verb'lerde ilk kelime çekimlenebilir (come up with → came up with): yalnızca tam eşleşme
  const re =
    parts.length > 1
      ? new RegExp(`\\b${escapeRegExp(word.word)}\\b`, "i")
      : new RegExp(`\\b${escapeRegExp(word.word.replace(/e$/, ""))}[a-z]*\\b`, "i");
  const m = word.example.match(re);
  if (!m || m.index === undefined) return null;
  return {
    sentence: word.example.slice(0, m.index) + "_____" + word.example.slice(m.index + m[0].length),
    answer: m[0],
  };
}

function distractors(word: Word, field: "word" | "tr", n: number, rand: () => number): string[] {
  const correct = word[field].toLowerCase();
  const scored = WORDS.filter((w) => w.id !== word.id && w[field].toLowerCase() !== correct && w.word !== word.word).map(
    (w) => {
      let score = rand();
      if (w.pos === word.pos) score += 1.2; // aynı tür (isim/fiil...) daha zor şık
      if (w.category === word.category) score += 0.6;
      if (Math.abs(LEVELS.indexOf(w.level) - LEVELS.indexOf(word.level)) <= 1) score += 0.4;
      return { w, score };
    },
  );
  scored.sort((a, b) => b.score - a.score);
  const out: string[] = [];
  for (const { w } of scored) {
    const v = w[field];
    if (!out.some((o) => o.toLowerCase() === v.toLowerCase())) out.push(v);
    if (out.length >= n) break;
  }
  return out;
}

export function buildQuestion(word: Word, type: QuestionType, rand: () => number = Math.random): Question {
  const base = { id: `${word.id}-${type}-${Math.floor(rand() * 1e9)}`, wordId: word.id, type };
  switch (type) {
    case "mc_en_tr":
      return {
        ...base,
        prompt: word.word,
        options: shuffle([word.tr, ...distractors(word, "tr", 3, rand)], rand),
        answer: word.tr,
      };
    case "mc_tr_en":
      return {
        ...base,
        prompt: word.tr,
        options: shuffle([word.word, ...distractors(word, "word", 3, rand)], rand),
        answer: word.word,
      };
    case "cloze": {
      const c = makeCloze(word);
      if (!c) return buildQuestion(word, "mc_tr_en", rand);
      return {
        ...base,
        prompt: word.tr,
        sentence: c.sentence,
        options: shuffle([word.word, ...distractors(word, "word", 3, rand)], rand),
        // Şıklarda sözlük hâli gösterilir; cevap da sözlük hâlidir
        answer: word.word,
      };
    }
    case "type_en":
      return { ...base, prompt: word.tr, answer: word.word };
    case "listen":
      return { ...base, prompt: "Duyduğun kelimeyi yaz", answer: word.word };
    default:
      return { ...base, prompt: word.word, answer: word.word };
  }
}

// ───────────────────────── Cevap kontrolü ─────────────────────────

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[’']/g, "'")
    .replace(/[^a-z' -]/g, "")
    .replace(/\s+/g, " ");
}

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Yazılı cevap: tam doğru, küçük yazım hatası ("almost") veya yanlış. */
export function checkTyped(input: string, answer: string): AnswerOutcome {
  const a = normalize(input);
  const b = normalize(answer);
  if (!a) return "wrong";
  if (a === b) return "correct";
  const allowed = b.length >= 8 ? 2 : b.length >= 5 ? 1 : 0;
  return levenshtein(a, b) <= allowed ? "almost" : "wrong";
}

// ───────────────────────── Seviye tespiti ─────────────────────────

/** Seviye testi için her seviyeden 3 kelime. */
export function placementWords(seed = "placement"): Word[] {
  const rand = rng(seed);
  const out: Word[] = [];
  for (const lvl of ["A1", "A2", "B1", "B2", "C1"] as CEFRLevel[]) {
    const pool = WORDS.filter((w) => w.level === lvl && w.pos !== "phr");
    out.push(...shuffle(pool, rand).slice(0, 3));
  }
  return out;
}

/** Her seviyede en az 2/3 bilinen en yüksek ardışık seviye. */
export function estimateLevel(known: Set<string>, words: Word[]): CEFRLevel {
  let level: CEFRLevel = "A1";
  for (const lvl of ["A1", "A2", "B1", "B2", "C1"] as CEFRLevel[]) {
    const ws = words.filter((w) => w.level === lvl);
    const k = ws.filter((w) => known.has(w.id)).length;
    if (ws.length && k >= Math.ceil(ws.length * 0.66)) {
      const next = LEVELS[Math.min(LEVELS.indexOf(lvl) + 1, LEVELS.length - 1)];
      level = next;
    } else break;
  }
  // Rahatça bilinen son seviyenin bir üstü, öğrenme seviyesi olur
  return level;
}

export function getWord(id: string): Word | undefined {
  return WORDS_BY_ID.get(id);
}

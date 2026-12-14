/**
 * Kelime üretiminin ortak parçaları: Gemini istekleri, yerel kontroller,
 * ikinci modelle denetim ve havuza yazma.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATEGORIES, GENERAL_CATEGORY } from "../../src/core/data/categories.ts";
import { EXTRA_LOADERS } from "../../src/core/data/extra/index.ts";
import { loadPool } from "../../src/core/data/pool.ts";
import { WORDS } from "../../src/core/data/words.ts";
import { makeCloze } from "../../src/core/engine.ts";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const EXTRA_DIR = join(ROOT, "src/core/data/extra");
export const ALL = [...CATEGORIES, GENERAL_CATEGORY];
export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const POS = ["n", "v", "adj", "adv", "phr"];

if (!(await loadPool(Object.keys(EXTRA_LOADERS)))) throw new Error("Kelime dosyaları okunamadı.");

// ---------------------------------------------------------------- Gemini

// Ücretsiz kota model başına günde ~20 istek: sırayla denenir, biten atlanır
let MODELS = ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
export const setModels = (list) => (MODELS = list);
const dead = new Set(); // bugünkü kotası biten modeller
export const usage = {};

export class QuotaExhausted extends Error {}

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const restUntil = new Map(); // yoğun modeller bir süre dinlendirilir
const CYCLES = 8;
const TIMEOUT = 150_000;

/**
 * Yapılandırılmış JSON isteği. Yoğun (503) ya da yavaş model beklenmez, hemen
 * sıradakine geçilir; hepsi yoğunsa en erken uyanacak olan beklenir.
 * `avoid` verilirse önce başka modeller denenir (denetim üretimden bağımsız olsun).
 * Döner: { data, model }
 */
async function gemini(prompt, schema, { temperature = 0.9, avoid } = {}) {
  const body = JSON.stringify({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature, responseMimeType: "application/json", responseSchema: schema },
  });
  for (let cycle = 0; cycle < CYCLES; cycle++) {
    const alive = MODELS.filter((m) => !dead.has(m));
    if (alive.length === 0) break;
    const order = [...alive.filter((m) => m !== avoid), ...alive.filter((m) => m === avoid)];
    for (const model of order) {
      if ((restUntil.get(model) ?? 0) > Date.now()) continue;
      const rest = (why) => {
        const s = 20 + 20 * cycle;
        console.warn(`  ${model}: ${why}, ${s} sn dinlendiriliyor`);
        restUntil.set(model, Date.now() + s * 1000);
      };
      usage[model] = (usage[model] ?? 0) + 1;
      let res, text;
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
          body,
          signal: AbortSignal.timeout(TIMEOUT),
        });
        text = await res.text();
      } catch (e) {
        rest(e.name === "TimeoutError" ? "yanıt gecikti" : "bağlantı hatası");
        continue;
      }
      if (res.ok) {
        try {
          const parts = JSON.parse(text).candidates?.[0]?.content?.parts ?? [];
          return { data: JSON.parse(parts.map((p) => p.text ?? "").join("")), model };
        } catch {
          rest("geçersiz JSON");
          continue;
        }
      }
      if ((res.status === 429 && /PerDay/.test(text)) || res.status === 404) {
        console.warn(`  ${model}: ${res.status === 404 ? "bulunamadı" : "günlük kota doldu"}, bugün kullanılmayacak`);
        dead.add(model);
      } else if (res.status === 429 || res.status >= 500) rest(String(res.status));
      else throw new Error(`Gemini ${model} ${res.status}: ${text.slice(0, 300)}`);
    }
    const wake = Math.min(...MODELS.filter((m) => !dead.has(m)).map((m) => restUntil.get(m) ?? 0));
    if (Number.isFinite(wake)) await sleep(Math.max(0, wake - Date.now()));
  }
  throw new QuotaExhausted("Kullanılabilir model kalmadı (kota veya yoğunluk).");
}

const CANDIDATE_SCHEMA = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: {
      word: { type: "STRING" },
      pos: { type: "STRING", enum: POS },
      level: { type: "STRING", enum: LEVELS },
      tr: { type: "STRING" },
      example: { type: "STRING" },
    },
    required: ["word", "pos", "level", "tr", "example"],
  },
};

const REVIEW_SCHEMA = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: {
      word: { type: "STRING" },
      ok: { type: "BOOLEAN" },
      level: { type: "STRING", enum: LEVELS },
      tr: { type: "STRING" },
      reason: { type: "STRING" },
    },
    required: ["word", "ok", "level", "tr", "reason"],
  },
};

function generatePrompt(category, level, count, avoid, focus) {
  return `You are building a vocabulary bank for Turkish-speaking professionals learning English.

Field: "${category.label}" (${category.description}). ${category.id === "general" ? "These are general, everyday English words." : "Words must be genuinely useful at work in this field."}
${level ? `Target CEFR level: ${level}.` : "Mix of CEFR levels: about 20% A1-A2, 30% B1, 32% B2, 18% C1-C2."}${focus ? `\nFocus mainly on this sub-area: ${focus}.` : ""}
Produce ${count} distinct entries.

Rules for every entry:
- "word": the English headword in lowercase. A single word, or a common phrasal verb / fixed expression of at most 3 words. No proper nouns, brand names or abbreviations.
- "pos": n (noun), v (verb), adj, adv, or phr (only for multi-word expressions).
- "level": the CEFR level of the word.
- "tr": the Turkish meaning as a learner would expect it. Short: 1-3 words, at most two alternatives separated by " / ". Add a short clarification in parentheses only if the word is ambiguous, e.g. "hata (yazılımda)". Correct Turkish spelling with Turkish characters.
- "example": one natural English sentence of 6-14 words that a professional might actually say or write, containing the headword exactly (an inflected form like -s, -ed, -ing is fine). No quotation marks, no names of real companies.
- Every example must start with a capital letter and use correct grammar, including articles (a, an, the). Do not pad the end with words like "today" or "now".
- Prefer practical, high-frequency words over rare jargon. Never include archaic, literary or ornamental words (e.g. "peregrination", "sylvan"), and do not pad the list with variations of one word (e.g. "wellness coach", "wellness center"). Mix nouns, verbs and adjectives.

Do NOT include any of these existing words: ${avoid.join(", ")}.

Return only the JSON array.`;
}

function reviewPrompt(category, items) {
  return `You are a meticulous English-Turkish lexicographer. Review these vocabulary entries for Turkish learners in the field "${category.label}".

For each entry decide:
- Be strict: these entries go straight to learners, and typically 5-15% of them should be rejected.
- ok=false if the Turkish meaning is wrong for the example sentence, one of the Turkish alternatives does not fit the field, the example is unnatural or ungrammatical (missing articles included), the word is archaic or literary, the word is too obscure or not relevant to the field, or the entry is otherwise misleading.
- "tr": return the Turkish meaning, corrected if needed (keep it short, Turkish characters, at most two alternatives separated by " / ").
- "level": the most plausible CEFR level (A1-C2).
- "reason": a few words explaining any problem or change ("ok" if none).

Entries:
${items.map((w) => `- ${w.word} | ${w.pos} | ${w.level} | ${w.tr} | ${w.example}`).join("\n")}

Return one object per entry, same order, only the JSON array.`;
}

// ---------------------------------------------------------------- Kontroller

const normTr = (s) => s.toLocaleLowerCase("tr-TR").replace(/\s+/g, " ").trim();
const tidyTr = (s) => String(s ?? "").trim().replace(/\s*\/\s*/g, " / ");

/** Alanda kullanılmış kelimeler ve Türkçe anlamlar (aynı kelime farklı alanlarda olabilir). */
export function takenIn(category) {
  const own = WORDS.filter((w) => w.category === category.id);
  return { words: new Set(own.map((w) => w.word.toLowerCase())), tr: new Set(own.map((w) => normTr(w.tr))) };
}

function check(category, c, taken) {
  const word = String(c.word ?? "").trim().toLowerCase();
  const tr = String(c.tr ?? "").trim().replace(/\s*\/\s*/g, " / ");
  const raw = String(c.example ?? "").trim().replace(/\s+/g, " ");
  const example = raw.charAt(0).toUpperCase() + raw.slice(1);
  const words = word.split(" ");
  if (!/^[a-z][a-z' -]*[a-z]$/.test(word)) return { reason: "kelime biçimi" };
  if (words.length > 3) return { reason: "kelime çok uzun" };
  if (taken.words.has(word)) return { reason: "zaten havuzda" };
  if (!POS.includes(c.pos)) return { reason: "tür" };
  if (c.pos === "phr" && words.length === 1) return { reason: "tek kelime kalıp olamaz" };
  if (c.pos !== "phr" && words.length > 1 && !(c.pos === "v" || c.pos === "n")) return { reason: "çok kelimeli ama kalıp değil" };
  if (!LEVELS.includes(c.level)) return { reason: "seviye" };
  if (!tr || tr.length > 48 || tr.includes("|")) return { reason: "Türkçe anlam biçimi" };
  if (normTr(tr) === word) return { reason: "çeviri kelimenin aynısı" };
  if (taken.tr.has(normTr(tr))) return { reason: "alanda aynı Türkçe anlam var" };
  const n = example.split(" ").length;
  if (n < 5 || n > 18 || !/[.!?]$/.test(example) || example.includes("|") || /["“”]/.test(example)) return { reason: "örnek cümle biçimi" };
  const entry = { word, pos: c.pos, level: c.level, tr, example };
  if (!makeCloze({ ...entry, id: "x", category: category.id })) return { reason: "kelime örnek cümlede geçmiyor" };
  return { entry };
}

// ---------------------------------------------------------------- Üretim

/**
 * Tek parti: `ask` aday üretir, kontrol eder, başka bir modele denetletir.
 * Kabul edilenler `taken` içine işlenir. Döner: { accepted, rejected }
 */
export async function batch(category, { ask, level, focus, taken, limit = Infinity }) {
  const rejected = [];
  const gen = await gemini(generatePrompt(category, level, ask, [...taken.words], focus), CANDIDATE_SCHEMA);
  const passed = [];
  const local = { words: new Set(taken.words), tr: new Set(taken.tr) };
  for (const c of Array.isArray(gen.data) ? gen.data : []) {
    const res = check(category, c, local);
    if (res.entry) {
      passed.push(res.entry);
      local.words.add(res.entry.word);
      local.tr.add(normTr(res.entry.tr));
    } else rejected.push({ word: c.word, stage: "yerel", reason: res.reason });
  }
  if (passed.length === 0) return { accepted: [], rejected };

  const rev = await gemini(reviewPrompt(category, passed), REVIEW_SCHEMA, { temperature: 0.1, avoid: gen.model });
  const reviews = Array.isArray(rev.data) ? rev.data : [];
  // Denetçi kelimeyi farklı biçimde yazabilir: ilk parça alınır ("law | n | B1 …" → "law")
  const byWord = new Map(reviews.map((x) => [String(x.word).replace(/^[-\s]+/, "").split("|")[0].trim().toLowerCase(), x]));
  const accepted = [];
  for (const e of passed) {
    if (accepted.length >= limit) break;
    const x = byWord.get(e.word);
    if (!x?.ok) {
      rejected.push({ word: e.word, stage: "denetim", reason: x ? x.reason : "denetim yanıtı yok" });
      continue;
    }
    // Denetçinin düzelttiği anlam da aynı kontrollerden geçmeli
    const again = check(category, { ...e, level: LEVELS.includes(x.level) ? x.level : e.level, tr: tidyTr(x.tr || e.tr) }, taken);
    if (!again.entry) {
      rejected.push({ word: e.word, stage: "düzeltme", reason: again.reason });
      continue;
    }
    taken.words.add(again.entry.word);
    taken.tr.add(normTr(again.entry.tr));
    accepted.push({ ...again.entry, by: `${gen.model} / ${rev.model}` });
  }
  return { accepted, rejected };
}

// ---------------------------------------------------------------- Havuza yazma

/** Kabul edilenleri alan dosyasına ekler ve index.ts'i yeniden üretir. */
export function save(category, entries) {
  if (entries.length === 0) return;
  const file = join(EXTRA_DIR, `${category.id}.json`);
  let data = { category: category.id, rows: [] };
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e; // bozuk dosyanın üstüne yazma
  }
  data.rows.push(...entries.map((e) => [e.word, e.pos, e.level, e.tr, e.example].join("|")));
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");

  const files = readdirSync(EXTRA_DIR).filter((f) => f.endsWith(".json")).sort();
  const id = (f) => f.replace(".json", "");
  const count = (f) => JSON.parse(readFileSync(join(EXTRA_DIR, f), "utf8")).rows.length;
  writeFileSync(
    join(EXTRA_DIR, "index.ts"),
    `// Bu dosya scripts/words tarafından yeniden yazılır; elle düzenleme.
// Yapay zekâyla üretilip kontrolden geçen ek kelimeler (alan başına bir JSON, ihtiyaç olunca yüklenir).
export const EXTRA_LOADERS: Record<string, () => Promise<string[]>> = {
${files.map((f) => `  ${id(f)}: () => import("./${f}", { with: { type: "json" } }).then((m) => m.default.rows),`).join("\n")}
};

export const EXTRA_COUNTS: Record<string, number> = {
${files.map((f) => `  ${id(f)}: ${count(f)},`).join("\n")}
};
`,
  );
}

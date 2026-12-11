#!/usr/bin/env node
/**
 * Bir alan için yapay zekâyla yeni kelime üretir, kontrol eder ve
 * src/core/data/extra/<alan>.json dosyasına ekler.
 *
 * Kullanım:
 *   npm run words -- --category software --target 300
 *   npm run words -- --category software --target 300 --dry   (dosyaya yazmaz)
 *
 * Adımlar:
 *   1. Seviye seviye aday üretimi (Gemini, yapılandırılmış JSON çıktısı)
 *   2. Yerel kontroller: biçim, tekrar, örnek cümlede geçme, boşluk sorusu
 *      üretilebilme, aynı alanda aynı Türkçe anlam
 *   3. İkinci geçiş: model her adayı çeviri, seviye ve doğallık açısından
 *      denetler; hatalı olanlar atılır, küçük düzeltmeler uygulanır
 *   4. Rapor: scripts/words/reports/<alan>-<zaman>.json
 *
 * Anahtar: .env.local içindeki GEMINI_API_KEY (yalnızca bu betik kullanır).
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { CATEGORIES, GENERAL_CATEGORY } from "../../src/core/data/categories.ts";
import { WORDS } from "../../src/core/data/words.ts";
import { makeCloze } from "../../src/core/engine.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const EXTRA_DIR = join(ROOT, "src/core/data/extra");
const REPORT_DIR = join(ROOT, "scripts/words/reports");

const { values: args } = parseArgs({
  options: {
    category: { type: "string" },
    target: { type: "string", default: "300" },
    // Ücretsiz kota model başına günde ~20 istek: sırayla denenir, biten atlanır
    models: { type: "string", default: "gemini-3.6-flash,gemini-3.5-flash,gemini-3-flash-preview,gemini-3.5-flash-lite" },
    batch: { type: "string", default: "60" },
    dry: { type: "boolean", default: false },
  },
});

const KEY = process.env.GEMINI_API_KEY;
if (!KEY) fail("GEMINI_API_KEY bulunamadı (.env.local).");
const category = [...CATEGORIES, GENERAL_CATEGORY].find((c) => c.id === args.category);
if (!category) fail(`Bilinmeyen alan: ${args.category}. Seçenekler: ${[...CATEGORIES, GENERAL_CATEGORY].map((c) => c.id).join(", ")}`);

const TARGET = Number(args.target);
const BATCH = Number(args.batch);
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const POS = ["n", "v", "adj", "adv", "phr"];
// İş İngilizcesi için hedef seviye dağılımı
const LEVEL_SHARE = { A1: 0.03, A2: 0.15, B1: 0.3, B2: 0.32, C1: 0.17, C2: 0.03 };

function fail(msg) {
  console.error(`Hata: ${msg}`);
  process.exit(1);
}

// ---------------------------------------------------------------- Gemini

const MODELS = args.models.split(",").map((m) => m.trim()).filter(Boolean);
const dead = new Set(); // bugünkü kotası biten modeller
const usage = {};

class QuotaExhausted extends Error {}

/**
 * Yapılandırılmış JSON isteği. `avoid` verilirse önce o modelden farklı bir
 * model denenir (denetimi üretimi yapan modelden bağımsız tutmak için).
 * Döner: { data, model }
 */
async function gemini(prompt, schema, { temperature = 0.9, avoid } = {}) {
  const order = [...MODELS.filter((m) => m !== avoid), ...MODELS.filter((m) => m === avoid)];
  for (const model of order) {
    if (dead.has(model)) continue;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const body = {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature, responseMimeType: "application/json", responseSchema: schema },
    };
    for (let attempt = 1; attempt <= 3; attempt++) {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": KEY },
        body: JSON.stringify(body),
      });
      usage[model] = (usage[model] ?? 0) + 1;
      if (res.ok) {
        const j = await res.json();
        const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
        try {
          return { data: JSON.parse(text), model };
        } catch {
          console.warn(`  ${model}: geçersiz JSON (deneme ${attempt})`);
          continue;
        }
      }
      const err = await res.text();
      if (res.status === 429 && /PerDay/.test(err)) {
        console.warn(`  ${model}: günlük kota doldu, sonraki modele geçiliyor`);
        dead.add(model);
        break;
      }
      if (res.status === 429 || res.status >= 500) {
        const wait = 8 * attempt;
        console.warn(`  ${model}: ${res.status}, ${wait} sn sonra tekrar (deneme ${attempt})`);
        await new Promise((r) => setTimeout(r, wait * 1000));
        continue;
      }
      if (res.status === 404) {
        dead.add(model);
        break;
      }
      fail(`Gemini ${model} ${res.status}: ${err.slice(0, 300)}`);
    }
  }
  throw new QuotaExhausted("Kullanılabilir model kalmadı (kota veya erişim).");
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

function generatePrompt(level, count, avoid) {
  return `You are building a vocabulary bank for Turkish-speaking professionals learning English.

Field: "${category.label}" (${category.description}). ${category.id === "general" ? "These are general, everyday English words." : "Words must be genuinely useful at work in this field."}
Target CEFR level: ${level}.
Produce ${count} distinct entries.

Rules for every entry:
- "word": the English headword in lowercase. A single word, or a common phrasal verb / fixed expression of at most 3 words. No proper nouns, brand names or abbreviations.
- "pos": n (noun), v (verb), adj, adv, or phr (only for multi-word expressions).
- "level": the CEFR level of the word (aim for ${level}).
- "tr": the Turkish meaning as a learner would expect it. Short: 1-3 words, at most two alternatives separated by " / ". Add a short clarification in parentheses only if the word is ambiguous, e.g. "hata (yazılımda)". Correct Turkish spelling with Turkish characters.
- "example": one natural English sentence of 6-14 words that a professional might actually say or write, containing the headword exactly (an inflected form like -s, -ed, -ing is fine). No quotation marks, no names of real companies.
- Prefer practical, high-frequency words over rare jargon. Mix nouns, verbs and adjectives.

Do NOT include any of these existing words: ${avoid.join(", ")}.

Return only the JSON array.`;
}

function reviewPrompt(items) {
  return `You are a meticulous English-Turkish lexicographer. Review these vocabulary entries for Turkish learners in the field "${category.label}".

For each entry decide:
- ok=false if the Turkish meaning is wrong for the example sentence, the example is unnatural or ungrammatical, the word is too obscure or not relevant to the field, or the entry is otherwise misleading.
- "tr": return the Turkish meaning, corrected if needed (keep it short, Turkish characters, at most two alternatives separated by " / ").
- "level": the most plausible CEFR level (A1-C2).
- "reason": a few words explaining any problem or change ("ok" if none).

Entries:
${items.map((w) => `- ${w.word} | ${w.pos} | ${w.level} | ${w.tr} | ${w.example}`).join("\n")}

Return one object per entry, same order, only the JSON array.`;
}

// ---------------------------------------------------------------- Kontroller

const existingWords = new Set(WORDS.map((w) => w.word.toLowerCase()));
const sameCategoryTr = new Set(WORDS.filter((w) => w.category === category.id).map((w) => normTr(w.tr)));

function normTr(s) {
  return s.toLocaleLowerCase("tr-TR").replace(/\s+/g, " ").trim();
}

function check(c, accepted) {
  const word = String(c.word ?? "").trim().toLowerCase();
  const tr = String(c.tr ?? "").trim().replace(/\s*\/\s*/g, " / ");
  const example = String(c.example ?? "").trim().replace(/\s+/g, " ");
  const words = word.split(" ");
  if (!/^[a-z][a-z' -]*[a-z]$/.test(word)) return { reason: "kelime biçimi" };
  if (words.length > 3) return { reason: "kelime çok uzun" };
  if (existingWords.has(word) || accepted.has(word)) return { reason: "zaten havuzda" };
  if (!POS.includes(c.pos)) return { reason: "tür" };
  if (c.pos === "phr" && words.length === 1) return { reason: "tek kelime kalıp olamaz" };
  if (c.pos !== "phr" && words.length > 1 && !(c.pos === "v" || c.pos === "n")) return { reason: "çok kelimeli ama kalıp değil" };
  if (!LEVELS.includes(c.level)) return { reason: "seviye" };
  if (!tr || tr.length > 48 || tr.includes("|")) return { reason: "Türkçe anlam biçimi" };
  if (normTr(tr) === word) return { reason: "çeviri kelimenin aynısı" };
  if (sameCategoryTr.has(normTr(tr))) return { reason: "alanda aynı Türkçe anlam var" };
  const n = example.split(" ").length;
  if (n < 5 || n > 18 || !/[.!?]$/.test(example) || example.includes("|") || /["“”]/.test(example)) return { reason: "örnek cümle biçimi" };
  const entry = { word, pos: c.pos, level: c.level, tr, example };
  if (!makeCloze({ ...entry, id: "x", category: category.id })) return { reason: "kelime örnek cümlede geçmiyor" };
  return { entry };
}

// ---------------------------------------------------------------- Akış

const current = WORDS.filter((w) => w.category === category.id).length;
const need = Math.max(0, TARGET - current);
console.log(`${category.label}: havuzda ${current} kelime, hedef ${TARGET}, üretilecek ${need}.`);
if (need === 0) process.exit(0);

const perLevel = Object.fromEntries(LEVELS.map((l) => [l, Math.round(need * LEVEL_SHARE[l])]));
const accepted = new Map();
const rejected = [];

let stopped = null;
try {
for (const level of LEVELS) {
  let want = perLevel[level];
  let rounds = 0;
  while (want > 0 && rounds < 4) {
    rounds++;
    // Model bir kısmını eleyeceği için fazladan iste
    const ask = Math.min(BATCH, Math.ceil(want * 1.4) + 3);
    const avoid = [...WORDS.filter((w) => w.category === category.id).map((w) => w.word), ...accepted.keys()];
    console.log(`${level}: ${ask} aday isteniyor (kalan ${want})`);
    const gen = await gemini(generatePrompt(level, ask, avoid), CANDIDATE_SCHEMA);
    const candidates = Array.isArray(gen.data) ? gen.data : [];

    const passed = [];
    const local = new Set(accepted.keys());
    for (const c of candidates) {
      const r = check(c, local);
      if (r.entry) {
        passed.push(r.entry);
        local.add(r.entry.word);
      } else rejected.push({ word: c.word, stage: "yerel", reason: r.reason });
    }
    if (passed.length === 0) continue;

    const rev = await gemini(reviewPrompt(passed), REVIEW_SCHEMA, { temperature: 0.1, avoid: gen.model });
    const reviews = Array.isArray(rev.data) ? rev.data : [];
    const byWord = new Map(reviews.map((r) => [String(r.word).trim().toLowerCase(), r]));
    for (const e of passed) {
      const r = byWord.get(e.word);
      if (!r) {
        rejected.push({ word: e.word, stage: "denetim", reason: "denetim yanıtı yok" });
        continue;
      }
      if (!r.ok) {
        rejected.push({ word: e.word, stage: "denetim", reason: r.reason });
        continue;
      }
      const fixed = { ...e, level: LEVELS.includes(r.level) ? r.level : e.level, tr: String(r.tr || e.tr).trim().replace(/\s*\/\s*/g, " / ") };
      if (sameCategoryTr.has(normTr(fixed.tr))) {
        rejected.push({ word: e.word, stage: "denetim", reason: "düzeltme sonrası aynı Türkçe anlam" });
        continue;
      }
      if (want <= 0) break;
      accepted.set(fixed.word, { ...fixed, by: `${gen.model} / ${rev.model}`, changed: r.reason !== "ok" && (fixed.tr !== e.tr || fixed.level !== e.level) ? r.reason : undefined });
      sameCategoryTr.add(normTr(fixed.tr));
      want--;
    }
  }
}

} catch (e) {
  if (!(e instanceof QuotaExhausted)) throw e;
  stopped = e.message;
  console.warn(`\nDurdu: ${e.message} Şimdiye kadar kabul edilenler kaydediliyor.`);
}

const entries = [...accepted.values()];
console.log("İstekler:", usage);
console.log(`\nKabul: ${entries.length}, elenen: ${rejected.length}`);
const byLevel = Object.fromEntries(LEVELS.map((l) => [l, entries.filter((e) => e.level === l).length]));
console.log("Seviyeler:", byLevel);
const reasons = {};
for (const r of rejected) reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
console.log("Eleme nedenleri:", reasons);

mkdirSync(REPORT_DIR, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const reportPath = join(REPORT_DIR, `${category.id}-${stamp}.json`);
writeFileSync(reportPath, JSON.stringify({ category: category.id, models: MODELS, usage, stopped, accepted: entries, rejected }, null, 2) + "\n");
console.log(`Rapor: ${reportPath}`);

if (args.dry) {
  console.log("--dry: havuza yazılmadı.");
  process.exit(0);
}

// Alan dosyasına ekle
const file = join(EXTRA_DIR, `${category.id}.json`);
let data = { category: category.id, rows: [] };
try {
  data = JSON.parse(readFileSync(file, "utf8"));
} catch {}
const rows = entries.map((e) => [e.word, e.pos, e.level, e.tr, e.example].join("|"));
if (rows.length === 0) {
  console.log("Eklenecek kelime yok.");
  process.exit(0);
}
data.rows = [...data.rows, ...rows];
writeFileSync(file, JSON.stringify(data, null, 2) + "\n");

// index.ts'i JSON dosyalarından yeniden üret
const files = readdirSync(EXTRA_DIR).filter((f) => f.endsWith(".json")).sort();
const ident = (f) => f.replace(".json", "").replace(/[^a-z0-9]/gi, "_");
writeFileSync(
  join(EXTRA_DIR, "index.ts"),
  `// Bu dosya scripts/words/generate.mjs tarafından yeniden yazılır; elle düzenleme.
// Yapay zekâyla üretilip kontrolden geçen ek kelimeler (alan başına bir JSON).
${files.map((f) => `import ${ident(f)} from "./${f}" with { type: "json" };`).join("\n")}

export const EXTRA: Record<string, string[]> = {
${files.map((f) => `  ${ident(f)}: ${ident(f)}.rows,`).join("\n")}
};
`,
);
console.log(`${rows.length} kelime ${file} dosyasına eklendi.`);

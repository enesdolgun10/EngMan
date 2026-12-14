#!/usr/bin/env node
/**
 * Havuzu büyütür: en az kelimesi olan alandan başlayarak her alana yeni
 * kelimeler ekler. Her gün .github/workflows/words.yml tarafından çalıştırılır;
 * elle: npm run words:daily
 *
 * Bir kullanıcı günde en fazla birkaç düzine yeni kelime gördüğü için alan
 * başına günlük artış, uygulamayı her gün kullanan birinin hızının üstündedir.
 * Günlük ücretsiz Gemini kotası biterse kalan alanlar ertesi gün önce gelir.
 */
import { parseArgs } from "node:util";
import { ALL, batch, QuotaExhausted, save, takenIn, usage } from "./lib.mjs";

const { values: args } = parseArgs({
  options: {
    ask: { type: "string", default: "40" }, // alan başına aday; bir kısmı elenir
    min: { type: "string", default: "150" }, // bunun altındaki alanlara büyük parti
    max: { type: "string", default: "4000" }, // alan üst sınırı
    rounds: { type: "string", default: "1" },
    parallel: { type: "string", default: "3" }, // aynı anda işlenen alan
    minutes: { type: "string", default: "60" }, // bu süreden sonra yeni parti başlatma
  },
});
if (!process.env.GEMINI_API_KEY) {
  console.error("Hata: GEMINI_API_KEY tanımlı değil.");
  process.exit(1);
}

// Her gün başka bir alt konu: havuz büyüdükçe aynı kelimelerin dönmesini önler
const FOCUS = {
  software: ["testing and quality", "databases and data", "cloud and infrastructure", "security", "product and teamwork", "user interfaces", "AI and machine learning"],
  business: ["meetings", "hiring and people", "strategy", "negotiation", "project management", "emails and reports", "operations and logistics"],
  finance: ["banking", "accounting", "investing", "tax", "insurance and risk", "budgeting", "economics"],
  marketing: ["branding", "advertising", "sales conversations", "social media and content", "market research", "e-commerce", "customer service"],
  health: ["symptoms", "anatomy", "hospital and nursing", "medicines", "mental health", "surgery and treatment", "public health and nutrition"],
  law: ["contracts", "criminal law", "courts and procedure", "employment law", "property and real estate", "company law", "family and human rights law"],
  engineering: ["materials", "machines and mechanics", "construction", "electrical", "manufacturing and quality", "safety and maintenance", "design and measurement"],
  academic: ["research methods", "academic writing", "statistics", "laboratory work", "university life", "natural sciences", "social sciences"],
  travel: ["airports and flights", "hotels", "public transport and driving", "sightseeing", "problems and emergencies", "tour operations", "nature and weather"],
  sports: ["gym and strength", "team sports", "running and endurance", "injuries and recovery", "competitions", "nutrition and habits", "outdoor sports"],
  design: ["typography and layout", "colour and light", "photography and film", "painting and drawing", "product and interior design", "music and performance", "critique and feedback"],
  food: ["cooking methods", "kitchen tools", "ingredients", "restaurants and service", "baking", "taste and texture", "food safety and shopping"],
  general: ["feelings and personality", "home and daily life", "opinions and discussion", "time and change", "work and study", "nature and places", "communication"],
};
const day = Math.floor(Date.now() / 864e5);

let total = 0;
let stopped = null;
const deadline = Date.now() + Number(args.minutes) * 60_000;
// Alan başına kullanılmış kelimeler; turlar arasında güncel kalır
const taken = new Map(ALL.map((c) => [c.id, takenIn(c)]));
const size = (c) => taken.get(c.id).words.size;

async function grow(c, round) {
  const before = size(c);
  if (before >= Number(args.max)) return;
  const topics = FOCUS[c.id];
  // Az kelimeli alanda önce büyük parti ve temel kelimeler, sonra alt konular
  const ask = before < Number(args.min) ? 60 : Number(args.ask);
  const focus = before < 60 ? undefined : topics[(day + round) % topics.length];
  const res = await batch(c, { ask, focus, taken: taken.get(c.id) });
  save(c, res.accepted);
  total += res.accepted.length;
  if (res.accepted.length === 0) console.warn(`  ${c.label}: parti boş, örnek neden: ${res.rejected[0]?.reason ?? "aday gelmedi"}`);
  console.log(`${c.label}: ${before} + ${res.accepted.length} (elenen ${res.rejected.length})${focus ? `, konu: ${focus}` : ""}`);
}

for (let round = 0; round < Number(args.rounds) && !stopped; round++) {
  const queue = [...ALL].sort((a, b) => size(a) - size(b));
  const worker = async () => {
    while (queue.length && !stopped) {
      if (Date.now() > deadline) {
        stopped = "Süre doldu.";
        return;
      }
      try {
        await grow(queue.shift(), round);
      } catch (e) {
        if (!(e instanceof QuotaExhausted)) throw e;
        stopped = e.message;
      }
    }
  };
  await Promise.all(Array.from({ length: Number(args.parallel) }, worker));
}
if (stopped) console.warn(`Durdu: ${stopped} Eklenenler kaydedildi, kalan alanlar yarın önce gelir.`);
console.log(`Toplam ${total} yeni kelime. İstekler: ${JSON.stringify(usage)}`);
if (total === 0) process.exit(1); // iş kırmızı görünsün, sorun fark edilsin

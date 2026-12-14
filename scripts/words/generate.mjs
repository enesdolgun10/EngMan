#!/usr/bin/env node
/**
 * Tek bir alanı hedef kelime sayısına tamamlar (elle çalıştırmak için).
 * Havuzun her gün kendiliğinden büyümesi: daily.mjs
 *
 *   npm run words -- --category law --target 300
 *   npm run words -- --category law --target 300 --dry   (havuza yazmaz)
 *
 * Adımlar: aday üretimi → yerel kontroller → başka bir modelle denetim →
 * src/core/data/extra/<alan>.json. Rapor: scripts/words/reports/
 * Anahtar: .env.local içindeki GEMINI_API_KEY.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { ALL, batch, LEVELS, QuotaExhausted, ROOT, save, setModels, takenIn, usage } from "./lib.mjs";

const { values: args } = parseArgs({
  options: {
    category: { type: "string" },
    target: { type: "string", default: "300" },
    models: { type: "string" },
    batch: { type: "string", default: "60" },
    dry: { type: "boolean", default: false },
  },
});
const fail = (msg) => {
  console.error(`Hata: ${msg}`);
  process.exit(1);
};
if (!process.env.GEMINI_API_KEY) fail("GEMINI_API_KEY bulunamadı (.env.local).");
const category = ALL.find((c) => c.id === args.category);
if (!category) fail(`Bilinmeyen alan: ${args.category}. Seçenekler: ${ALL.map((c) => c.id).join(", ")}`);
if (args.models) setModels(args.models.split(",").map((m) => m.trim()).filter(Boolean));

// İş İngilizcesi için hedef seviye dağılımı
const LEVEL_SHARE = { A1: 0.03, A2: 0.15, B1: 0.3, B2: 0.32, C1: 0.17, C2: 0.03 };
const taken = takenIn(category);
const need = Math.max(0, Number(args.target) - taken.words.size);
console.log(`${category.label}: havuzda ${taken.words.size} kelime, hedef ${args.target}, üretilecek ${need}.`);
if (need === 0) process.exit(0);

const accepted = [];
const rejected = [];
try {
  for (const level of LEVELS) {
    let want = Math.round(need * LEVEL_SHARE[level]);
    for (let round = 0; want > 0 && round < 4; round++) {
      // Bir kısmı eleneceği için fazladan iste
      const ask = Math.min(Number(args.batch), Math.ceil(want * 1.4) + 3);
      console.log(`${level}: ${ask} aday isteniyor (kalan ${want})`);
      const res = await batch(category, { ask, level, taken, limit: want });
      accepted.push(...res.accepted);
      rejected.push(...res.rejected);
      want -= res.accepted.length;
    }
  }
} catch (e) {
  if (!(e instanceof QuotaExhausted)) throw e;
  console.warn(`Durdu: ${e.message} Şimdiye kadar kabul edilenler kaydediliyor.`);
}

console.log("İstekler:", usage);
console.log(`Kabul: ${accepted.length}, elenen: ${rejected.length}`);
const dir = join(ROOT, "scripts/words/reports");
mkdirSync(dir, { recursive: true });
const report = join(dir, `${category.id}-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.json`);
writeFileSync(report, JSON.stringify({ category: category.id, usage, accepted, rejected }, null, 2) + "\n");
console.log(`Rapor: ${report}`);
if (args.dry) console.log("--dry: havuza yazılmadı.");
else save(category, accepted);

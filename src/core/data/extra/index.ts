// Bu dosya scripts/words tarafından yeniden yazılır; elle düzenleme.
// Yapay zekâyla üretilip kontrolden geçen ek kelimeler (alan başına bir JSON, ihtiyaç olunca yüklenir).
export const EXTRA_LOADERS: Record<string, () => Promise<string[]>> = {
  academic: () => import("./academic.json", { with: { type: "json" } }).then((m) => m.default.rows),
  business: () => import("./business.json", { with: { type: "json" } }).then((m) => m.default.rows),
  design: () => import("./design.json", { with: { type: "json" } }).then((m) => m.default.rows),
  engineering: () => import("./engineering.json", { with: { type: "json" } }).then((m) => m.default.rows),
  finance: () => import("./finance.json", { with: { type: "json" } }).then((m) => m.default.rows),
  food: () => import("./food.json", { with: { type: "json" } }).then((m) => m.default.rows),
  general: () => import("./general.json", { with: { type: "json" } }).then((m) => m.default.rows),
  health: () => import("./health.json", { with: { type: "json" } }).then((m) => m.default.rows),
  law: () => import("./law.json", { with: { type: "json" } }).then((m) => m.default.rows),
  marketing: () => import("./marketing.json", { with: { type: "json" } }).then((m) => m.default.rows),
  software: () => import("./software.json", { with: { type: "json" } }).then((m) => m.default.rows),
  sports: () => import("./sports.json", { with: { type: "json" } }).then((m) => m.default.rows),
  travel: () => import("./travel.json", { with: { type: "json" } }).then((m) => m.default.rows),
};

export const EXTRA_COUNTS: Record<string, number> = {
  academic: 751,
  business: 783,
  design: 760,
  engineering: 770,
  finance: 758,
  food: 757,
  general: 701,
  health: 766,
  law: 777,
  marketing: 776,
  software: 763,
  sports: 764,
  travel: 794,
};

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
  academic: 303,
  business: 321,
  design: 292,
  engineering: 303,
  finance: 298,
  food: 281,
  general: 291,
  health: 338,
  law: 344,
  marketing: 320,
  software: 474,
  sports: 282,
  travel: 300,
};

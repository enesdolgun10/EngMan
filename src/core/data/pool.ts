import { EXTRA_COUNTS, EXTRA_LOADERS } from "./extra/index.ts";
import { addRows, BUILTIN_COUNTS } from "./words.ts";

/**
 * Büyüyen havuz: ek kelimeler alan başına ayrı dosyadadır, uygulama yalnızca
 * kullanıcının ihtiyaç duyduğu alanları indirir.
 */
const loaded = new Set<string>();
const inFlight = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
let version = 0;

/** Havuz her büyüdüğünde artar; arayüz buna göre yeniden hesaplar. */
export const poolVersion = () => version;

export function onPoolChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export const isPoolLoaded = (categories: string[]) =>
  categories.every((c) => loaded.has(c) || !EXTRA_LOADERS[c]);

function loadOne(category: string): Promise<void> {
  const running = inFlight.get(category);
  if (running) return running;
  const p = EXTRA_LOADERS[category]()
    .then((rows) => {
      loaded.add(category);
      addRows(category, rows);
      version++;
      for (const cb of listeners) cb();
    })
    .finally(() => inFlight.delete(category));
  inFlight.set(category, p);
  return p;
}

/**
 * Verilen alanların ek kelimelerini yükler. İnternet yoksa hata fırlatmaz:
 * yerleşik kelimelerle devam edilir, sonraki çağrıda yeniden denenir.
 * Hepsi yüklendiyse true döner.
 */
export async function loadPool(categories: string[]): Promise<boolean> {
  const todo = categories.filter((c) => !loaded.has(c) && EXTRA_LOADERS[c]);
  const results = await Promise.allSettled(todo.map(loadOne));
  return results.every((r) => r.status === "fulfilled");
}

/** Bir kullanıcının ihtiyaç duyduğu alanlar: ilgi alanları, genel ve çalıştığı kelimelerin alanları. */
export function neededCategories(interests: string[], wordIds: string[]): string[] {
  return [...new Set([...interests, "general", ...wordIds.map((id) => id.slice(0, id.indexOf(":")))])].sort();
}

/** Havuzun tamamı (yüklü olmayan alanlar dahil). */
export const poolCount = (category: string) => (BUILTIN_COUNTS[category] ?? 0) + (EXTRA_COUNTS[category] ?? 0);
export const POOL_TOTAL = Object.keys(BUILTIN_COUNTS).reduce((s, c) => s + poolCount(c), 0);

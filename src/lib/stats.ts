import { DAY, dayKey, startOfDay } from "@/core/engine";
import type { DailyStat } from "@/core/types";

/** Art arda çalışılan gün sayısı (bugün henüz çalışılmadıysa dünden geriye sayar). */
export function currentStreak(daily: Record<string, DailyStat>, now = Date.now()): number {
  let day = startOfDay(now);
  if (!daily[dayKey(day)]?.answered) day -= DAY;
  let n = 0;
  while (daily[dayKey(day)]?.answered) {
    n++;
    day -= DAY;
  }
  return n;
}

export function longestStreak(daily: Record<string, DailyStat>): number {
  const days = Object.values(daily)
    .filter((d) => d.answered > 0)
    .map((d) => d.date)
    .sort();
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of days) {
    const t = new Date(d + "T12:00:00").getTime();
    run = prev !== null && Math.round((t - prev) / DAY) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}

export function relativeDue(due: number, now = Date.now()): string {
  const days = Math.round((startOfDay(due) - startOfDay(now)) / DAY);
  if (days <= 0) return "bugün";
  if (days === 1) return "yarın";
  if (days < 30) return `${days} gün sonra`;
  return `${Math.round(days / 30)} ay sonra`;
}

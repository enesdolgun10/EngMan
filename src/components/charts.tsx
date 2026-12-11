import clsx from "clsx";
import { DAY, dayKey, startOfDay } from "@/core/engine";
import type { DailyStat } from "@/core/types";

const LEVELS = ["var(--color-line)", "#c3cbef", "#8e9bd8", "#4f61c4", "var(--color-accent)"];

function level(n: number): number {
  if (n <= 0) return 0;
  if (n < 10) return 1;
  if (n < 25) return 2;
  if (n < 50) return 3;
  return 4;
}

/**
 * Çalışma takvimi: son `weeks` haftanın her günü bir kare; kareler panel
 * genişliğine yayılır. Dar ekranda yalnızca son `mobileWeeks` hafta görünür.
 * Renk o gün cevaplanan soru sayısına göre koyulaşır.
 */
export function ActivityCalendar({
  daily,
  now,
  weeks = 36,
  mobileWeeks = 18,
  className,
}: {
  daily: Record<string, DailyStat>;
  now: number;
  weeks?: number;
  mobileWeeks?: number;
  className?: string;
}) {
  const today = startOfDay(now);
  // Pazartesi başlangıçlı hafta
  const dow = (new Date(today).getDay() + 6) % 7;
  const firstMonday = today - dow * DAY - (weeks - 1) * 7 * DAY;

  const cols = Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const t = firstMonday + (w * 7 + d) * DAY;
      const stat = daily[dayKey(t)];
      return { t, n: stat?.answered ?? 0, future: t > today };
    }),
  );

  // Ay etiketi: ay değiştiğinde, bir önceki etiketten en az 3 sütun sonra
  let lastLabel = -10;
  const months = cols.map((col, i) => {
    const m = new Date(col[0].t).getMonth();
    const prev = i > 0 ? new Date(cols[i - 1][0].t).getMonth() : -1;
    if (m !== prev && i - lastLabel >= 3) {
      lastLabel = i;
      return new Date(col[0].t).toLocaleDateString("tr-TR", { month: "short" });
    }
    return "";
  });

  return (
    <div className={className}>
      <div
        className="grid grid-flow-col gap-[3px]"
        style={{ gridTemplateRows: "16px repeat(7, auto)", gridTemplateColumns: "30px", gridAutoColumns: "minmax(0, 1fr)" }}
      >
        <span />
        {["Pzt", "", "Çar", "", "Cum", "", ""].map((d, i) => (
          <span key={i} className="self-center text-[10px] leading-none text-muted">
            {d}
          </span>
        ))}
        {cols.flatMap((col, i) => {
          const vis = i < weeks - mobileWeeks ? "hidden sm:block" : "block";
          return [
            <span key={`m${i}`} className={clsx(vis, "overflow-visible text-[11px] leading-4 whitespace-nowrap text-muted")}>
              {months[i]}
            </span>,
            ...col.map((c) => (
              <span
                key={c.t}
                title={
                  c.future ? undefined : `${new Date(c.t).toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}: ${c.n} cevap`
                }
                className={clsx(vis, "aspect-square w-full rounded-[3px]", c.t === today && "ring-1 ring-ink/50 ring-offset-1")}
                style={{ background: c.future ? "transparent" : LEVELS[level(c.n)] }}
              />
            )),
          ];
        })}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1 text-[11px] text-muted">
        Az
        {LEVELS.map((c) => (
          <span key={c} className="size-2.5 rounded-[3px]" style={{ background: c }} />
        ))}
        Çok
      </div>
    </div>
  );
}

/** Bu haftanın günleri: çalışılan gün dolu nokta. */
export function WeekDots({ daily, now }: { daily: Record<string, DailyStat>; now: number }) {
  const today = startOfDay(now);
  const dow = (new Date(today).getDay() + 6) % 7;
  const monday = today - dow * DAY;
  return (
    <div className="flex justify-between">
      {["P", "S", "Ç", "P", "C", "C", "P"].map((l, i) => {
        const t = monday + i * DAY;
        const done = (daily[dayKey(t)]?.answered ?? 0) > 0;
        return (
          <span key={i} className="flex flex-col items-center gap-1 text-[10px] text-muted">
            <span
              className={clsx(
                "grid size-5 place-items-center rounded-full border",
                done ? "border-accent bg-accent" : t === today ? "border-accent" : "border-line",
              )}
            />
            {l}
          </span>
        );
      })}
    </div>
  );
}

import clsx from "clsx";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "good" | "bad";

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      className={clsx(buttonClass(variant, size), className)}
      {...props}
    />
  );
}

/** Link'leri düğme gibi göstermek için aynı sınıflar. */
export function buttonClass(variant: Variant = "primary", size: "sm" | "md" | "lg" = "md") {
  return clsx(
    "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:pointer-events-none disabled:opacity-40",
    size === "sm" && "h-9 px-3 text-sm",
    size === "md" && "h-11 px-5",
    size === "lg" && "h-14 px-7 text-lg",
    variant === "primary" && "bg-accent text-white hover:bg-[#1b2b8f]",
    variant === "secondary" && "border border-line bg-card text-ink hover:border-accent/50",
    variant === "ghost" && "text-muted hover:bg-accent-soft hover:text-accent",
    variant === "good" && "bg-good text-white hover:bg-good/90",
    variant === "bad" && "bg-bad text-white hover:bg-bad/90",
  );
}

/** Panel: beyaz yüzey, ince çerçeve, hafif derinlik. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("rounded-xl border border-line/70 bg-card p-5 shadow-panel", className)} {...props} />;
}

/** Başlıklı panel. `action` sağ üstte durur (bağlantı, seçici vb.). */
export function Panel({
  title,
  hint,
  action,
  className,
  children,
}: {
  title?: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={clsx("rounded-xl border border-line/70 bg-card p-5 shadow-panel md:p-6", className)}>
      {(title || action) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="font-semibold">{title}</h2>}
            {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/** Dairesel ilerleme göstergesi. */
export function Ring({
  value,
  size = 96,
  stroke = 9,
  color = "var(--color-accent)",
  track = "var(--color-line)",
  children,
}: {
  value: number; // 0-1
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Kişinin baş harfleri, renkli bir dairede. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toLocaleUpperCase("tr-TR"))
    .join("");
  return (
    <span className={clsx("grid size-9 shrink-0 place-items-center rounded-full bg-night text-sm font-bold text-marker", className)}>
      {initials || "?"}
    </span>
  );
}

/**
 * Üst üste duran kartlar. Arkadaki kenar sayısı, sırada bekleyen kart
 * sayısını gösterir (en fazla 2).
 */
export function Sheet({ remaining = 0, className, children }: { remaining?: number; className?: string; children: ReactNode }) {
  const edges = Math.min(2, Math.max(0, remaining));
  return (
    <div className="relative" style={{ paddingBottom: edges * 7 }}>
      {edges >= 2 && <div aria-hidden className="absolute inset-x-5 top-3 bottom-0 rounded-xl border border-line/70 bg-card/70" />}
      {edges >= 1 && <div aria-hidden className="absolute inset-x-2.5 top-1.5 bottom-1.5 rounded-xl border border-line/70 bg-card" />}
      <div className={clsx("relative rounded-xl border border-line/70 bg-card shadow-panel", className)}>{children}</div>
    </div>
  );
}

/** Fosforlu iz. `draw` ile soldan sağa çekilerek belirir. */
export function Mark({ children, draw, className }: { children: ReactNode; draw?: boolean; className?: string }) {
  return <mark className={clsx("marker text-inherit", draw && "marker-draw", className)}>{children}</mark>;
}

/** Skor rengi: öğreniliyor (açık mavi) → pekiştiriliyor (tükenmez) → öğrenildi (yeşil). */
export function masteryColor(m: number): string {
  if (m >= 85) return "var(--color-good)";
  if (m >= 40) return "var(--color-accent)";
  if (m > 0) return "#8e9bd8";
  return "var(--color-line)";
}

export function MasteryBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={clsx("h-1.5 w-full overflow-hidden rounded-full bg-line", className)}>
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${Math.max(2, value)}%`, background: masteryColor(value) }}
      />
    </div>
  );
}

export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-0.5 text-xs font-medium text-muted", className)}>
      {children}
    </span>
  );
}

export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-3xl font-extrabold md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-prose text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export const POS_LABEL: Record<string, string> = {
  n: "isim",
  v: "fiil",
  adj: "sıfat",
  adv: "zarf",
  phr: "kalıp",
};

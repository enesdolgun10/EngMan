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

/** Düz bir kâğıt yaprağı: ince çerçeve, gölge yok. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("rounded-md border border-line bg-card p-5", className)} {...props} />;
}

/**
 * Üst üste duran kartlar. Arkadaki kenar sayısı, sırada bekleyen kart
 * sayısını gösterir (en fazla 2).
 */
export function Sheet({ remaining = 0, className, children }: { remaining?: number; className?: string; children: ReactNode }) {
  const edges = Math.min(2, Math.max(0, remaining));
  return (
    <div className="relative" style={{ paddingBottom: edges * 6 }}>
      {edges >= 2 && <div aria-hidden className="absolute inset-x-4 top-3 bottom-0 rounded-md border border-line bg-card" />}
      {edges >= 1 && <div aria-hidden className="absolute inset-x-2 top-1.5 bottom-1.5 rounded-md border border-line bg-card" />}
      <div className={clsx("relative rounded-md border border-line bg-card", className)}>{children}</div>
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
    <div className={clsx("h-1 w-full overflow-hidden rounded-full bg-line", className)}>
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

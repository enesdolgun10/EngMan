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
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40",
        size === "sm" && "h-9 px-3 text-sm",
        size === "md" && "h-11 px-5",
        size === "lg" && "h-14 px-7 text-lg",
        variant === "primary" && "bg-ink text-paper hover:bg-ink/85",
        variant === "secondary" && "border border-line bg-card hover:border-ink/40",
        variant === "ghost" && "text-muted hover:bg-ink/5 hover:text-ink",
        variant === "good" && "bg-good text-white hover:bg-good/90",
        variant === "bad" && "bg-bad text-white hover:bg-bad/90",
        className,
      )}
      {...props}
    />
  );
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("rounded-2xl border border-line bg-card p-5", className)} {...props} />;
}

export function masteryColor(m: number): string {
  if (m >= 85) return "var(--color-good)";
  if (m >= 40) return "var(--color-warn)";
  if (m > 0) return "var(--color-accent)";
  return "var(--color-line)";
}

export function MasteryBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={clsx("h-1.5 w-full overflow-hidden rounded-full bg-line/70", className)}>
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
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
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

import { clsx } from "clsx";
import { ArrowDown, ArrowUp, Check, Copy, Loader2, Minus } from "lucide-react";
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";

export const cx = clsx;

/* ───────────── Page masthead ───────────── */

export function PageHeader(props: {
  eyebrow: ReactNode;
  title: ReactNode;
  lede?: ReactNode;
  aside?: ReactNode;
  titleStyle?: CSSProperties;
}) {
  return (
    <header className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <div className="eyebrow">{props.eyebrow}</div>
        <h1
          className="mt-3 font-serif text-[40px] leading-[0.95] tracking-[-0.01em] text-paper sm:text-[52px]"
          style={props.titleStyle}
        >
          {props.title}
        </h1>
        {props.lede && <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-muted">{props.lede}</p>}
      </div>
      {props.aside && <div className="shrink-0">{props.aside}</div>}
    </header>
  );
}

/* ───────────── Section with hairline rule ───────────── */

export function Section(props: {
  title: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("hairline-t pt-5", props.className)}>
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2 className="text-[13px] font-medium tracking-[-0.005em] text-paper">{props.title}</h2>
          {props.meta && <span className="eyebrow truncate">{props.meta}</span>}
        </div>
        {props.action}
      </div>
      {props.children}
    </section>
  );
}

/* ───────────── Buttons ───────────── */

type BtnVariant = "primary" | "ghost" | "quiet" | "danger";

export function Button({
  variant = "ghost",
  size = "md",
  pending,
  icon,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant;
  size?: "sm" | "md";
  pending?: boolean;
  icon?: ReactNode;
}) {
  return (
    <button
      {...rest}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={cx(
        "group/btn relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium",
        "transition-[background-color,border-color,color,transform,opacity] duration-150 active:scale-[0.97] disabled:opacity-55 disabled:active:scale-100",
        size === "sm" ? "h-8 px-3.5 text-[12px]" : "h-10 px-4.5 text-[13px]",
        variant === "primary" && "bg-signal text-signal-ink hover:bg-[#e2f78f]",
        variant === "ghost" && "border border-line-strong text-paper hover:border-[rgb(236_232_223/0.28)] hover:bg-white/[0.03]",
        variant === "quiet" && "text-muted hover:bg-white/[0.04] hover:text-paper",
        variant === "danger" && "border border-[rgb(224_99_79/0.35)] text-[#f0a597] hover:bg-[rgb(224_99_79/0.1)]",
        className,
      )}
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function CopyButton({
  copied,
  onCopy,
  label = "Copy",
  className,
}: {
  copied: boolean;
  onCopy: () => void;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={copied ? "Copied" : label}
      className={cx(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors",
        copied ? "text-signal" : "text-muted hover:bg-white/[0.05] hover:text-paper",
        className,
      )}
    >
      <span className="relative h-3.5 w-3.5">
        {copied ? <Check key="c" className="pop absolute inset-0 h-3.5 w-3.5" /> : <Copy className="absolute inset-0 h-3.5 w-3.5" />}
      </span>
      {copied ? "Copied" : label}
    </button>
  );
}

/* ───────────── Segmented control ───────────── */

export function Segmented<T extends string | number>(props: {
  value: T;
  options: Array<{ value: T; label: ReactNode }>;
  onChange: (v: T) => void;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={props.ariaLabel}
      className={cx("no-scrollbar inline-flex max-w-full overflow-x-auto rounded-full border border-line p-[3px]", props.className)}
    >
      {props.options.map((o) => {
        const active = o.value === props.value;
        return (
          <button
            key={String(o.value)}
            role="tab"
            aria-selected={active}
            onClick={() => props.onChange(o.value)}
            className={cx(
              "h-8 shrink-0 rounded-full px-3.5 text-[12px] font-medium transition-colors duration-150",
              active ? "bg-paper text-ink-0" : "text-muted hover:text-paper",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ───────────── Telemetry readouts ───────────── */

export function Figure(props: {
  value: ReactNode;
  unit?: ReactNode;
  size?: "xl" | "lg" | "md";
  className?: string;
}) {
  const size = props.size ?? "lg";
  return (
    <div className={cx("flex items-baseline gap-1.5 text-paper", props.className)}>
      <span
        className={cx(
          "tabular font-light tracking-[-0.035em]",
          size === "xl" && "text-[52px] leading-none sm:text-[60px]",
          size === "lg" && "text-[38px] leading-none",
          size === "md" && "text-[22px] leading-none tracking-[-0.02em]",
        )}
      >
        {props.value}
      </span>
      {props.unit && <span className="font-mono text-[11px] text-faint">{props.unit}</span>}
    </div>
  );
}

/** Delta vs. baseline. Direction glyph + words carry meaning; colour only reinforces. */
export function Delta({
  value,
  baseline,
  unit = "",
  invertGood,
  digits = 1,
  suffix = "vs 30d",
}: {
  value: number | null | undefined;
  baseline: number | null | undefined;
  unit?: string;
  invertGood?: boolean;
  digits?: number;
  suffix?: string;
}) {
  if (value === null || value === undefined || baseline === null || baseline === undefined) {
    return <span className="font-mono text-[11px] text-faint">— {suffix}</span>;
  }
  const diff = value - baseline;
  const flat = Math.abs(diff) < Math.max(0.05, Math.abs(baseline) * 0.01);
  const good = invertGood ? diff < 0 : diff > 0;
  const Icon = flat ? Minus : diff > 0 ? ArrowUp : ArrowDown;
  const s = Math.abs(diff) < 10 ? Math.abs(diff).toFixed(digits) : Math.round(Math.abs(diff)).toLocaleString("en-US");
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular text-muted">
      <Icon
        className={cx("h-3 w-3", flat ? "text-faint" : good ? "text-good" : "text-warn")}
        strokeWidth={2.25}
        aria-hidden
      />
      <span className="text-paper/85">
        {flat ? "0" : s}
        {unit}
      </span>
      <span className="text-faint">{suffix}</span>
    </span>
  );
}

export function Dot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cx("inline-block h-2 w-2 shrink-0 rounded-[2px]", className)} style={{ background: color }} />;
}

/* ───────────── Loading primitives ───────────── */

export function LoadingBar({ active, className }: { active: boolean; className?: string }) {
  return <div className={cx("loading-bar", className)} data-active={active} role="progressbar" aria-hidden={!active} />;
}

export function Skel({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div className={cx("skel", className)} style={style} aria-hidden />;
}

export function EmptyNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("rounded-xl border border-dashed border-line px-4 py-6 text-center text-[13px] text-faint", className)}>
      {children}
    </div>
  );
}

export function InlineError({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-[rgb(224_99_79/0.3)] bg-[rgb(224_99_79/0.06)] px-3.5 py-2.5 text-[12.5px] text-[#f0b3a8]">
      <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-bad" aria-hidden />
      <span>{children}</span>
    </div>
  );
}

import { clsx } from "clsx";
import { ArrowDown, ArrowUp, Check, Copy, Loader2, Minus } from "lucide-react";
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";

export const cx = clsx;

/* ───────────── Page masthead (no eyebrows — headings carry their own weight) ───────────── */

export function PageHeader(props: {
  title: ReactNode;
  sub?: ReactNode;
  lede?: ReactNode;
  aside?: ReactNode;
  titleStyle?: CSSProperties;
}) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1
          className="text-[30px] font-bold leading-[1.1] tracking-[-0.028em] text-paper sm:text-[36px]"
          style={props.titleStyle}
        >
          {props.title}
        </h1>
        {props.sub && <div className="mt-1.5 text-[13.5px] text-muted">{props.sub}</div>}
        {props.lede && <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-muted">{props.lede}</p>}
      </div>
      {props.aside && <div className="shrink-0">{props.aside}</div>}
    </header>
  );
}

/* ───────────── Section with clean heading rhythm ───────────── */

export function Section(props: {
  title: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("min-w-0", props.className)}>
      <div className="mb-3.5 flex items-baseline justify-between gap-4">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-paper">{props.title}</h2>
          {props.meta && <span className="truncate font-mono text-[12px] text-faint">{props.meta}</span>}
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
        "group/btn relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium",
        "transition-[background-color,border-color,color,transform,opacity] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100",
        size === "sm" ? "h-8 px-3 text-[12.5px]" : "h-9.5 px-4 text-[13px]",
        variant === "primary" && "bg-rail text-rail-ink hover:bg-rail-2",
        variant === "ghost" && "border border-line-strong bg-ink-1 text-paper hover:bg-ink-2",
        variant === "quiet" && "text-muted hover:bg-ink-2 hover:text-paper",
        variant === "danger" && "border border-bad/30 bg-ink-1 text-bad hover:bg-bad/8",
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
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-ink-1 px-2.5 text-[12px] font-medium transition-colors",
        copied ? "border-good/40 text-good" : "text-muted hover:border-line-strong hover:text-paper",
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
      className={cx("no-scrollbar inline-flex max-w-full overflow-x-auto rounded-lg border border-line bg-ink-2 p-[3px]", props.className)}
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
              "h-7.5 shrink-0 rounded-md px-3 text-[12.5px] font-medium transition-colors duration-150",
              active ? "bg-ink-1 text-paper shadow-[0_1px_2px_rgba(18,34,43,0.08)]" : "text-muted hover:text-paper",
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
          "tabular font-mono font-semibold tracking-[-0.03em]",
          size === "xl" && "text-[40px] leading-none sm:text-[46px]",
          size === "lg" && "text-[30px] leading-none sm:text-[32px]",
          size === "md" && "text-[20px] leading-none tracking-[-0.02em]",
        )}
      >
        {props.value}
      </span>
      {props.unit && <span className="font-mono text-[12px] font-medium text-faint">{props.unit}</span>}
    </div>
  );
}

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
    return <span className="font-mono text-[11.5px] text-faint">— {suffix}</span>;
  }
  const diff = value - baseline;
  const flat = Math.abs(diff) < Math.max(0.05, Math.abs(baseline) * 0.01);
  const good = invertGood ? diff < 0 : diff > 0;
  const Icon = flat ? Minus : diff > 0 ? ArrowUp : ArrowDown;
  const s = Math.abs(diff) < 10 ? Math.abs(diff).toFixed(digits) : Math.round(Math.abs(diff)).toLocaleString("en-US");
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[11.5px] tabular text-muted">
      <Icon
        className={cx("h-3 w-3", flat ? "text-faint" : good ? "text-good" : "text-warn")}
        strokeWidth={2.4}
        aria-hidden
      />
      <span className="font-medium text-paper">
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
    <div className={cx("rounded-xl border border-dashed border-line-strong bg-ink-1/60 px-4 py-7 text-center text-[13px] text-muted", className)}>
      {children}
    </div>
  );
}

export function InlineError({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-bad/25 bg-bad/6 px-3.5 py-2.5 text-[13px] text-bad">
      <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-bad" aria-hidden />
      <span>{children}</span>
    </div>
  );
}

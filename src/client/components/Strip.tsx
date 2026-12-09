import type { ReactNode } from "react";
import { cx } from "./ui.tsx";

/**
 * The instrument strip: one ruled band of readouts divided by hairlines,
 * instead of a grid of competing cards.
 */
export function Strip({ children, cols = 4 }: { children: ReactNode; cols?: 3 | 4 }) {
  return (
    <div
      className={cx(
        "grid border-y border-line",
        cols === 4 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-3",
        "[&>*]:border-line",
        // hairline dividers: right edge on left-column cells (mobile 2-up), vertical rules on desktop
        cols === 4
          ? "[&>*:nth-child(odd)]:border-r [&>*:nth-child(-n+2)]:border-b lg:[&>*]:border-r lg:[&>*:last-child]:border-r-0 lg:[&>*:nth-child(-n+2)]:border-b-0"
          : "[&>*]:border-r [&>*:last-child]:border-r-0",
      )}
    >
      {children}
    </div>
  );
}

export function StripCell(props: {
  label: ReactNode;
  swatch?: string;
  children: ReactNode;
  foot?: ReactNode;
  aside?: ReactNode;
  onClick?: () => void;
  title?: string;
}) {
  const inner = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow flex items-center gap-2">
          {props.swatch && <span className="h-1.5 w-1.5 rounded-full" style={{ background: props.swatch }} />}
          {props.label}
        </span>
        {props.aside}
      </div>
      <div className="mt-4">{props.children}</div>
      {props.foot && <div className="mt-3 min-h-4 font-mono text-[11px] tabular text-muted">{props.foot}</div>}
    </>
  );
  const cls = "group relative block w-full px-3 py-5 text-left sm:px-5 transition-colors duration-150";
  if (props.onClick) {
    return (
      <button type="button" onClick={props.onClick} title={props.title} className={cx(cls, "hover:bg-white/[0.018]")}>
        {inner}
        {!props.aside && <span
          aria-hidden
          className="absolute right-3 top-5 font-mono text-[11px] text-faint opacity-0 transition-opacity group-hover:opacity-100 sm:right-5"
        >
          ↗
        </span>}
      </button>
    );
  }
  return <div className={cls}>{inner}</div>;
}

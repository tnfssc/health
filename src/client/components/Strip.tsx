import type { ReactNode } from "react";
import { cx } from "./ui.tsx";

/**
 * Ruled daylight timing sheet: one crisp white container divided by 1px stone hairlines.
 */
export function Strip({ children, cols = 4 }: { children: ReactNode; cols?: 3 | 4 }) {
  return (
    <div
      className={cx(
        "grid overflow-hidden rounded-2xl border border-line bg-ink-1",
        cols === 4 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-3",
        "[&>*]:border-line",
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
        <span className="label-sm flex items-center gap-2">
          {props.swatch && <span className="h-2 w-2 rounded-[2px]" style={{ background: props.swatch }} />}
          {props.label}
        </span>
        {props.aside}
      </div>
      <div className="mt-3">{props.children}</div>
      {props.foot && <div className="mt-2.5 min-h-4 font-mono text-[11.5px] tabular text-muted">{props.foot}</div>}
    </>
  );
  const cls = "group relative block w-full px-4 py-4.5 text-left sm:px-5 transition-colors duration-150";
  if (props.onClick) {
    return (
      <button type="button" onClick={props.onClick} title={props.title} className={cx(cls, "hover:bg-ink-2/60")}>
        {inner}
        {!props.aside && (
          <span
            aria-hidden
            className="absolute right-4 top-4.5 font-mono text-[12px] text-faint opacity-0 transition-opacity group-hover:opacity-100"
          >
            ↗
          </span>
        )}
      </button>
    );
  }
  return <div className={cls}>{inner}</div>;
}

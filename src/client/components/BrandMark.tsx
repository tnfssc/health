export function BrandMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden>
      <circle cx="32" cy="32" r="29" fill="var(--color-ink-1)" stroke="rgb(236 232 223 / 0.16)" strokeWidth="1.5" />
      <path
        d="M32 3.5v3.5M32 57v3.5M3.5 32h3.5M57 32h3.5"
        stroke="rgb(236 232 223 / 0.25)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <rect x="17" y="16" width="6.5" height="32" rx="1" fill="var(--color-paper)" />
      <rect x="40.5" y="16" width="6.5" height="32" rx="1" fill="var(--color-paper)" />
      <path
        d="M23.5 32h4.4l2.2-6.2 3.4 12.4 2.4-6.2h4.6"
        stroke="var(--color-signal)"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#12222B" />
      <path d="M 32 15 A 17 17 0 1 0 49 32" stroke="#F5F4EF" strokeWidth="7.5" strokeLinecap="round" />
      <circle cx="44" cy="20" r="5" fill="#E54D2E" />
    </svg>
  );
}

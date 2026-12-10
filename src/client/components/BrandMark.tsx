export function BrandMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="15.25" fill="#000000" stroke="#27272D" strokeWidth="1.5" />
      <path d="M 32 15 A 17 17 0 1 0 49 32" stroke="#FFFFFF" strokeWidth="7.5" strokeLinecap="round" />
      <circle cx="44" cy="20" r="5" fill="#FF4D2D" />
    </svg>
  );
}

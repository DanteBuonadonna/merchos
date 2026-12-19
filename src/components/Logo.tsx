/** A printer's registration mark: the target used to line up each ink on press. */
export function RegMark({ size = 22, className = "", dot = "var(--color-cyan)" }: { size?: number; className?: string; dot?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={className}>
      <circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="2.4" fill={dot} />
      <path d="M12 1v22M1 12h22" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export default function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-ink ${className}`}>
      <RegMark />
      <span className="display text-[24px] leading-none tracking-wide">MerchOS</span>
    </span>
  );
}

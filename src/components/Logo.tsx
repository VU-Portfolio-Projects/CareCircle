/** The CareCircle mark: a ring of three, the person and the two who help. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <circle cx={16} cy={16} r={12} fill="none" stroke="var(--brand)" strokeWidth={4} />
      <circle cx={16} cy={4} r={3.6} fill="var(--taken)" stroke="var(--paper)" strokeWidth={2} />
      <circle cx={5.6} cy={22} r={3.6} fill="var(--brand)" stroke="var(--paper)" strokeWidth={2} />
      <circle cx={26.4} cy={22} r={3.6} fill="var(--brand)" stroke="var(--paper)" strokeWidth={2} />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2.5 text-[1.15rem] font-extrabold tracking-tight">
      <Logo />
      CareCircle
    </span>
  );
}

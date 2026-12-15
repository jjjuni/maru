export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect x="4" y="4" width="56" height="56" rx="16" fill="#9A5B26" />
      <rect x="14" y="15.5" width="20" height="8" rx="2" fill="#FFFDF8" />
      <rect x="37" y="15.5" width="13" height="8" rx="2" fill="#F1DDC6" />
      <rect x="14" y="28" width="9" height="8" rx="2" fill="#F1DDC6" />
      <rect x="26" y="28" width="24" height="8" rx="2" fill="#FFFDF8" />
      <rect x="14" y="40.5" width="26" height="8" rx="2" fill="#FFFDF8" />
      <rect x="43" y="40.5" width="7" height="8" rx="2" fill="#F1DDC6" />
      <g fill="none" stroke="#9A5B26" strokeWidth="1.1" strokeLinecap="round" opacity="0.55">
        <path d="M17 19.5c3-1.2 6 1.2 9 0s4-1 6 0" />
        <path d="M29 32c3 1.2 5-1.2 8 0" />
        <path d="M17 44.5c4-1.2 7 1.2 11 0s6-1 9 0" />
      </g>
      {size > 48 && <ellipse cx="44" cy="32" rx="2.2" ry="1.4" fill="none" stroke="#9A5B26" strokeWidth="1.1" opacity="0.55" />}
    </svg>
  );
}

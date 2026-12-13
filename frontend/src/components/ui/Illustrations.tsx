import { useId } from "react";

/**
 * Small colour illustrations for Homes / Experiences / Services (the header tabs and the
 * "What would you like to host?" picker). Drawn for clonebnb as flat SVG shapes; they echo
 * the idea of Airbnb's 3D icons without reusing any of their artwork.
 *
 * Gradient ids come from useId(): the same icon renders twice (desktop and mobile header,
 * one of them display:none), and a gradient defined inside a hidden SVG would not paint.
 */
type Props = { size?: number; className?: string };

export function HouseArt({ size = 48, className }: Props) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fafafa" />
          <stop offset="1" stopColor="#c4c8ce" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#525b67" />
          <stop offset="1" stopColor="#1f2630" />
        </linearGradient>
        <radialGradient id={`${id}t`} cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#8fdc6f" />
          <stop offset="1" stopColor="#2e7d32" />
        </radialGradient>
      </defs>
      <ellipse cx="32" cy="55" rx="25" ry="3" fill="#000" opacity=".12" />
      <rect x="45" y="36" width="3" height="18" rx="1" fill="#7c5a3a" />
      <circle cx="46.5" cy="27" r="10.5" fill={`url(#${id}t)`} />
      <rect x="15" y="17" width="4" height="10" fill="#3a424d" />
      <path d="M11 31 30 17l14 10v27H11Z" fill={`url(#${id}w)`} />
      <path d="M7 33 30 14.5 49 28l-2 3.2-17-12L9.5 36Z" fill={`url(#${id}r)`} />
      <rect x="24" y="38" width="9" height="16" rx="1" fill="#e11d48" />
      <circle cx="31" cy="46.5" r=".9" fill="#fde68a" />
      <rect x="14.5" y="37" width="6" height="6" rx="1" fill="#9cc9f5" />
      <rect x="36" y="34" width="5" height="5" rx="1" fill="#9cc9f5" />
    </svg>
  );
}

export function BalloonArt({ size = 48, className }: Props) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden>
      <defs>
        <radialGradient id={`${id}e`} cx=".35" cy=".3" r=".85">
          <stop offset="0" stopColor="#ff8a7a" />
          <stop offset="1" stopColor="#c81e3c" />
        </radialGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fdba74" />
          <stop offset="1" stopColor="#f97316" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="60" rx="9" ry="1.8" fill="#000" opacity=".12" />
      <path d="M32 4C18 4 12 15 12 24c0 10 10 16.5 15 21.5h10C42 40.5 52 34 52 24 52 15 46 4 32 4Z" fill={`url(#${id}e)`} />
      <path d="M32 4c-6 0-9 11-9 20 0 10 4.5 16.5 7 21.5h4c2.5-5 7-11.5 7-21.5 0-9-3-20-9-20Z" fill={`url(#${id}s)`} />
      <path d="M27.5 45.5 28.5 51M36.5 45.5 35.5 51" stroke="#6b3d14" strokeWidth="1.2" />
      <rect x="27" y="50.5" width="10" height="7.5" rx="1.5" fill="#a16207" />
      <path d="M27 53.5h10" stroke="#78350f" strokeWidth="1" />
    </svg>
  );
}

export function BellArt({ size = 48, className }: Props) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}d`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#9aa1ab" />
          <stop offset=".35" stopColor="#eef0f2" />
          <stop offset="1" stopColor="#5f6670" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3f4650" />
          <stop offset="1" stopColor="#14181d" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="54" rx="24" ry="3" fill="#000" opacity=".14" />
      <rect x="29.5" y="15" width="5" height="10" rx="1" fill="#6b727c" />
      <rect x="26" y="12" width="12" height="4.5" rx="2.2" fill="#4b5260" />
      <path d="M13 46c0-13 8.5-21.5 19-21.5S51 33 51 46Z" fill={`url(#${id}d)`} />
      <path d="M21 39c0-5 3-9 6.5-10.5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity=".75" />
      <rect x="9" y="45.5" width="46" height="6.5" rx="3.2" fill={`url(#${id}b)`} />
    </svg>
  );
}

/** "All": a small globe (everything clonebnb offers, everywhere). */
export function GlobeArt({ size = 48, className }: Props) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden>
      <defs>
        <radialGradient id={`${id}o`} cx=".35" cy=".3" r=".85">
          <stop offset="0" stopColor="#8fd3fe" />
          <stop offset="1" stopColor="#1d64c8" />
        </radialGradient>
        <radialGradient id={`${id}l`} cx=".35" cy=".3" r=".9">
          <stop offset="0" stopColor="#a3e48a" />
          <stop offset="1" stopColor="#2f8a3a" />
        </radialGradient>
        <clipPath id={`${id}c`}>
          <circle cx="32" cy="29" r="22" />
        </clipPath>
      </defs>
      <ellipse cx="32" cy="58" rx="20" ry="2.5" fill="#000" opacity=".12" />
      <circle cx="32" cy="29" r="22" fill={`url(#${id}o)`} />
      <g clipPath={`url(#${id}c)`} fill={`url(#${id}l)`}>
        <path d="M14 14c5-4 12-5 16-3 3 2 1 6-3 7-3 1-4 4-2 7 2 2 0 5-4 5-4 1-7-2-8-6s-2-7 1-10Z" />
        <path d="M37 21c3-2 8-2 10 1 3 3 2 8-1 11-2 3-1 7-4 9-3 2-6 0-6-4 0-3-3-5-2-9 0-3 1-6 3-8Z" />
        <path d="M22 41c3-1 7 0 8 3 1 2-1 5-4 6-3 0-6-1-6-4 0-2 0-4 2-5Z" />
      </g>
      <ellipse cx="24" cy="17" rx="6" ry="3.5" fill="#fff" opacity=".35" transform="rotate(-30 24 17)" />
      <circle cx="32" cy="29" r="22" fill="none" stroke="#0f3d7a" strokeOpacity=".25" strokeWidth="1" />
    </svg>
  );
}

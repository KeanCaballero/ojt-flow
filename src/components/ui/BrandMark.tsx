import { useId } from 'react';

export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const bgId = `chrono-bg-${uid}`;
  const ringId = `chrono-ring-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="16" y1="8" x2="112" y2="124" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#138A80" />
          <stop offset="100%" stopColor="#094C47" />
        </linearGradient>
        <linearGradient id={ringId} x1="30" y1="24" x2="98" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#99F6E4" />
          <stop offset="55%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#CCFBF1" />
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="30" fill={`url(#${bgId})`} />
      <rect
        x="2"
        y="2"
        width="124"
        height="124"
        rx="28"
        stroke="#FFFFFF"
        strokeOpacity="0.16"
        strokeWidth="2"
      />
      <circle cx="64" cy="64" r="36" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="11" />
      <path
        d="M64 28 A36 36 0 1 1 32.5 81.5"
        stroke={`url(#${ringId})`}
        strokeWidth="11"
        strokeLinecap="round"
      />
      <path
        d="M64 44 V64 L79 73"
        stroke="#FFFFFF"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="64" cy="28" r="5.5" fill="#5EEAD4" />
      <circle cx="64" cy="64" r="4.5" fill="#094C47" />
    </svg>
  );
}

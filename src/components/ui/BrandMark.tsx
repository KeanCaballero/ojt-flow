export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="128" height="128" rx="28" fill="#0F766E" />
      <rect
        x="6"
        y="6"
        width="116"
        height="116"
        rx="22"
        stroke="#2DD4BF"
        strokeOpacity="0.28"
        strokeWidth="2"
      />
      <path
        d="M64 26A38 38 0 1 1 28.4 77.2"
        stroke="#FAFAF9"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d="M49 64.5L60 75.5L83 50.5"
        stroke="#99F6E4"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="64" cy="26" r="4.5" fill="#FAFAF9" />
    </svg>
  );
}

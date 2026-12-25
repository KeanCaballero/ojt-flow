import { cn } from '@/lib/cn';

export interface NavIconProps {
  active?: boolean;
  className?: string;
}

/**
 * Handcrafted AAA duotone/filled active navigation icons (1.85px crisp outline when inactive,
 * filled + soft translucent duotone surface when active — inspired by Apple Health & Linear).
 */
export function HomeNavIcon({ active = false, className = 'h-5 w-5' }: NavIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={cn(
        'transition-[fill-opacity,stroke-width,transform] duration-200',
        className,
        active && 'animate-nav-pop',
      )}
      aria-hidden="true"
    >
      <path
        d="M3.75 10.6 12 3.75l8.25 6.85v8.65a1.75 1.75 0 0 1-1.75 1.75h-4.25v-5.75a1.25 1.25 0 0 0-1.25-1.25h-2a1.25 1.25 0 0 0-1.25 1.25V21H5.5a1.75 1.75 0 0 1-1.75-1.75V10.6Z"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.2 : 0}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="transition-[fill-opacity,stroke-width] duration-200"
      />
      {active && (
        <path
          d="M9.75 21v-5.75c0-.69.56-1.25 1.25-1.25h2c.69 0 1.25.56 1.25 1.25V21"
          fill="currentColor"
          fillOpacity="0.4"
        />
      )}
    </svg>
  );
}

export function AttendanceNavIcon({ active = false, className = 'h-5 w-5' }: NavIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={cn(
        'transition-[fill-opacity,stroke-width,transform] duration-200',
        className,
        active && 'animate-nav-pop',
      )}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="8.75"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.2 : 0}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.85}
        className="transition-[fill-opacity,stroke-width] duration-200"
      />
      <path
        d="M12 7.5V12l3.2 2"
        stroke="currentColor"
        strokeWidth={active ? 2.1 : 1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {active && <circle cx="12" cy="12" r="1.35" fill="currentColor" />}
    </svg>
  );
}

export function JournalNavIcon({ active = false, className = 'h-5 w-5' }: NavIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={cn(
        'transition-[fill-opacity,stroke-width,transform] duration-200',
        className,
        active && 'animate-nav-pop',
      )}
      aria-hidden="true"
    >
      <path
        d="M4 5.75A2.25 2.25 0 0 1 6.25 3.5H12v16.5H6.25A2.25 2.25 0 0 0 4 21.5V5.75Z"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.22 : 0}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.85}
        strokeLinejoin="round"
        className="transition-[fill-opacity,stroke-width] duration-200"
      />
      <path
        d="M20 5.75A2.25 2.25 0 0 0 17.75 3.5H12v16.5h5.75A2.25 2.25 0 0 1 20 21.5V5.75Z"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.12 : 0}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.85}
        strokeLinejoin="round"
        className="transition-[fill-opacity,stroke-width] duration-200"
      />
    </svg>
  );
}

export function ReportsNavIcon({ active = false, className = 'h-5 w-5' }: NavIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={cn(
        'transition-[fill-opacity,stroke-width,transform] duration-200',
        className,
        active && 'animate-nav-pop',
      )}
      aria-hidden="true"
    >
      <path
        d="M6.5 3.5h7.25L18.5 8.25V19a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5Z"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.2 : 0}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.85}
        strokeLinejoin="round"
        className="transition-[fill-opacity,stroke-width] duration-200"
      />
      <path
        d="M13.5 3.75V8.5h4.75M8.5 13h7M8.5 16.5h4.5"
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ProfileNavIcon({ active = false, className = 'h-5 w-5' }: NavIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={cn(
        'transition-[fill-opacity,stroke-width,transform] duration-200',
        className,
        active && 'animate-nav-pop',
      )}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="8.25"
        r="3.75"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.24 : 0}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.85}
        className="transition-[fill-opacity,stroke-width] duration-200"
      />
      <path
        d="M4.75 19.75c.6-3.2 3.35-5.25 7.25-5.25s6.65 2.05 7.25 5.25"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.16 : 0}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.85}
        strokeLinecap="round"
        className="transition-[fill-opacity,stroke-width] duration-200"
      />
    </svg>
  );
}

export function OrgNavIcon({ active = false, className = 'h-5 w-5' }: NavIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={cn(
        'transition-[fill-opacity,stroke-width,transform] duration-200',
        className,
        active && 'animate-nav-pop',
      )}
      aria-hidden="true"
    >
      <path
        d="M4.5 20.5V5.5A1.5 1.5 0 0 1 6 4h7a1.5 1.5 0 0 1 1.5 1.5v15H4.5Z"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.22 : 0}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.85}
        strokeLinejoin="round"
        className="transition-[fill-opacity,stroke-width] duration-200"
      />
      <path
        d="M14.5 10.5H18A1.5 1.5 0 0 1 19.5 12v8.5h-5M8 8.5h2.5M8 12h2.5M8 15.5h2.5"
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

import { ShipId } from '../game/types';

interface ShipSilhouetteProps {
  shipId: ShipId;
  className?: string;
}

export function ShipSilhouette({ shipId, className = 'w-10 h-10' }: ShipSilhouetteProps) {
  if (shipId === 'storm') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
        <path
          d="M32 8L40 22L52 25L56 44L44 48L38 42H26L20 48L8 44L12 25L24 22L32 8Z"
          fill="#94A3B8"
        />
        <rect x="17" y="15" width="4" height="14" rx="1" fill="#EA580C" />
        <rect x="43" y="15" width="4" height="14" rx="1" fill="#EA580C" />
        <ellipse cx="32" cy="27" rx="3.5" ry="7.5" fill="#0F172A" />
        <ellipse cx="32" cy="26" rx="2" ry="4.5" fill="#38BDF8" />
        <path d="M23 48L26 57L29 48H23ZM35 48L38 57L41 48H35Z" fill="#F97316" />
      </svg>
    );
  }

  if (shipId === 'mirage') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
        <path
          d="M32 5L39 27L55 31L49 46L37 41L32 49L27 41L15 46L9 31L25 27L32 5Z"
          fill="#E2E8F0"
        />
        <rect x="14" y="33" width="7" height="3" fill="#0284C7" />
        <rect x="43" y="33" width="7" height="3" fill="#0284C7" />
        <ellipse cx="32" cy="25" rx="3" ry="8" fill="#0F172A" />
        <ellipse cx="32" cy="24" rx="1.7" ry="5" fill="#38BDF8" />
        <path d="M26 47L29 57L32 49L35 57L38 47H26Z" fill="#38BDF8" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <path
        d="M32 6L42 29L55 42L46 47L37 41L32 49L27 41L18 47L9 42L22 29L32 6Z"
        fill="#CBD5E1"
      />
      <rect x="15" y="36" width="7" height="3.5" fill="#F59E0B" />
      <rect x="42" y="36" width="7" height="3.5" fill="#F59E0B" />
      <ellipse cx="32" cy="26" rx="3.2" ry="7.5" fill="#0F172A" />
      <ellipse cx="32" cy="25" rx="1.8" ry="4.5" fill="#38BDF8" />
      <path d="M24 47L27 57L30 47H24ZM34 47L37 57L40 47H34Z" fill="#F59E0B" />
    </svg>
  );
}

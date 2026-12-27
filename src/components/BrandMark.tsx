/**
 * Vision — Horizon Brand Mark
 * Author: saulgabriel
 *
 * Minimalist rising semicircle over a clean architectural baseline (24x24 grid).
 */

interface BrandMarkProps {
  className?: string;
  size?: number;
}

export function BrandMark({ className, size = 24 }: BrandMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path d="M5.5 13.75a6.5 6.5 0 0 1 13 0H5.5Z" fill="currentColor" />
      <rect x="2.5" y="15.75" width="19" height="1.75" rx="0.4" fill="currentColor" />
    </svg>
  );
}

/**
 * Vision — Thin GPU-composited progress bar
 * Author: saulgabriel
 */

import { motion } from 'motion/react';

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface ProgressBarProps {
  percent: number;
  tone?: 'accent' | 'milestone';
  ticks?: boolean;
  label?: string;
  thickness?: 'thin' | 'regular';
}

export function ProgressBar({
  percent,
  tone = 'accent',
  ticks = false,
  label,
  thickness = 'thin',
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));
  const fill = tone === 'milestone' || clamped >= 100 ? 'bg-milestone' : 'bg-accent';

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={`relative w-full overflow-x-clip bg-bg-subtle ${thickness === 'thin' ? 'h-[3px]' : 'h-[5px]'}`}
    >
      <motion.div
        className={`absolute inset-0 origin-left ${fill}`}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: clamped / 100 }}
        transition={{ duration: 0.55, ease: EASE }}
      />
      {ticks &&
        [25, 50, 75].map((tick) => (
          <span
            key={tick}
            aria-hidden="true"
            className="absolute -bottom-1 -top-1 w-px bg-text-muted/35"
            style={{ left: `${tick}%` }}
          />
        ))}
    </div>
  );
}

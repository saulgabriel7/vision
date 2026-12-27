/**
 * Vision — Thin progress bar
 * Author: saulgabriel
 */

import { motion } from 'motion/react';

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
  const width = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));
  const fill = tone === 'milestone' || width >= 100 ? 'bg-milestone' : 'bg-accent';

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(width)}
      className={`relative w-full bg-bg-subtle ${thickness === 'thin' ? 'h-[3px]' : 'h-[5px]'}`}
    >
      <motion.div
        className={`absolute inset-y-0 left-0 ${fill}`}
        initial={false}
        animate={{ width: `${width}%` }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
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

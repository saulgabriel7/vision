/**
 * Vision — Privacy-aware money display (tabular mono)
 * Author: saulgabriel
 *
 * Always renders the formatted pt-BR BRL figure; Privacy Mode (Shift + P)
 * applies a soft CSS blur via [data-privacy="true"] .privacy-value so photos,
 * titles, and percentages remain crisp.
 */

import { formatCentsBRL } from '../../utils';

interface MoneyProps {
  cents: number;
  className?: string;
  /** Prefix "+" for positive values or "−" for explicit outflows. */
  sign?: 'plus' | 'minus';
  suffix?: string;
}

export function Money({ cents, className = '', sign, suffix }: MoneyProps) {
  const base = formatCentsBRL(Math.abs(cents));
  const negative = cents < 0;
  const prefix = sign === 'plus' ? '+' : sign === 'minus' || negative ? '\u2212' : '';

  return (
    <span className={`font-mono tabular-nums whitespace-nowrap ${className}`}>
      <span className="privacy-value inline-block">
        {prefix}
        {base}
      </span>
      {suffix}
    </span>
  );
}

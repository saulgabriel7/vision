/**
 * Vision — BRL money input (stores integer cents)
 * Author: saulgabriel
 */

import { useEffect, useState } from 'react';
import { formatCentsInput, parseBRLToCents } from '../../utils';
import { inputClass } from './styles';

interface MoneyInputProps {
  id?: string;
  value: number;
  onChange: (cents: number) => void;
  placeholder?: string;
  invalid?: boolean;
  ariaLabel?: string;
  autoFocus?: boolean;
}

export function MoneyInput({
  id,
  value,
  onChange,
  placeholder = '0,00',
  invalid,
  ariaLabel,
  autoFocus,
}: MoneyInputProps) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState(() => (value > 0 ? formatCentsInput(value) : ''));

  // Re-sync the visible text with external value changes while not typing
  useEffect(() => {
    if (!focused) {
      setText(value > 0 ? formatCentsInput(value) : '');
    }
  }, [value, focused]);

  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-text-muted"
      >
        R$
      </span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        value={text}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        data-autofocus={autoFocus ? '' : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event) => {
          const raw = event.target.value.replace(/[^\d.,]/g, '');
          setText(raw);
          onChange(Math.max(0, parseBRLToCents(raw)));
        }}
        className={`${inputClass} pl-9 font-mono tabular-nums ${!focused && value > 0 ? 'privacy-value' : ''}`}
      />
    </div>
  );
}

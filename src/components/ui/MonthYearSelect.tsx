/**
 * Vision — Month + year selector (YYYY-MM), Safari-safe
 * Author: saulgabriel
 */

import type { YearMonth } from '../../types';
import { MONTHS_PT_BR, formatYearMonth, parseYearMonth } from '../../utils';
import { SelectBox } from './Field';

interface MonthYearSelectProps {
  idPrefix: string;
  value: YearMonth;
  onChange: (value: YearMonth) => void;
  years?: readonly number[];
}

export function MonthYearSelect({
  idPrefix,
  value,
  onChange,
  years,
}: MonthYearSelectProps) {
  const { year, month } = parseYearMonth(value);
  const currentYear = new Date().getFullYear();
  const defaultYears = [
    currentYear - 1,
    currentYear,
    currentYear + 1,
    currentYear + 2,
    currentYear + 3,
    currentYear + 4,
  ];
  const yearOptions = Array.from(new Set([...(years ?? defaultYears), year])).sort((a, b) => a - b);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_104px] gap-2">
      <SelectBox
        id={`${idPrefix}-month`}
        aria-label="Mês"
        value={month}
        onChange={(event) => onChange(formatYearMonth(year, Number(event.target.value)))}
      >
        {MONTHS_PT_BR.map((m, index) => (
          <option key={m.full} value={index + 1}>
            {m.full}
          </option>
        ))}
      </SelectBox>
      <SelectBox
        id={`${idPrefix}-year`}
        aria-label="Ano"
        value={year}
        onChange={(event) => onChange(formatYearMonth(Number(event.target.value), month))}
        className="font-mono"
      >
        {yearOptions.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </SelectBox>
    </div>
  );
}

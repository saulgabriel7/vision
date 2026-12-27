/**
 * Vision — Board: serene empty state
 * Author: saulgabriel
 */

import { buttonClass } from '../ui';

interface EmptyBoardProps {
  onCreate: () => void;
  onLoadDemo: () => void;
  busy: boolean;
}

export function EmptyBoard({ onCreate, onLoadDemo, busy }: EmptyBoardProps) {
  return (
    <div className="relative overflow-hidden rounded-[8px] border border-border bg-surface px-6 py-16 sm:px-12 sm:py-24">
      <svg
        aria-hidden="true"
        viewBox="0 0 800 400"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full text-border"
        fill="none"
        stroke="currentColor"
      >
        <line x1="0" y1="300" x2="800" y2="300" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d="M80 300 V250 H260 V200 H440 V150 H620 V100 H720" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1="400" y1="0" x2="400" y2="400" strokeWidth="1" strokeDasharray="2 6" vectorEffect="non-scaling-stroke" />
      </svg>
      <span aria-hidden="true" className="absolute left-4 top-3 font-mono text-xs text-text-muted/70">+</span>
      <span aria-hidden="true" className="absolute right-4 top-3 font-mono text-xs text-text-muted/70">+</span>
      <span aria-hidden="true" className="absolute bottom-3 left-4 font-mono text-xs text-text-muted/70">+</span>
      <span aria-hidden="true" className="absolute bottom-3 right-4 font-mono text-xs text-text-muted/70">+</span>

      <div className="relative mx-auto max-w-xl text-center">
        <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-text-muted tabular-nums">
          00 metas · Vision 2027
        </div>
        <h2 className="mt-4 font-serif text-4xl leading-[1.08] tracking-tight text-text-hero sm:text-5xl">
          Um ano inteiro, desenhado com intenção.
        </h2>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-text-muted sm:text-[15px]">
          Comece por uma meta com valor, prazo e propósito. Nenhum saldo é presumido: os números
          nascem dos seus aportes e ficam sincronizados na sua conta.
        </p>
        <div className="mt-9 flex flex-col items-center gap-3">
          <button type="button" onClick={onCreate} className={buttonClass('primary')}>
            Criar minha primeira meta de 2027
          </button>
          <button
            type="button"
            onClick={onLoadDemo}
            disabled={busy}
            className="text-xs text-text-muted underline decoration-border underline-offset-4 transition-colors hover:text-text-hero disabled:opacity-50"
          >
            Carregar 3 metas de demonstração
          </button>
        </div>
      </div>
    </div>
  );
}

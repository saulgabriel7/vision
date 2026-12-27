/**
 * Vision — Shared class tokens
 * Author: saulgabriel
 */

export const inputClass =
  'block h-10 w-full rounded-[6px] border border-border bg-surface-elevated px-3 text-sm text-text-hero placeholder:text-text-muted/60 transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15 aria-[invalid=true]:border-danger';

export const textareaClass =
  'block min-h-[104px] w-full resize-y rounded-[6px] border border-border bg-surface-elevated px-3 py-2.5 text-sm leading-relaxed text-text-hero placeholder:text-text-muted/60 transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15';

export const monoLabel =
  'font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted';

export const iconButton =
  'inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-border bg-surface-elevated text-text-muted transition-colors hover:text-text-hero disabled:cursor-not-allowed disabled:opacity-40';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-contrast hover:bg-accent/90 border border-accent',
  secondary:
    'border border-border bg-surface-elevated text-text-hero hover:bg-bg-subtle',
  ghost: 'border border-transparent text-text-muted hover:text-text-hero',
  danger: 'border border-danger/40 text-danger hover:bg-danger/5',
};

const SIZE: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
};

export function buttonClass(
  variant: ButtonVariant = 'secondary',
  size: ButtonSize = 'md',
): string {
  return `inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[6px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${VARIANT[variant]} ${SIZE[size]}`;
}

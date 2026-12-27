/**
 * Vision — Inline confirmation (never native confirm())
 * Author: saulgabriel
 */

import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { buttonClass } from './styles';

interface InlineConfirmProps {
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
  tone?: 'danger' | 'neutral';
}

export function InlineConfirm({
  message,
  confirmLabel,
  cancelLabel = 'Cancelar',
  onConfirm,
  onCancel,
  busy = false,
  tone = 'danger',
}: InlineConfirmProps) {
  return (
    <motion.div
      role="group"
      aria-label="Confirmação"
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.18 }}
      className="overflow-hidden"
    >
      <div
        className={`flex flex-col gap-3 rounded-[6px] border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
          tone === 'danger' ? 'border-danger/30 bg-danger/[0.04]' : 'border-border bg-bg-subtle'
        }`}
      >
        <div className="text-sm text-text-hero">{message}</div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={buttonClass('secondary', 'sm')}
            data-autofocus=""
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={buttonClass(tone === 'danger' ? 'danger' : 'primary', 'sm')}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

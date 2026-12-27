/**
 * Vision — Accessible drawer and modal shells
 * Author: saulgabriel
 *
 * Render inside <AnimatePresence> from the parent so exit animations play.
 */

import { useRef, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { useDialogBehavior } from '../../hooks/useDialogBehavior';
import { useMediaQuery } from '../../hooks/useMediaQuery';

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface DrawerShellProps {
  labelledBy: string;
  onRequestClose: () => void;
  header: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

export function DrawerShell({
  labelledBy,
  onRequestClose,
  header,
  footer,
  children,
}: DrawerShellProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const isDesktop = useMediaQuery('(min-width: 768px)');
  useDialogBehavior(panelRef, onRequestClose);

  const hidden = isDesktop ? { x: '100%', y: 0 } : { x: 0, y: '100%' };

  return (
    <div className="fixed inset-0 z-50">
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-black/35"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        onClick={onRequestClose}
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        initial={hidden}
        animate={{ x: 0, y: 0 }}
        exit={hidden}
        transition={{ type: 'tween', duration: 0.34, ease: EASE }}
        className="absolute inset-x-0 bottom-0 top-[4dvh] flex flex-col overflow-hidden rounded-t-[8px] border-t border-border bg-surface shadow-[0_-24px_48px_-24px_rgba(0,0,0,0.35)] focus:outline-none md:inset-y-0 md:left-auto md:right-0 md:top-0 md:w-[min(620px,100vw)] md:rounded-none md:border-l md:border-t-0 md:shadow-[-24px_0_48px_-24px_rgba(0,0,0,0.3)]"
      >
        {header}
        <div className="flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer && (
          <div className="border-t border-border bg-surface px-5 py-3.5 pb-safe sm:px-7">
            {footer}
          </div>
        )}
      </motion.div>
    </div>
  );
}

interface ModalShellProps {
  labelledBy: string;
  onRequestClose: () => void;
  children: ReactNode;
  size?: 'md' | 'lg';
}

export function ModalShell({ labelledBy, onRequestClose, children, size = 'md' }: ModalShellProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogBehavior(panelRef, onRequestClose);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6">
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-black/40"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onRequestClose}
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 12 }}
        transition={{ duration: 0.24, ease: EASE }}
        className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[8px] border border-border bg-surface shadow-[0_24px_64px_-24px_rgba(0,0,0,0.45)] focus:outline-none sm:rounded-[8px] ${
          size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg'
        }`}
      >
        {children}
      </motion.div>
    </div>
  );
}

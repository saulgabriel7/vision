/**
 * Vision — Post-login Sunrise Greeting Overlay
 * Author: saulgabriel
 *
 * Shown briefly (~2.4s) strictly on an interactive login (!user -> user) while
 * the continuous HorizonBackdrop rises into view and DataProvider preloads.
 */

import { useEffect } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { monoLabel } from './ui';

interface SunriseTransitionProps {
  onContinue: () => void;
  durationMs?: number;
}

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function SunriseTransition({
  onContinue,
  durationMs = 2400,
}: SunriseTransitionProps) {
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      onContinue();
      return;
    }

    const timer = window.setTimeout(onContinue, durationMs);
    return () => window.clearTimeout(timer);
  }, [onContinue, durationMs]);

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: EASE }}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center px-6 text-center"
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.55, delay: 0.14, ease: EASE }}
        className="flex flex-col items-center gap-4"
      >
        <span className={`${monoLabel} flex items-center gap-2 text-text-hero/75`}>
          <span aria-hidden="true" className="text-accent">
            +
          </span>
          Vision Board pronto
        </span>

        <h1 className="font-serif text-5xl leading-[1.02] tracking-tight text-text-hero sm:text-6xl md:text-7xl">
          Seu ano, em <em className="italic text-accent">foco.</em>
        </h1>

        <motion.button
          type="button"
          onClick={onContinue}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.5, ease: EASE }}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface/65 px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted backdrop-blur-sm transition-colors hover:border-accent/50 hover:text-text-hero"
        >
          <span>Abrir agora</span>
          <ArrowRight aria-hidden="true" className="h-3 w-3" strokeWidth={1.75} />
        </motion.button>
      </motion.div>
    </motion.div>
  );
}

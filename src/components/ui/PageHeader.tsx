/**
 * Vision — Editorial page header + page transition wrapper
 * Author: saulgabriel
 */

import type { ReactNode } from 'react';
import { motion } from 'motion/react';

interface PageHeaderProps {
  indexLabel: string;
  sectionCode: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function PageHeader({ indexLabel, sectionCode, title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-5 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-2">
        <div className="flex items-center gap-3 font-mono text-xs uppercase tracking-[0.14em] text-text-muted tabular-nums">
          <span aria-hidden="true">+</span>
          <span>{indexLabel}</span>
          <span aria-hidden="true" className="text-border">/</span>
          <span>{sectionCode}</span>
        </div>
        <h1 className="font-serif text-4xl leading-[1.05] tracking-tight text-text-hero sm:text-5xl">
          {title}
        </h1>
        {subtitle && (
          <p className="max-w-2xl text-sm leading-relaxed text-text-muted sm:text-[15px]">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-8"
    >
      {children}
    </motion.section>
  );
}

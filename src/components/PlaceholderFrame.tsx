/**
 * Vision — Editorial Placeholder Frame (Phase 1)
 * Author: saulgabriel
 */

import type { ReactNode } from 'react';
import { motion } from 'motion/react';

export interface PlaceholderMetric {
  label: string;
  value: string;
  hint: string;
  tone?: 'default' | 'accent' | 'milestone';
}

interface PlaceholderFrameProps {
  indexLabel: string;
  sectionCode: string;
  title: string;
  subtitle: string;
  metrics: readonly PlaceholderMetric[];
  footerNote: string;
  children?: ReactNode;
}

export function PlaceholderFrame({
  indexLabel,
  sectionCode,
  title,
  subtitle,
  metrics,
  footerNote,
  children,
}: PlaceholderFrameProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      {/* Editorial Section Header */}
      <div className="flex flex-col gap-3 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-3 font-mono text-xs uppercase tracking-[0.14em] text-text-muted tabular-nums">
            <span>+</span>
            <span>{indexLabel}</span>
            <span className="text-border">/</span>
            <span>{sectionCode}</span>
          </div>
          <h1 className="font-serif text-4xl leading-[1.08] tracking-tight text-text-hero sm:text-5xl">
            {title}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-text-muted sm:text-[15px]">
            {subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start rounded-[6px] border border-border bg-surface px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-text-muted tabular-nums sm:self-end">
          <span className="text-accent">+</span>
          <span>Fase 1 — Fundação</span>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {metrics.map((metric) => {
          const valueColor =
            metric.tone === 'accent'
              ? 'text-accent'
              : metric.tone === 'milestone'
                ? 'text-milestone'
                : 'text-text-hero';

          return (
            <div
              key={metric.label}
              className="rounded-[8px] border border-border bg-surface p-5"
            >
              <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted">
                <span>{metric.label}</span>
                <span aria-hidden="true">+</span>
              </div>
              <div
                className={`mt-3 font-mono text-2xl font-medium tracking-tight tabular-nums ${valueColor}`}
              >
                {metric.value}
              </div>
              <p className="mt-1.5 text-xs text-text-muted">{metric.hint}</p>
            </div>
          );
        })}
      </div>

      {/* Clean Architectural Canvas Placeholder */}
      <div className="relative rounded-[8px] border border-border bg-surface p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none flex items-center justify-between font-mono text-xs text-text-muted/60"
        >
          <span>+</span>
          <span>+</span>
        </div>

        <div className="my-6">{children}</div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 font-mono text-[11px] text-text-muted tabular-nums">
          <span>{footerNote}</span>
          <span>saulgabriel / vision</span>
        </div>
      </div>
    </motion.section>
  );
}

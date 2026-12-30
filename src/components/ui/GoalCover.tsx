/**
 * Vision — 4:3 goal cover with architectural construction placeholder
 * Author: saulgabriel
 */

import type { GoalCategory } from '../../types';
import { getCategoryOption } from '../../utils';

interface GoalCoverProps {
  url: string | null;
  category: GoalCategory;
  alt?: string;
  generating?: boolean;
  compact?: boolean;
  zoomOnHover?: boolean;
}

export function GoalCover({
  url,
  category,
  alt = '',
  generating = false,
  compact = false,
  zoomOnHover = false,
}: GoalCoverProps) {
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-bg-subtle">
      {url ? (
        <img
          src={url}
          alt={alt}
          draggable={false}
          loading="lazy"
          decoding="async"
          className={`h-full w-full object-cover ${
            zoomOnHover
              ? 'transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.025]'
              : ''
          }`}
        />
      ) : (
        <ConstructionPlaceholder
          category={category}
          generating={generating}
          compact={compact}
        />
      )}
    </div>
  );
}

function ConstructionPlaceholder({
  category,
  generating = false,
  compact = false,
}: {
  category: GoalCategory;
  generating?: boolean;
  compact?: boolean;
}) {
  const gridX = [50, 100, 150, 200, 250, 300, 350];
  const gridY = [50, 100, 150, 200, 250];

  return (
    <>
      <svg
        viewBox="0 0 400 300"
        aria-hidden="true"
        className="absolute inset-0 h-full w-full text-border"
        fill="none"
        stroke="currentColor"
      >
        {gridX.map((x) => (
          <line key={`x${x}`} x1={x} y1={0} x2={x} y2={300} strokeWidth={1} strokeOpacity={0.55} vectorEffect="non-scaling-stroke" />
        ))}
        {gridY.map((y) => (
          <line key={`y${y}`} x1={0} y1={y} x2={400} y2={y} strokeWidth={1} strokeOpacity={0.55} vectorEffect="non-scaling-stroke" />
        ))}
        <line x1={0} y1={0} x2={400} y2={300} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <line x1={400} y1={0} x2={0} y2={300} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <rect x={100} y={75} width={200} height={150} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <circle cx={200} cy={150} r={75} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        {/* Ascending step echoing the brand mark */}
        <path d="M50 250 H150 V200 H250 V150 H350" strokeWidth={1.5} className="text-text-muted" strokeOpacity={0.45} vectorEffect="non-scaling-stroke" />
      </svg>
      {!compact && (
        <>
          <span aria-hidden="true" className="absolute left-2.5 top-1.5 font-mono text-xs text-text-muted/70">+</span>
          <span aria-hidden="true" className="absolute right-2.5 top-1.5 font-mono text-xs text-text-muted/70">+</span>
          <span aria-hidden="true" className="absolute bottom-1.5 right-2.5 font-mono text-xs text-text-muted/70">+</span>
          <span
            className={`absolute bottom-2 left-3 font-mono text-[10px] uppercase tracking-[0.14em] ${
              generating ? 'animate-pulse text-accent' : 'text-text-muted'
            }`}
          >
            {generating
              ? `${getCategoryOption(category).indexLabel} · Gerando capa via IA`
              : `${getCategoryOption(category).indexLabel} · Sem capa`}
          </span>
        </>
      )}
    </>
  );
}

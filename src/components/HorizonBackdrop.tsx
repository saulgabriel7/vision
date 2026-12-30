/**
 * Vision — Continuous Ambient Horizon Backdrop (<canvas>)
 * Author: saulgabriel
 *
 * Mounted outside auth gates so the rising BrandMark semicircle never unmounts
 * across login -> sunrise -> app transitions. Respects prefers-reduced-motion.
 */

import { useEffect, useRef } from 'react';
import { useApp } from './AppContext';

export type HorizonBackdropMode = 'login' | 'sunrise' | 'app';

interface HorizonTarget {
  horizonRatio: number;
  sunRise: number;
  ambientOpacity: number;
  arcSpread: number;
  glowScale: number;
}

const MODE_TARGETS: Record<HorizonBackdropMode, HorizonTarget> = {
  login: {
    horizonRatio: 0.68,
    sunRise: 0.08,
    ambientOpacity: 0.9,
    arcSpread: 0.92,
    glowScale: 0.95,
  },
  sunrise: {
    horizonRatio: 0.48,
    sunRise: 1.0,
    ambientOpacity: 1.0,
    arcSpread: 1.12,
    glowScale: 1.25,
  },
  app: {
    horizonRatio: 0.28,
    sunRise: 0.85,
    ambientOpacity: 0.38,
    arcSpread: 1.0,
    glowScale: 0.9,
  },
};

interface Palette {
  bg: string;
  accent: string;
  accentDeep: string;
  milestone: string;
  line: string;
  isDark: boolean;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = Number.parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const PALETTES: Record<'light' | 'dark', Palette> = {
  dark: {
    bg: '#111412',
    accent: '#5EA88A',
    accentDeep: '#1D4D3E',
    milestone: '#D8B982',
    line: '#5EA88A',
    isDark: true,
  },
  light: {
    bg: '#F6F3EC',
    accent: '#1D4D3E',
    accentDeep: '#1D4D3E',
    milestone: '#A87C3E',
    line: '#1D4D3E',
    isDark: false,
  },
};

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

export function HorizonBackdrop({ mode }: { mode: HorizonBackdropMode }) {
  const { theme } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef<HorizonBackdropMode>(mode);
  const themeRef = useRef<'light' | 'dark'>(theme);
  const stateRef = useRef<HorizonTarget>({ ...MODE_TARGETS[mode] });
  const pointerRef = useRef({ targetX: 0, targetY: 0, x: 0, y: 0 });
  const redrawRef = useRef<(() => void) | null>(null);

  modeRef.current = mode;
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId: number | null = null;
    let orientationTimer: number | null = null;
    let lastTime = performance.now();

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now: number) => {
      const palette = PALETTES[themeRef.current];
      const current = stateRef.current;
      const pointer = pointerRef.current;
      const elapsedSec = now * 0.001;
      const breath = reducedMotion ? 0 : Math.sin(elapsedSec * 0.85) * 0.5 + 0.5;

      ctx.clearRect(0, 0, width, height);

      // Subtle atmospheric canvas layer faded by ambientOpacity
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, current.ambientOpacity));

      const parallaxX = reducedMotion ? 0 : pointer.x * Math.min(28, width * 0.02);
      const parallaxY = reducedMotion ? 0 : pointer.y * Math.min(14, height * 0.015);
      const baseRadius = Math.max(92, Math.min(width, height) * (width < 640 ? 0.24 : 0.2));
      const cx = width * 0.5 + parallaxX;
      const horizonY = height * current.horizonRatio + parallaxY * 0.6;

      // 1. Ambient sunrise radial glow (warm milestone + calm accent)
      const glowRadius = baseRadius * (3.15 + breath * 0.18) * current.glowScale;
      const glowGrad = ctx.createRadialGradient(
        cx,
        horizonY,
        baseRadius * 0.15,
        cx,
        horizonY,
        glowRadius,
      );
      if (palette.isDark) {
        glowGrad.addColorStop(0, rgba(palette.milestone, 0.22 * (0.45 + 0.55 * current.sunRise)));
        glowGrad.addColorStop(0.28, rgba(palette.accent, 0.2 * (0.45 + 0.55 * current.sunRise)));
        glowGrad.addColorStop(0.62, rgba(palette.accentDeep, 0.11));
        glowGrad.addColorStop(1, rgba(palette.bg, 0));
      } else {
        glowGrad.addColorStop(0, rgba(palette.milestone, 0.19 * (0.4 + 0.6 * current.sunRise)));
        glowGrad.addColorStop(0.32, rgba(palette.accent, 0.1 * (0.35 + 0.65 * current.sunRise)));
        glowGrad.addColorStop(0.68, rgba(palette.milestone, 0.035));
        glowGrad.addColorStop(1, rgba(palette.bg, 0));
      }
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Above-horizon clipped group: concentric arcs + BrandMark semicircle
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, horizonY);
      ctx.clip();

      // 3 fine concentric architectural arcs (1px)
      const arcMultipliers = [1.45, 2.02, 2.68];
      arcMultipliers.forEach((mult, idx) => {
        const r =
          baseRadius *
          mult *
          current.arcSpread *
          (1 + breath * 0.015 * (idx + 1));
        const arcCenterY = horizonY + baseRadius * (1 - current.sunRise) * 0.12;
        const baseAlpha = palette.isDark
          ? [0.22, 0.14, 0.08][idx]!
          : [0.16, 0.1, 0.06][idx]!;

        ctx.beginPath();
        ctx.arc(cx, arcCenterY, r, Math.PI, 0, false);
        ctx.lineWidth = 1;
        ctx.strokeStyle =
          idx === 0
            ? rgba(palette.milestone, baseAlpha * (0.55 + 0.45 * current.sunRise))
            : rgba(palette.line, baseAlpha * (0.5 + 0.5 * current.sunRise));
        ctx.stroke();
      });

      // Rising semicircle sun (geometry matching BrandMark)
      const sunY = horizonY + baseRadius * (1 - current.sunRise) * 0.96;
      const sunGrad = ctx.createLinearGradient(cx, sunY - baseRadius, cx, horizonY);
      if (palette.isDark) {
        sunGrad.addColorStop(0, rgba(palette.milestone, 0.42 + breath * 0.05));
        sunGrad.addColorStop(0.55, rgba(palette.accent, 0.34));
        sunGrad.addColorStop(1, rgba(palette.accentDeep, 0.14));
      } else {
        sunGrad.addColorStop(0, rgba(palette.milestone, 0.3 + breath * 0.04));
        sunGrad.addColorStop(0.55, rgba(palette.accent, 0.18));
        sunGrad.addColorStop(1, rgba(palette.accent, 0.05));
      }
      ctx.beginPath();
      ctx.arc(cx, sunY, baseRadius, 0, Math.PI * 2);
      ctx.fillStyle = sunGrad;
      ctx.fill();

      // Crisp inner rim on the rising semicircle
      ctx.beginPath();
      ctx.arc(cx, sunY, baseRadius, Math.PI, 0, false);
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(
        palette.isDark ? palette.milestone : palette.accent,
        palette.isDark ? 0.38 : 0.24,
      );
      ctx.stroke();

      ctx.restore(); // end above-horizon clip

      // 3. Soft reflection glow below the horizon line
      const reflectHeight = Math.max(80, baseRadius * 0.92);
      const reflectGrad = ctx.createLinearGradient(0, horizonY, 0, horizonY + reflectHeight);
      reflectGrad.addColorStop(
        0,
        rgba(
          palette.isDark ? palette.milestone : palette.accent,
          (palette.isDark ? 0.14 : 0.075) * (0.35 + 0.65 * current.sunRise),
        ),
      );
      reflectGrad.addColorStop(
        0.35,
        rgba(palette.accent, (palette.isDark ? 0.07 : 0.03) * current.sunRise),
      );
      reflectGrad.addColorStop(1, rgba(palette.bg, 0));
      ctx.fillStyle = reflectGrad;
      ctx.fillRect(0, horizonY, width, reflectHeight);

      // 4. Full-width hairline horizon line fading at edges
      const lineGrad = ctx.createLinearGradient(0, horizonY, width, horizonY);
      const lineAlpha = palette.isDark ? 0.34 : 0.24;
      lineGrad.addColorStop(0, rgba(palette.line, 0));
      lineGrad.addColorStop(0.18, rgba(palette.line, lineAlpha * 0.65));
      lineGrad.addColorStop(0.5, rgba(palette.milestone, palette.isDark ? 0.55 : 0.38));
      lineGrad.addColorStop(0.82, rgba(palette.line, lineAlpha * 0.65));
      lineGrad.addColorStop(1, rgba(palette.line, 0));
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 0.5);
      ctx.lineTo(width, horizonY + 0.5);
      ctx.lineWidth = 1;
      ctx.strokeStyle = lineGrad;
      ctx.stroke();

      // 5. Subtle solid baseline bar beneath the sun (echoing BrandMark <rect>)
      const barWidth = baseRadius * 2.92;
      const barHeight = width < 640 ? 2 : 2.5;
      const barGap = Math.max(8, baseRadius * 0.09);
      const barGrad = ctx.createLinearGradient(cx - barWidth * 0.5, 0, cx + barWidth * 0.5, 0);
      const barAlpha = (palette.isDark ? 0.5 : 0.32) * (0.55 + 0.45 * current.sunRise);
      barGrad.addColorStop(0, rgba(palette.accent, 0));
      barGrad.addColorStop(0.22, rgba(palette.accent, barAlpha));
      barGrad.addColorStop(0.5, rgba(palette.milestone, barAlpha * 1.1));
      barGrad.addColorStop(0.78, rgba(palette.accent, barAlpha));
      barGrad.addColorStop(1, rgba(palette.accent, 0));
      ctx.fillStyle = barGrad;
      ctx.fillRect(cx - barWidth * 0.5, horizonY + barGap, barWidth, barHeight);

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      const target = MODE_TARGETS[modeRef.current];
      const current = stateRef.current;
      // Smooth continuous transitions: slightly brisker entering sunrise, serene settling into app
      const speed = modeRef.current === 'sunrise' ? 3.2 : 2.4;
      const factor = 1 - Math.exp(-speed * dt);

      current.horizonRatio = lerp(current.horizonRatio, target.horizonRatio, factor);
      current.sunRise = lerp(current.sunRise, target.sunRise, factor);
      current.ambientOpacity = lerp(current.ambientOpacity, target.ambientOpacity, factor);
      current.arcSpread = lerp(current.arcSpread, target.arcSpread, factor);
      current.glowScale = lerp(current.glowScale, target.glowScale, factor);

      const pFactor = 1 - Math.exp(-4.5 * dt);
      pointerRef.current.x = lerp(pointerRef.current.x, pointerRef.current.targetX, pFactor);
      pointerRef.current.y = lerp(pointerRef.current.y, pointerRef.current.targetY, pFactor);

      draw(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const syncStatic = () => {
      stateRef.current = { ...MODE_TARGETS[modeRef.current] };
      draw(performance.now());
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion || width === 0 || height === 0) return;
      pointerRef.current.targetX = (event.clientX / width - 0.5) * 2;
      pointerRef.current.targetY = (event.clientY / height - 0.5) * 2;
    };

    const handlePointerLeave = () => {
      pointerRef.current.targetX = 0;
      pointerRef.current.targetY = 0;
    };

    const handleResize = () => {
      resize();
      if (reducedMotion) {
        draw(performance.now());
      }
    };

    const handleOrientationChange = () => {
      if (orientationTimer !== null) window.clearTimeout(orientationTimer);
      orientationTimer = window.setTimeout(() => {
        orientationTimer = null;
        handleResize();
      }, 120);
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        syncStatic();
      } else if (rafId === null) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    redrawRef.current = () => {
      if (reducedMotion) {
        syncStatic();
      }
    };

    resize();
    if (reducedMotion) {
      syncStatic();
    } else {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleOrientationChange);
    window.visualViewport?.addEventListener('resize', handleResize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', handlePointerLeave);
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      redrawRef.current = null;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (orientationTimer !== null) window.clearTimeout(orientationTimer);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleOrientationChange);
      window.visualViewport?.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handlePointerLeave);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  // Immediately repaint when mode or theme changes under reduced motion
  useEffect(() => {
    redrawRef.current?.();
  }, [mode, theme]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Subtle 72x72 architectural grid faded by radial mask */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
          backgroundSize: '72px 72px',
          opacity: theme === 'dark' ? (mode === 'app' ? 0.14 : 0.24) : mode === 'app' ? 0.24 : 0.38,
          maskImage:
            'radial-gradient(ellipse 82% 72% at 50% 48%, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.22) 62%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 82% 72% at 50% 48%, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.22) 62%, transparent 100%)',
          transition: 'opacity 480ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Four discrete architectural registration marks on entry/sunrise views (hidden in app mode to avoid iPad bezel & header overlap) */}
      {mode !== 'app' && (
        <>
          <span
            className="hidden font-mono text-xs text-text-muted/45 min-[860px]:block"
            style={{
              position: 'absolute',
              top: 'max(20px, calc(env(safe-area-inset-top) + 14px))',
              left: 'max(24px, calc(env(safe-area-inset-left) + 18px))',
            }}
          >
            +
          </span>
          <span
            className="hidden font-mono text-xs text-text-muted/45 min-[860px]:block"
            style={{
              position: 'absolute',
              top: 'max(20px, calc(env(safe-area-inset-top) + 14px))',
              right: 'max(24px, calc(env(safe-area-inset-right) + 18px))',
            }}
          >
            +
          </span>
          <span
            className="hidden font-mono text-xs text-text-muted/45 min-[860px]:block"
            style={{
              position: 'absolute',
              bottom: 'max(20px, calc(env(safe-area-inset-bottom) + 14px))',
              left: 'max(24px, calc(env(safe-area-inset-left) + 18px))',
            }}
          >
            +
          </span>
          <span
            className="hidden font-mono text-xs text-text-muted/45 min-[860px]:block"
            style={{
              position: 'absolute',
              bottom: 'max(20px, calc(env(safe-area-inset-bottom) + 14px))',
              right: 'max(24px, calc(env(safe-area-inset-right) + 18px))',
            }}
          >
            +
          </span>
        </>
      )}
    </div>
  );
}

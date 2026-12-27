/**
 * Vision — Accessible dialog behavior
 * Author: saulgabriel
 *
 * - Esc closes only the top-most dialog (stack aware)
 * - Focus moves into the dialog and is trapped while open
 * - Focus returns to the previously focused element on close
 * - Body scroll is locked while any dialog is open
 */

import { useEffect, useRef, type RefObject } from 'react';

const dialogStack: symbol[] = [];
let scrollLockCount = 0;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.getClientRects().length > 0,
  );
}

export function useDialogBehavior(
  containerRef: RefObject<HTMLElement | null>,
  onRequestClose: () => void,
): void {
  const closeRef = useRef(onRequestClose);

  useEffect(() => {
    closeRef.current = onRequestClose;
  }, [onRequestClose]);

  useEffect(() => {
    const id = Symbol('dialog');
    dialogStack.push(id);

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    scrollLockCount += 1;
    if (scrollLockCount === 1) {
      document.body.style.overflow = 'hidden';
    }

    const frame = requestAnimationFrame(() => {
      const root = containerRef.current;
      if (!root || root.contains(document.activeElement)) return;
      const preferred = root.querySelector<HTMLElement>('[data-autofocus]');
      (preferred ?? getFocusable(root)[0] ?? root).focus({ preventScroll: true });
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== id) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }

      if (event.key !== 'Tab') return;
      const root = containerRef.current;
      if (!root) return;

      const items = getFocusable(root);
      if (items.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }

      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !root.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !root.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKeyDown);

      const index = dialogStack.lastIndexOf(id);
      if (index >= 0) dialogStack.splice(index, 1);

      scrollLockCount = Math.max(0, scrollLockCount - 1);
      if (scrollLockCount === 0) {
        document.body.style.overflow = '';
      }

      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [containerRef]);
}

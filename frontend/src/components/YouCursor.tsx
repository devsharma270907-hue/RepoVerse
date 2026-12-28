import { useEffect, useRef, useState } from 'react';

/**
 * Playful desktop-only custom cursor inspired by collaborative creative canvases:
 * black pointer with crisp white outline and a rounded "You" label badge.
 *
 * - Direct `translate3d()` DOM updates for zero tracking latency (no spring lag).
 * - Automatically hides the native cursor via `pl2-page--custom-cursor` while active,
 *   restoring it on unmount, touch devices, and prefers-reduced-motion.
 */
export function YouCursor({ active }: { active: boolean }) {
  const [enabled, setEnabled] = useState(false);
  const [hovering, setHovering] = useState(false);
  const cursorRef = useRef<HTMLDivElement>(null);
  const visibleRef = useRef(false);

  useEffect(() => {
    const fine = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    setEnabled(fine && !reduced);
  }, []);

  useEffect(() => {
    const pageEl = document.querySelector('.pl2-page');
    if (!enabled || !active) {
      pageEl?.classList.remove('pl2-page--custom-cursor');
      if (cursorRef.current) cursorRef.current.style.opacity = '0';
      visibleRef.current = false;
      return;
    }

    pageEl?.classList.add('pl2-page--custom-cursor');

    const handleMove = (e: PointerEvent) => {
      const el = cursorRef.current;
      if (!el) return;

      // Instant 1:1 hardware-accelerated tracking (zero spring/damping delay).
      el.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      if (!visibleRef.current) {
        el.style.opacity = '1';
        visibleRef.current = true;
      }

      const target = e.target as HTMLElement | null;
      const isInteractive = Boolean(target?.closest('a, button, [data-cursor="pop"]'));
      setHovering((prev) => (prev === isInteractive ? prev : isInteractive));
    };

    const handleLeave = () => {
      if (cursorRef.current) cursorRef.current.style.opacity = '0';
      visibleRef.current = false;
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('pointerleave', handleLeave);

    return () => {
      pageEl?.classList.remove('pl2-page--custom-cursor');
      window.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerleave', handleLeave);
    };
  }, [enabled, active]);

  if (!enabled) return null;

  return (
    <div
      ref={cursorRef}
      aria-hidden="true"
      className="pl2-you-cursor"
      style={{ opacity: 0, transform: 'translate3d(-120px, -120px, 0)' }}
    >
      <div className={`pl2-you-cursor__visual ${hovering ? 'pl2-you-cursor__visual--hover' : ''}`}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path
            d="M5.5 3.2L19 11.2L12.6 12.9L9.8 19.2L5.5 3.2Z"
            fill="#171717"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
        <span className="pl2-you-cursor__tag">You</span>
      </div>
    </div>
  );
}

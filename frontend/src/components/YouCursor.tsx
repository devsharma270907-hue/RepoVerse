import { useEffect, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';

/**
 * Playful desktop-only custom cursor inspired by collaborative creative canvases:
 * black hand pointer with crisp white outline and a rounded "You" label badge.
 * Never blocks clicks/hovers (`pointer-events: none`) and disables on touch/reduced-motion.
 */
export function YouCursor({ active }: { active: boolean }) {
  const [enabled, setEnabled] = useState(false);
  const [hovering, setHovering] = useState(false);

  const rawX = useMotionValue(-120);
  const rawY = useMotionValue(-120);
  const x = useSpring(rawX, { stiffness: 360, damping: 32, mass: 0.5 });
  const y = useSpring(rawY, { stiffness: 360, damping: 32, mass: 0.5 });

  useEffect(() => {
    const fine = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    setEnabled(fine && !reduced);
  }, []);

  useEffect(() => {
    if (!enabled || !active) return;

    const handleMove = (e: PointerEvent) => {
      rawX.set(e.clientX);
      rawY.set(e.clientY);
      const target = e.target as HTMLElement | null;
      setHovering(Boolean(target?.closest('a, button, [data-cursor="pop"]')));
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMove);
  }, [enabled, active, rawX, rawY]);

  if (!enabled || !active) return null;

  return (
    <motion.div
      aria-hidden="true"
      className="pl2-you-cursor"
      style={{ x, y }}
      animate={{ scale: hovering ? 1.12 : 1 }}
      transition={{ duration: 0.14 }}
    >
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
    </motion.div>
  );
}

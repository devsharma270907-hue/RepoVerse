import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { drawerRightVariants, overlayVariants } from '@/animations/variants';
import { IconButton } from './ui';

export function AnimatedDrawer({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="rv-drawer-backdrop"
          variants={overlayVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onMouseDown={(event) => event.target === event.currentTarget && onClose()}
        >
          <motion.aside
            className="rv-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            variants={drawerRightVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <header className="modal__header">
              <h2>{title}</h2>
              <IconButton icon="close" label="Close" onClick={onClose} />
            </header>
            <div className="modal__body" style={{ flex: 1, overflowY: 'auto' }}>
              {children}
            </div>
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}

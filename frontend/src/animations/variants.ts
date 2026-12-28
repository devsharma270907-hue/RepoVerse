import type { Variants } from 'framer-motion';
import { MOTION_DURATION, MOTION_EASE } from './motionTokens';

export const pageVariants: Variants = {
  initial: { opacity: 0, y: 12, scale: 0.99 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.28, ease: MOTION_EASE.out },
  },
  exit: {
    opacity: 0,
    y: -6,
    scale: 0.995,
    transition: { duration: 0.15, ease: MOTION_EASE.in },
  },
};

export const overlayVariants: Variants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { duration: MOTION_DURATION.fast, ease: MOTION_EASE.out },
  },
  exit: {
    opacity: 0,
    transition: { duration: MOTION_DURATION.fast, ease: MOTION_EASE.in },
  },
};

export const modalVariants: Variants = {
  initial: { opacity: 0, scale: 0.96, y: 8 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.24, ease: MOTION_EASE.out },
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    y: 6,
    transition: { duration: 0.15, ease: MOTION_EASE.in },
  },
};

export const drawerRightVariants: Variants = {
  initial: { x: '100%', opacity: 0.85 },
  animate: {
    x: 0,
    opacity: 1,
    transition: { duration: MOTION_DURATION.smooth, ease: MOTION_EASE.out },
  },
  exit: {
    x: '100%',
    opacity: 0.85,
    transition: { duration: MOTION_DURATION.standard, ease: MOTION_EASE.in },
  },
};

export const popoverVariants: Variants = {
  initial: { opacity: 0, y: -4, scale: 0.96 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.18, ease: MOTION_EASE.out },
  },
  exit: {
    opacity: 0,
    y: -3,
    scale: 0.97,
    transition: { duration: 0.12, ease: MOTION_EASE.in },
  },
};

export const listContainerVariants: Variants = {
  initial: {},
  animate: {
    transition: { staggerChildren: 0.035, delayChildren: 0.02 },
  },
};

export const listItemVariants: Variants = {
  initial: { opacity: 0, y: 6 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: MOTION_DURATION.standard, ease: MOTION_EASE.out },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: { duration: MOTION_DURATION.fast, ease: MOTION_EASE.in },
  },
};

export const chatMessageVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: MOTION_DURATION.standard, ease: MOTION_EASE.out },
  },
};

export const collapseVariants: Variants = {
  initial: { opacity: 0, height: 0 },
  animate: {
    opacity: 1,
    height: 'auto',
    transition: { duration: MOTION_DURATION.standard, ease: MOTION_EASE.inOut },
  },
  exit: {
    opacity: 0,
    height: 0,
    transition: { duration: MOTION_DURATION.fast, ease: MOTION_EASE.inOut },
  },
};

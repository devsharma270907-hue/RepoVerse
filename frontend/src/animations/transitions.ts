import type { Transition } from 'framer-motion';
import { MOTION_DURATION, MOTION_EASE, MOTION_SPRING } from './motionTokens';

export const fastTransition: Transition = {
  duration: MOTION_DURATION.fast,
  ease: MOTION_EASE.out,
};

export const standardTransition: Transition = {
  duration: MOTION_DURATION.standard,
  ease: MOTION_EASE.out,
};

export const exitTransition: Transition = {
  duration: MOTION_DURATION.fast,
  ease: MOTION_EASE.in,
};

export const smoothTransition: Transition = {
  duration: MOTION_DURATION.smooth,
  ease: MOTION_EASE.inOut,
};

export const slowTransition: Transition = {
  duration: MOTION_DURATION.slow,
  ease: MOTION_EASE.out,
};

export const indicatorTransition: Transition = MOTION_SPRING.snappy;
export const layoutTransition: Transition = MOTION_SPRING.gentle;

/**
 * Centralized motion tokens for RepoVerse.
 * Keep motion fluid, precise, and restrained — calm when idle, responsive on input.
 */

export const MOTION_DURATION = {
  fast: 0.14,
  pill: 0.18,
  standard: 0.22,
  smooth: 0.3,
  slow: 0.42,
} as const;

export const MOTION_EASE = {
  /** Smooth deceleration for entrances */
  out: [0.16, 1, 0.3, 1] as const,
  /** Clean acceleration for exits */
  in: [0.4, 0, 1, 1] as const,
  /** Balanced curve for layout and state changes */
  inOut: [0.4, 0, 0.2, 1] as const,
} as const;

export const MOTION_SPRING = {
  /** Restrained spring for active indicators & tactile selection */
  snappy: { type: 'spring' as const, stiffness: 460, damping: 38, mass: 0.8 },
  /** Gentle spring for drawer & sidebar layout transitions */
  gentle: { type: 'spring' as const, stiffness: 320, damping: 34, mass: 0.9 },
} as const;

// Shared motion timings and easing curves for T-Nebula observatory UI

export const EASE_OBSERVATORY = [0.22, 1, 0.36, 1] as const
export const EASE_EXIT = [0.4, 0, 1, 1] as const

export const MOTION_DURATION = {
  fast: 0.18,
  standard: 0.3,
  cinematic: 0.65,
} as const

// Shared zero-re-render pointer tracker for Canvas2D, Three.js, and parallax layers

export interface CosmicPointerState {
  /** Normalized cursor X in [-1, 1], 0 when outside window or coarse pointer */
  normX: number
  /** Normalized cursor Y in [-1, 1], 0 when outside window or coarse pointer */
  normY: number
  /** Viewport pixel X */
  clientX: number
  /** Viewport pixel Y */
  clientY: number
  /** Approximate smoothed pointer speed in px/event */
  speed: number
  /** True when a fine pointer is actively within the viewport */
  inside: boolean
  /** True when primary input is coarse (touch) */
  isCoarse: boolean
}

export const cosmicPointer: CosmicPointerState = {
  normX: 0,
  normY: 0,
  clientX: 0,
  clientY: 0,
  speed: 0,
  inside: false,
  isCoarse: false,
}

let subscribers = 0
let coarseQuery: MediaQueryList | null = null

function updateCoarseFlag() {
  if (typeof window === "undefined" || !window.matchMedia) return
  cosmicPointer.isCoarse = window.matchMedia("(pointer: coarse)").matches
  if (cosmicPointer.isCoarse) {
    cosmicPointer.normX = 0
    cosmicPointer.normY = 0
    cosmicPointer.inside = false
    cosmicPointer.speed = 0
  }
}

function onPointerMove(e: PointerEvent) {
  if (e.pointerType === "touch" || cosmicPointer.isCoarse) return
  const w = window.innerWidth
  const h = window.innerHeight
  if (w <= 0 || h <= 0) return

  const dx = cosmicPointer.inside ? e.clientX - cosmicPointer.clientX : 0
  const dy = cosmicPointer.inside ? e.clientY - cosmicPointer.clientY : 0
  const dist = Math.hypot(dx, dy)

  cosmicPointer.clientX = e.clientX
  cosmicPointer.clientY = e.clientY
  cosmicPointer.normX = (e.clientX / w - 0.5) * 2
  cosmicPointer.normY = (e.clientY / h - 0.5) * 2
  cosmicPointer.speed = cosmicPointer.speed * 0.65 + Math.min(60, dist) * 0.35
  cosmicPointer.inside = true
}

function onPointerLeave() {
  cosmicPointer.inside = false
  cosmicPointer.normX = 0
  cosmicPointer.normY = 0
  cosmicPointer.speed = 0
}

function onCoarseChange() {
  updateCoarseFlag()
}

export function subscribeCosmicPointer(): () => void {
  if (typeof window === "undefined") return () => {}

  subscribers += 1
  if (subscribers === 1) {
    updateCoarseFlag()
    window.addEventListener("pointermove", onPointerMove, { passive: true })
    document.documentElement.addEventListener("mouseleave", onPointerLeave)
    window.addEventListener("blur", onPointerLeave)
    if (window.matchMedia) {
      coarseQuery = window.matchMedia("(pointer: coarse)")
      coarseQuery.addEventListener("change", onCoarseChange)
    }
  }

  return () => {
    subscribers = Math.max(0, subscribers - 1)
    if (subscribers === 0) {
      window.removeEventListener("pointermove", onPointerMove)
      document.documentElement.removeEventListener("mouseleave", onPointerLeave)
      window.removeEventListener("blur", onPointerLeave)
      coarseQuery?.removeEventListener("change", onCoarseChange)
      coarseQuery = null
    }
  }
}

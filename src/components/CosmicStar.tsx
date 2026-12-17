import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { CELESTIAL_MAP, type CosmicState, type PlanetType } from "../data/planets"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"
import { EASE_OBSERVATORY } from "../lib/motion"
import { cn } from "../lib/utils"
import { GravityField } from "./GravityField"
import { PlanetRenderer, type StageProjectionMetrics } from "./PlanetRenderer"

export type { CosmicState }

interface CosmicStarProps {
  state: CosmicState
  starType?: PlanetType
  progressPercent?: number
  launchPulseKey?: number
  className?: string
}

export function CosmicStar({
  state,
  starType = "earth",
  progressPercent = 0,
  launchPulseKey = 0,
  className,
}: CosmicStarProps) {
  const reducedMotion = usePrefersReducedMotion()
  const [isDesktopStage, setIsDesktopStage] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return true
    return window.matchMedia("(min-width: 1024px)").matches
  })
  const [projection, setProjection] = useState<StageProjectionMetrics | null>(null)

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const query = window.matchMedia("(min-width: 1024px)")
    const onChange = (e: MediaQueryListEvent) => setIsDesktopStage(e.matches)
    setIsDesktopStage(query.matches)
    query.addEventListener("change", onChange)
    return () => query.removeEventListener("change", onChange)
  }, [])

  const body = CELESTIAL_MAP[starType]
  const bloomSize = projection ? projection.sphereRadiusPx * 2.95 : 440
  const pulseSize = projection ? projection.sphereRadiusPx * 2.25 : 340

  return (
    <div
      className={cn(
        "relative z-[2] -mx-4 w-[calc(100%+2rem)] sm:-mx-6 sm:w-[calc(100%+3rem)] h-[clamp(235px,33dvh,285px)] sm:h-[clamp(310px,37dvh,380px)] lg:mx-0 lg:fixed lg:inset-0 lg:w-auto lg:h-auto overflow-hidden pointer-events-auto",
        className,
      )}
    >
      {/* Subtle environmental atmospheric glow aligned with the celestial horizon */}
      <div
        aria-hidden="true"
        className="absolute rounded-full pointer-events-none transition-[opacity,background] duration-700"
        style={{
          width: `${bloomSize}px`,
          height: `${bloomSize}px`,
          left: projection ? `${projection.centerX}px` : "70%",
          top: projection ? `${projection.centerY}px` : "58%",
          transform: "translate(-50%, -50%)",
          background: `radial-gradient(circle, ${body.accent}18 0%, ${body.accent}07 42%, transparent 72%)`,
          opacity: state === "running" ? 0.92 : state === "success" ? 0.92 : 0.62,
        }}
      />

      {/* Transient orbital horizon pulse triggered when launching a focus session */}
      <AnimatePresence>
        {launchPulseKey > 0 && !reducedMotion && projection && (
          <motion.div
            key={launchPulseKey}
            aria-hidden="true"
            className="absolute rounded-full pointer-events-none border"
            style={{
              width: `${pulseSize}px`,
              height: `${pulseSize}px`,
              left: `${projection.centerX}px`,
              top: `${projection.centerY}px`,
              x: "-50%",
              y: "-50%",
              borderColor: body.accent,
            }}
            initial={{ scale: 0.94, opacity: 0.44 }}
            animate={{ scale: 1.18, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.85, ease: EASE_OBSERVATORY }}
          />
        )}
      </AnimatePresence>

      {/* Subtle orbiting micro-particles during active Deep Orbit */}
      <GravityField
        active={state === "running"}
        planetType={starType}
        projection={projection}
      />

      {/* Expansive Three.js Planetary Stage */}
      <div className="relative z-10 w-full h-full">
        <PlanetRenderer
          planetType={starType}
          state={state}
          progressPercent={progressPercent}
          isDesktopStage={isDesktopStage}
          onProjectionChange={setProjection}
        />
      </div>

      {/* Smooth mobile/tablet horizon blend into cockpit */}
      <div
        aria-hidden="true"
        className="lg:hidden absolute inset-x-0 bottom-0 h-16 z-20 pointer-events-none"
        style={{
          background: "linear-gradient(0deg, #060913 10%, rgba(6, 9, 19, 0.72) 55%, transparent 100%)",
        }}
      />
    </div>
  )
}

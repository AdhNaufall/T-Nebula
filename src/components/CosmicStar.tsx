import { useEffect, useRef } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { CELESTIAL_MAP, type CosmicState, type PlanetType } from "../data/planets"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"
import { cosmicPointer, subscribeCosmicPointer } from "../lib/cosmicPointer"
import { EASE_OBSERVATORY } from "../lib/motion"
import { cn } from "../lib/utils"
import { GravityField } from "./GravityField"
import { PlanetRenderer } from "./PlanetRenderer"

export type { CosmicState }

interface CosmicStarProps {
  state: CosmicState
  starType?: PlanetType
  progressPercent: number
  launchPulseKey?: number
  className?: string
}

const ORBIT_RADIUS = 178
const ORBIT_CIRCUMFERENCE = 2 * Math.PI * ORBIT_RADIUS
const DEGREE_TICKS = Array.from({ length: 24 }, (_, i) => i * 15)

export function CosmicStar({
  state,
  starType = "earth",
  progressPercent,
  launchPulseKey = 0,
  className,
}: CosmicStarProps) {
  const ringRef = useRef<SVGSVGElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  const body = CELESTIAL_MAP[starType]
  const clampedProgress = Math.max(0, Math.min(100, progressPercent))
  const dashOffset = ORBIT_CIRCUMFERENCE * (1 - clampedProgress / 100)
  const headAngleRad = (clampedProgress / 100) * Math.PI * 2
  const headX = 190 + ORBIT_RADIUS * Math.cos(headAngleRad)
  const headY = 190 + ORBIT_RADIUS * Math.sin(headAngleRad)

  // Minimal damped parallax on orbital ring to create floating instrumentation depth
  useEffect(() => {
    const svg = ringRef.current
    if (!svg || reducedMotion) return

    const unsubscribePointer = subscribeCosmicPointer()
    let animId = 0
    let lastTime = performance.now()
    let ox = 0
    let oy = 0

    const tick = (now: number) => {
      if (document.hidden) {
        animId = 0
        return
      }
      animId = requestAnimationFrame(tick)
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      const targetX = cosmicPointer.isCoarse || !cosmicPointer.inside ? 0 : cosmicPointer.normX * 4.5
      const targetY = cosmicPointer.isCoarse || !cosmicPointer.inside ? 0 : cosmicPointer.normY * 3.5
      ox += (targetX - ox) * Math.min(1, dt * 3.0)
      oy += (targetY - oy) * Math.min(1, dt * 3.0)

      svg.style.transform = `translate3d(${ox.toFixed(2)}px, ${oy.toFixed(2)}px, 0) rotate(-90deg)`
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (animId !== 0) {
          cancelAnimationFrame(animId)
          animId = 0
        }
      } else if (animId === 0) {
        lastTime = performance.now()
        animId = requestAnimationFrame(tick)
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange)
    animId = requestAnimationFrame(tick)

    return () => {
      if (animId !== 0) cancelAnimationFrame(animId)
      unsubscribePointer()
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [reducedMotion])

  return (
    <div
      className={cn(
        "relative flex items-center justify-center aspect-square w-[min(68vw,250px)] sm:w-[min(52vw,370px)] lg:w-[min(48vmin,480px)]",
        className,
      )}
    >
      {/* Restrained orbital bloom behind sphere */}
      <div
        aria-hidden="true"
        className="absolute inset-[15%] rounded-full pointer-events-none transition-all duration-700"
        style={{
          background: `radial-gradient(circle, ${body.accent}24 0%, ${body.accent}09 46%, transparent 72%)`,
          opacity: state === "running" ? 0.95 : state === "success" ? 1 : 0.62,
        }}
      />

      {/* Single refined orbital horizon ring expanding smoothly when launching a session */}
      <AnimatePresence>
        {launchPulseKey > 0 && !reducedMotion && (
          <motion.div
            key={launchPulseKey}
            aria-hidden="true"
            className="absolute inset-[3%] rounded-full pointer-events-none border"
            style={{ borderColor: body.accent }}
            initial={{ scale: 0.96, opacity: 0.52 }}
            animate={{ scale: 1.18, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.85, ease: EASE_OBSERVATORY }}
          />
        )}
      </AnimatePresence>

      {/* Precision Orbital Progress Arc */}
      <svg
        ref={ringRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none z-10 will-change-transform"
        viewBox="0 0 380 380"
        style={{ transform: "rotate(-90deg)" }}
      >
        {DEGREE_TICKS.map((deg) => {
          const rad = (deg * Math.PI) / 180
          const isMajor = deg % 90 === 0
          const inner = isMajor ? ORBIT_RADIUS - 6 : ORBIT_RADIUS - 3
          const outer = ORBIT_RADIUS
          return (
            <line
              key={deg}
              x1={190 + inner * Math.cos(rad)}
              y1={190 + inner * Math.sin(rad)}
              x2={190 + outer * Math.cos(rad)}
              y2={190 + outer * Math.sin(rad)}
              stroke="rgba(148, 163, 184, 0.24)"
              strokeWidth={isMajor ? "1.2" : "0.75"}
            />
          )
        })}

        <circle
          cx="190"
          cy="190"
          r={ORBIT_RADIUS}
          fill="none"
          stroke="rgba(148, 163, 184, 0.15)"
          strokeWidth="1.25"
        />

        <circle
          cx="190"
          cy="190"
          r={ORBIT_RADIUS}
          fill="none"
          stroke={body.accent}
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={ORBIT_CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
          style={{
            transition: "stroke-dashoffset 0.35s ease-out, stroke 0.45s ease",
            filter: state === "running" ? `drop-shadow(0 0 6px ${body.accent}88)` : "none",
          }}
        />

        {clampedProgress > 0 && (
          <circle
            cx={headX}
            cy={headY}
            r="3.8"
            fill="#F1F5F9"
            stroke={body.accent}
            strokeWidth="1.8"
          />
        )}
      </svg>

      {/* Smoothly fading orbital micro-particles during active Deep Orbit */}
      <GravityField active={state === "running"} planetType={starType} />

      {/* Three.js Celestial Stage */}
      <div className="relative z-10 w-[96%] h-[96%]">
        <PlanetRenderer planetType={starType} state={state} />
      </div>
    </div>
  )
}

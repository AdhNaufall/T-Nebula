import { useEffect, useRef } from "react"
import { CELESTIAL_MAP, type PlanetType } from "../data/planets"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"
import { cosmicPointer, subscribeCosmicPointer } from "../lib/cosmicPointer"
import type { StageProjectionMetrics } from "./PlanetRenderer"

interface OrbitalParticle {
  angle: number
  radiusMult: number
  angularSpeed: number
  size: number
  alpha: number
  pullFactor: number
}

interface GravityFieldProps {
  active: boolean
  planetType: PlanetType
  projection: StageProjectionMetrics | null
}

const PARTICLES: OrbitalParticle[] = Array.from({ length: 26 }, (_, i) => ({
  angle: (i / 26) * Math.PI * 2,
  radiusMult: 1.03 + (i % 5) * 0.038,
  angularSpeed: 0.12 + (i % 4) * 0.04,
  size: 1.05 + (i % 3) * 0.5,
  alpha: 0.22 + (i % 4) * 0.12,
  pullFactor: 4.5 + (i % 5) * 2.2,
}))

export function GravityField({ active, planetType, projection }: GravityFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reducedMotion = usePrefersReducedMotion()
  const activeRef = useRef(active)
  const accentRef = useRef(CELESTIAL_MAP[planetType].accent)
  const projectionRef = useRef(projection)

  useEffect(() => {
    activeRef.current = active
  }, [active])

  useEffect(() => {
    accentRef.current = CELESTIAL_MAP[planetType].accent
  }, [planetType])

  useEffect(() => {
    projectionRef.current = projection
  }, [projection])

  useEffect(() => {
    if (reducedMotion) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const unsubscribePointer = subscribeCosmicPointer()

    let width = canvas.clientWidth || window.innerWidth
    let height = canvas.clientHeight || window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)

    const syncSize = () => {
      width = canvas.clientWidth || window.innerWidth
      height = canvas.clientHeight || window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    syncSize()

    const observer = new ResizeObserver(syncSize)
    observer.observe(canvas)

    let fieldOpacity = activeRef.current ? 1 : 0
    let pullX = 0
    let pullY = 0
    let animId = 0
    let lastTime = performance.now()
    let elapsed = 0

    const tick = (now: number) => {
      if (document.hidden) {
        animId = 0
        return
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      const targetOpacity = activeRef.current ? 1 : 0
      fieldOpacity += (targetOpacity - fieldOpacity) * Math.min(1, dt * 3.8)

      if (fieldOpacity < 0.005 && !activeRef.current) {
        ctx.clearRect(0, 0, width, height)
        animId = 0
        return
      }

      elapsed += dt
      const targetPullX = cosmicPointer.isCoarse || !cosmicPointer.inside ? 0 : cosmicPointer.normX
      const targetPullY = cosmicPointer.isCoarse || !cosmicPointer.inside ? 0 : cosmicPointer.normY
      pullX += (targetPullX - pullX) * Math.min(1, dt * 3.2)
      pullY += (targetPullY - pullY) * Math.min(1, dt * 3.2)

      ctx.clearRect(0, 0, width, height)
      const proj = projectionRef.current
      const cx = proj ? proj.centerX : width * 0.5
      const cy = proj ? proj.centerY : height * 0.5
      const baseR = proj ? proj.sphereRadiusPx : Math.min(width, height) * 0.34

      for (let i = 0; i < PARTICLES.length; i++) {
        const p = PARTICLES[i]
        const theta = p.angle + elapsed * p.angularSpeed
        const r = baseR * p.radiusMult * (0.95 + 0.05 * fieldOpacity)
        const x = cx + Math.cos(theta) * r + pullX * p.pullFactor
        const y = cy + Math.sin(theta) * r + pullY * p.pullFactor

        ctx.globalAlpha =
          p.alpha * fieldOpacity * (0.76 + 0.24 * Math.sin(elapsed * 1.3 + i))
        ctx.fillStyle = i % 3 === 0 ? "#F1F5F9" : accentRef.current
        ctx.beginPath()
        ctx.arc(x, y, p.size, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1

      animId = requestAnimationFrame(tick)
    }

    const start = () => {
      if (animId !== 0 || document.hidden) return
      lastTime = performance.now()
      animId = requestAnimationFrame(tick)
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (animId !== 0) {
          cancelAnimationFrame(animId)
          animId = 0
        }
      } else if (activeRef.current || fieldOpacity > 0.01) {
        start()
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange)
    if (activeRef.current || fieldOpacity > 0.01) {
      start()
    }

    return () => {
      if (animId !== 0) cancelAnimationFrame(animId)
      unsubscribePointer()
      observer.disconnect()
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [active, reducedMotion])

  if (reducedMotion) return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none block"
    />
  )
}

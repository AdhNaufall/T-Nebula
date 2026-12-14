import { useEffect, useRef } from "react"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"
import { cosmicPointer, subscribeCosmicPointer } from "../lib/cosmicPointer"

interface Meteor {
  x: number
  y: number
  vx: number
  vy: number
  length: number
  width: number
  peakAlpha: number
  life: number
  maxLife: number
  tint: string
}

interface ShootingStarsProps {
  color?: string
}

export function ShootingStars({ color = "#5CE1E6" }: ShootingStarsProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const colorRef = useRef(color)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    colorRef.current = color
  }, [color])

  useEffect(() => {
    if (reducedMotion) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const unsubscribePointer = subscribeCosmicPointer()

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener("resize", resize)

    const meteors: Meteor[] = []

    const spawnMeteor = () => {
      // Choose among three distinct astronomical entry trajectories
      const roll = Math.random()
      let startX: number
      let startY: number
      let baseAngle: number

      if (roll < 0.5) {
        // Upper-right descending toward lower-left
        startX = width * (0.48 + Math.random() * 0.48)
        startY = height * (0.04 + Math.random() * 0.34)
        baseAngle = Math.PI * (0.68 + Math.random() * 0.16)
      } else if (roll < 0.82) {
        // Upper-left grazing toward lower-right
        startX = width * (0.04 + Math.random() * 0.42)
        startY = height * (0.05 + Math.random() * 0.3)
        baseAngle = Math.PI * (0.14 + Math.random() * 0.15)
      } else {
        // High-altitude shallow grazing streak across upper vault
        const leftToRight = Math.random() > 0.5
        startX = width * (leftToRight ? 0.08 + Math.random() * 0.25 : 0.65 + Math.random() * 0.28)
        startY = height * (0.06 + Math.random() * 0.22)
        baseAngle = leftToRight ? 0.12 + Math.random() * 0.1 : Math.PI - (0.12 + Math.random() * 0.1)
      }

      // Subtle atmospheric trajectory variance from cursor without ever chasing the cursor
      const cursorNudge = cosmicPointer.isCoarse ? 0 : cosmicPointer.normX * 0.09
      const angle = baseAngle + cursorNudge

      const isLongBolide = Math.random() < 0.28
      const speed = isLongBolide
        ? 560 + Math.random() * 240
        : 340 + Math.random() * 210
      const length = isLongBolide
        ? 135 + Math.random() * 75
        : 55 + Math.random() * 65

      const tintRoll = Math.random()
      const tint =
        tintRoll < 0.45 ? "#E0F2FE" : tintRoll < 0.8 ? colorRef.current : "#FEF3C7"

      meteors.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        length,
        width: isLongBolide ? 1.55 : 0.95 + Math.random() * 0.45,
        peakAlpha: isLongBolide ? 0.85 : 0.48 + Math.random() * 0.28,
        life: 0,
        maxLife: isLongBolide ? 0.95 + Math.random() * 0.45 : 0.58 + Math.random() * 0.42,
        tint,
      })
    }

    // Schedule first natural meteor shortly after initial reveal
    let spawnTimer = 1.6 + Math.random() * 2.0
    let animId = 0
    let lastTime = performance.now()

    const tick = (now: number) => {
      if (document.hidden) {
        animId = 0
        return
      }
      animId = requestAnimationFrame(tick)
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      spawnTimer -= dt
      if (spawnTimer <= 0) {
        // Rare independent scheduling: 4.8s to 10.8s between events
        spawnTimer = 4.8 + Math.random() * 6.0
        if (meteors.length === 0) {
          spawnMeteor()
        }
      }

      ctx.clearRect(0, 0, width, height)

      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i]
        m.life += dt
        if (m.life >= m.maxLife) {
          meteors.splice(i, 1)
          continue
        }

        // Slight aerodynamic drag during atmospheric burn
        const drag = Math.pow(0.86, dt)
        m.vx *= drag
        m.vy *= drag
        m.x += m.vx * dt
        m.y += m.vy * dt

        const t = m.life / m.maxLife
        const fadeIn = Math.min(1, t / 0.18)
        const fadeOut = Math.pow(Math.max(0, 1 - Math.max(0, (t - 0.35) / 0.65)), 1.6)
        const alpha = m.peakAlpha * fadeIn * fadeOut

        const speedMag = Math.hypot(m.vx, m.vy) || 1
        const dynamicLen = m.length * (0.4 + 0.6 * fadeIn) * (0.55 + 0.45 * fadeOut)
        const tailX = m.x - (m.vx / speedMag) * dynamicLen
        const tailY = m.y - (m.vy / speedMag) * dynamicLen

        const grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY)
        grad.addColorStop(0, "#FFFFFF")
        grad.addColorStop(0.16, m.tint)
        grad.addColorStop(1, "rgba(255, 255, 255, 0)")

        ctx.save()
        ctx.globalAlpha = alpha
        ctx.strokeStyle = grad
        ctx.lineWidth = m.width
        ctx.lineCap = "round"
        ctx.beginPath()
        ctx.moveTo(m.x, m.y)
        ctx.lineTo(tailX, tailY)
        ctx.stroke()

        // Luminous ablating head pinpoint
        ctx.fillStyle = "#FFFFFF"
        ctx.beginPath()
        ctx.arc(m.x, m.y, m.width * 0.72, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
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
      window.removeEventListener("resize", resize)
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [reducedMotion])

  if (reducedMotion) return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 w-full h-full block"
    />
  )
}

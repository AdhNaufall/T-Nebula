import { useEffect, useRef } from "react"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"

interface WarpTransitionProps {
  active: boolean
  color: string
}

interface StarStreak {
  x: number
  y: number
  z: number
  px: number
  py: number
}

export function WarpTransition({ active, color }: WarpTransitionProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    if (!active || reducedMotion) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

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

    const stars: StarStreak[] = Array.from({ length: 95 }, () => {
      const angle = Math.random() * Math.PI * 2
      const distance = 28 + Math.random() * 240
      return {
        x: Math.cos(angle) * distance,
        y: Math.sin(angle) * distance,
        z: 180 + Math.random() * 900,
        px: 0,
        py: 0,
      }
    })

    const startTime = performance.now()
    const totalDuration = 650
    let animId = 0

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / totalDuration)
      // Smooth sine bell envelope so streaks ease in and fade cleanly out
      const envelope = Math.sin(progress * Math.PI)

      ctx.clearRect(0, 0, width, height)
      const cx = width / 2
      const cy = height / 2
      const speed = 28 + 30 * envelope

      for (const s of stars) {
        s.z -= speed
        if (s.z <= 18) {
          s.z = 960
          s.px = 0
          s.py = 0
          continue
        }

        const px = (s.x / s.z) * 900 + cx
        const py = (s.y / s.z) * 900 + cy

        if (s.px !== 0 && s.py !== 0) {
          ctx.strokeStyle = color
          ctx.globalAlpha = Math.min(0.55, (900 / s.z) * 0.16) * envelope
          ctx.lineWidth = Math.min(1.8, (900 / s.z) * 0.55)
          ctx.beginPath()
          ctx.moveTo(s.px, s.py)
          ctx.lineTo(px, py)
          ctx.stroke()
        }

        s.px = px
        s.py = py
      }
      ctx.globalAlpha = 1

      if (progress < 1) {
        animId = requestAnimationFrame(tick)
      } else {
        ctx.clearRect(0, 0, width, height)
      }
    }

    animId = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(animId)
      window.removeEventListener("resize", resize)
    }
  }, [active, color, reducedMotion])

  if (!active || reducedMotion) return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-30 pointer-events-none w-full h-full block"
    />
  )
}

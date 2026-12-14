import { useEffect, useRef } from "react"
import { useCoarsePointer } from "../hooks/useCoarsePointer"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"

interface SparkleTrailProps {
  color: string
}

interface DustParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  alpha: number
  decay: number
  tint: string
}

export function SparkleTrail({ color }: SparkleTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const colorRef = useRef(color)
  const reducedMotion = usePrefersReducedMotion()
  const isCoarse = useCoarsePointer()

  useEffect(() => {
    colorRef.current = color
  }, [color])

  useEffect(() => {
    if (reducedMotion || isCoarse) return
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

    const particles: DustParticle[] = []
    let prevX = -1
    let prevY = -1
    let isPointerDown = false
    let animId = 0

    const spawn = (x: number, y: number, vxBias: number, vyBias: number, count: number) => {
      if (particles.length > 72) return
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2
        const speed = 0.18 + Math.random() * (isPointerDown ? 0.95 : 0.48)
        particles.push({
          x: x + (Math.random() - 0.5) * 4,
          y: y + (Math.random() - 0.5) * 4,
          vx: Math.cos(angle) * speed + vxBias * 0.08,
          vy: Math.sin(angle) * speed + vyBias * 0.08 - 0.08,
          size: 0.75 + Math.random() * 1.15,
          alpha: isPointerDown ? 0.62 : 0.42,
          decay: 0.02 + Math.random() * 0.018,
          tint: i % 2 === 0 ? "#F1F5F9" : colorRef.current,
        })
      }
      if (animId === 0 && !document.hidden) {
        animId = requestAnimationFrame(draw)
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      isPointerDown = true
      prevX = e.clientX
      prevY = e.clientY
      spawn(e.clientX, e.clientY, 0, 0, 5)
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      const dx = prevX >= 0 ? e.clientX - prevX : 0
      const dy = prevY >= 0 ? e.clientY - prevY : 0
      const dist = Math.hypot(dx, dy)
      // Throttle emission to intentional motion so particles stay airy and refined
      if (dist < 10) return
      prevX = e.clientX
      prevY = e.clientY
      spawn(e.clientX, e.clientY, Math.max(-8, Math.min(8, dx)), Math.max(-8, Math.min(8, dy)), isPointerDown ? 2 : 1)
    }

    const onPointerUp = () => {
      isPointerDown = false
    }

    const draw = () => {
      if (document.hidden || particles.length === 0) {
        ctx.clearRect(0, 0, width, height)
        animId = 0
        return
      }

      ctx.clearRect(0, 0, width, height)

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]
        p.x += p.vx
        p.y += p.vy
        p.vx *= 0.97
        p.vy *= 0.97
        p.alpha -= p.decay

        if (p.alpha <= 0) {
          particles.splice(i, 1)
          continue
        }

        ctx.globalAlpha = p.alpha
        ctx.fillStyle = p.tint
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1

      if (particles.length > 0) {
        animId = requestAnimationFrame(draw)
      } else {
        ctx.clearRect(0, 0, width, height)
        animId = 0
      }
    }

    window.addEventListener("pointerdown", onPointerDown)
    window.addEventListener("pointermove", onPointerMove, { passive: true })
    window.addEventListener("pointerup", onPointerUp)
    window.addEventListener("resize", resize)

    return () => {
      if (animId !== 0) cancelAnimationFrame(animId)
      window.removeEventListener("pointerdown", onPointerDown)
      window.removeEventListener("pointermove", onPointerMove)
      window.removeEventListener("pointerup", onPointerUp)
      window.removeEventListener("resize", resize)
    }
  }, [reducedMotion, isCoarse])

  if (reducedMotion || isCoarse) return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-10 w-full h-full block"
    />
  )
}

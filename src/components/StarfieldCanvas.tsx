import { useEffect, useRef } from "react"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"
import { cosmicPointer, subscribeCosmicPointer } from "../lib/cosmicPointer"

interface StarfieldCanvasProps {
  accent: string
  isRunning?: boolean
}

interface StarParticle {
  x: number // normalized [0, 1]
  y: number // normalized [0, 1]
  radius: number
  layer: 1 | 2 | 3
  baseAlpha: number
  phase1: number
  phase2: number
  freq1: number
  freq2: number
  twinkleAmp: number
  birthDelay: number
  birthDur: number
  tint: string
}

interface DistantPulse {
  x: number
  y: number
  life: number
  maxLife: number
  size: number
  tint: string
}

const DISTANT_TINTS = ["#E2E8F0", "#CBD5E1", "#DBEAFE", "#F1F5F9"]
const MID_TINTS = ["#F8FAFC", "#E0F2FE", "#FEF3C7", "#E2E8F0", "#EDE9FE"]
const FOREGROUND_TINTS = ["#F8FAFC", "#E0F2FE", "#DDD6FE"]

function hash(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123
  return v - Math.floor(v)
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "")
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return { r: 92, g: 225, b: 230 }
  }
  return { r, g, b }
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return 1 - Math.pow(1 - c, 3)
}

function generateMultiLayerStars(): StarParticle[] {
  const list: StarParticle[] = []

  // Layer 1: Distant deep-field stars (165), tiny, subtle, nearly static
  for (let i = 0; i < 165; i++) {
    const r1 = hash(i * 1.31 + 11)
    const r2 = hash(i * 2.17 + 37)
    const r3 = hash(i * 3.73 + 71)
    const r4 = hash(i * 5.09 + 19)
    const canShimmer = i % 4 === 0

    list.push({
      x: r1,
      y: r2,
      radius: 0.38 + r3 * 0.36,
      layer: 1,
      baseAlpha: 0.12 + r4 * 0.22,
      phase1: r1 * Math.PI * 2,
      phase2: r2 * Math.PI * 2,
      freq1: 0.32 + r3 * 0.45,
      freq2: 0.19 + r4 * 0.28,
      twinkleAmp: canShimmer ? 0.14 : 0,
      birthDelay: r3 * 0.28,
      birthDur: 0.55,
      tint: DISTANT_TINTS[i % DISTANT_TINTS.length],
    })
  }

  // Layer 2: Mid-distance stars (96), varied sizes with multi-harmonic twinkling
  for (let i = 0; i < 96; i++) {
    const seed = i + 500
    const r1 = hash(seed * 1.43 + 17)
    const r2 = hash(seed * 2.61 + 43)
    const r3 = hash(seed * 3.97 + 89)
    const r4 = hash(seed * 6.13 + 23)
    const isSteady = i % 3 === 0

    list.push({
      x: r1,
      y: r2,
      radius: 0.78 + r3 * 0.68,
      layer: 2,
      baseAlpha: 0.28 + r4 * 0.44,
      phase1: r1 * Math.PI * 2,
      phase2: r4 * Math.PI * 2,
      freq1: 0.48 + r3 * 0.75,
      freq2: 0.29 + r2 * 0.42,
      twinkleAmp: isSteady ? 0.04 : 0.18 + r4 * 0.16,
      birthDelay: 0.14 + r2 * 0.45,
      birthDur: 0.6,
      tint: MID_TINTS[i % MID_TINTS.length],
    })
  }

  // Layer 3: Foreground luminous particles (30), soft dust with strongest parallax
  for (let i = 0; i < 30; i++) {
    const seed = i + 1200
    const r1 = hash(seed * 1.71 + 29)
    const r2 = hash(seed * 2.93 + 61)
    const r3 = hash(seed * 4.19 + 97)
    const r4 = hash(seed * 7.01 + 13)

    list.push({
      x: r1,
      y: r2,
      radius: 1.55 + r3 * 1.25,
      layer: 3,
      baseAlpha: 0.22 + r4 * 0.34,
      phase1: r2 * Math.PI * 2,
      phase2: r3 * Math.PI * 2,
      freq1: 0.36 + r4 * 0.4,
      freq2: 0.22 + r1 * 0.25,
      twinkleAmp: 0.16,
      birthDelay: 0.28 + r1 * 0.48,
      birthDur: 0.65,
      tint: FOREGROUND_TINTS[i % FOREGROUND_TINTS.length],
    })
  }

  return list
}

const STARS = generateMultiLayerStars()

export function StarfieldCanvas({ accent, isRunning = false }: StarfieldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const nebulaRef = useRef<HTMLDivElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  const accentRef = useRef(accent)
  const isRunningRef = useRef(isRunning)
  const reducedRef = useRef(reducedMotion)

  useEffect(() => {
    accentRef.current = accent
  }, [accent])

  useEffect(() => {
    isRunningRef.current = isRunning
  }, [isRunning])

  useEffect(() => {
    reducedRef.current = reducedMotion
  }, [reducedMotion])

  useEffect(() => {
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

    // Independent damped parallax values per depth plane
    let px1 = 0
    let py1 = 0
    let px2 = 0
    let py2 = 0
    let px3 = 0
    let py3 = 0

    // Damped cursor ambient glow coordinates & opacity
    let glowX = width * 0.5
    let glowY = height * 0.5
    let glowAlpha = 0

    // Drift accumulators (independent speed and angle per depth layer)
    let drift1X = 0
    let drift1Y = 0
    let drift2X = 0
    let drift2Y = 0
    let drift3X = 0
    let drift3Y = 0

    // Rare Layer 4 cosmic micro-flashes
    const pulses: DistantPulse[] = []
    let nextPulseIn = 4.2

    // Startup sequence clock (runs once on initial mount, never resets on planet switch)
    let introTime = reducedRef.current ? 1.5 : 0
    let elapsed = 0
    let animId = 0
    let lastTime = performance.now()

    const renderFrame = (now: number) => {
      if (document.hidden) {
        animId = 0
        return
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now
      const reduced = reducedRef.current
      const running = isRunningRef.current

      if (!reduced) {
        elapsed += dt
        introTime = Math.min(1.5, introTime + dt)

        const pace = running ? 0.65 : 1.0
        // Independent velocity vectors per depth layer for realistic 3D shear
        drift1X += 0.45 * pace * dt
        drift1Y += 0.14 * pace * dt
        drift2X += 1.55 * pace * dt
        drift2Y -= 0.52 * pace * dt
        drift3X -= 2.6 * pace * dt
        drift3Y += 1.25 * pace * dt

        // Damped parallax per layer (smooth return to 0 when cursor leaves viewport)
        const targetNx = cosmicPointer.isCoarse ? 0 : cosmicPointer.normX
        const targetNy = cosmicPointer.isCoarse ? 0 : cosmicPointer.normY
        px1 += (targetNx * 3.5 - px1) * Math.min(1, dt * 1.8)
        py1 += (targetNy * 2.8 - py1) * Math.min(1, dt * 1.8)
        px2 += (targetNx * 11.5 - px2) * Math.min(1, dt * 2.6)
        py2 += (targetNy * 9.0 - py2) * Math.min(1, dt * 2.6)
        px3 += (targetNx * 25.0 - px3) * Math.min(1, dt * 3.4)
        py3 += (targetNy * 19.5 - py3) * Math.min(1, dt * 3.4)

        // Subtle cursor atmospheric light damping
        const wantGlow = cosmicPointer.inside && !cosmicPointer.isCoarse && introTime > 0.6
        const targetGlowAlpha = wantGlow ? (running ? 0.024 : 0.044) : 0
        glowAlpha += (targetGlowAlpha - glowAlpha) * Math.min(1, dt * 3.5)
        if (cosmicPointer.inside) {
          glowX += (cosmicPointer.clientX - glowX) * Math.min(1, dt * 4.5)
          glowY += (cosmicPointer.clientY - glowY) * Math.min(1, dt * 4.5)
        }

        // Rare Layer 4 distant pulse scheduling
        if (introTime >= 1.3) {
          nextPulseIn -= dt
          if (nextPulseIn <= 0 && pulses.length < 2) {
            nextPulseIn = 5.5 + Math.random() * 6.5
            pulses.push({
              x: width * (0.08 + Math.random() * 0.84),
              y: height * (0.08 + Math.random() * 0.84),
              life: 0,
              maxLife: 1.5 + Math.random() * 0.9,
              size: 4.5 + Math.random() * 4.5,
              tint: Math.random() > 0.4 ? "#E0F2FE" : accentRef.current,
            })
          }
        }
      } else {
        introTime = 1.5
        px1 = py1 = px2 = py2 = px3 = py3 = 0
        glowAlpha = 0
      }

      // Sync nebula atmosphere veil reveal & ultra-subtle parallax shift via DOM ref
      if (nebulaRef.current) {
        const atmoReveal = reduced ? 1 : 0.35 + 0.65 * easeOutCubic(introTime / 1.1)
        nebulaRef.current.style.opacity = `${atmoReveal}`
        nebulaRef.current.style.transform = `translate3d(${(-px2 * 0.65).toFixed(2)}px, ${(-py2 * 0.65).toFixed(2)}px, 0)`
      }

      ctx.clearRect(0, 0, width, height)

      // Subtle cursor-responsive ambient atmospheric illumination
      if (!reduced && glowAlpha > 0.002) {
        const { r, g, b } = hexToRgb(accentRef.current)
        const radius = 230
        const lightGrad = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, radius)
        lightGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${glowAlpha})`)
        lightGrad.addColorStop(0.45, `rgba(148, 197, 255, ${glowAlpha * 0.42})`)
        lightGrad.addColorStop(1, "rgba(6, 9, 19, 0)")
        ctx.fillStyle = lightGrad
        ctx.beginPath()
        ctx.arc(glowX, glowY, radius, 0, Math.PI * 2)
        ctx.fill()
      }

      const cx = width * 0.5
      const cy = height * 0.5
      const cursorActive = !reduced && cosmicPointer.inside && !cosmicPointer.isCoarse

      // Expansion factor during reveal (subtle 3D cosmic depth settle)
      const midExpandProgress = reduced ? 1 : easeOutCubic((introTime - 0.14) / 0.85)
      const midScale = 0.97 + 0.03 * midExpandProgress
      const fgExpandProgress = reduced ? 1 : easeOutCubic((introTime - 0.25) / 0.9)
      const fgScale = 0.96 + 0.04 * fgExpandProgress

      for (let i = 0; i < STARS.length; i++) {
        const s = STARS[i]
        const reveal = reduced ? 1 : easeOutCubic((introTime - s.birthDelay) / s.birthDur)
        if (reveal <= 0.001) continue

        let rawX = s.x * width
        let rawY = s.y * height

        if (s.layer === 1) {
          rawX = ((rawX + drift1X - px1) % width + width) % width
          rawY = ((rawY + drift1Y - py1) % height + height) % height
        } else if (s.layer === 2) {
          rawX = ((rawX + drift2X - px2) % width + width) % width
          rawY = ((rawY + drift2Y - py2) % height + height) % height
          if (midScale < 0.999) {
            rawX = cx + (rawX - cx) * midScale
            rawY = cy + (rawY - cy) * midScale
          }
        } else {
          rawX = ((rawX + drift3X - px3) % width + width) % width
          rawY = ((rawY + drift3Y - py3) % height + height) % height
          if (fgScale < 0.999) {
            rawX = cx + (rawX - cx) * fgScale
            rawY = cy + (rawY - cy) * fgScale
          }
        }

        // Organic non-synchronized twinkling
        let alpha = s.baseAlpha * reveal
        if (!reduced && s.twinkleAmp > 0) {
          const wave =
            Math.sin(elapsed * s.freq1 + s.phase1) * 0.65 +
            Math.sin(elapsed * s.freq2 + s.phase2) * 0.35
          alpha *= 1 + wave * s.twinkleAmp
        }

        // Subtle proximity brightness & gentle foreground displacement near cursor
        if (cursorActive && s.layer >= 2) {
          const dx = rawX - glowX
          const dy = rawY - glowY
          const distSq = dx * dx + dy * dy
          const influenceR = s.layer === 3 ? 175 : 135
          if (distSq < influenceR * influenceR && distSq > 0.01) {
            const dist = Math.sqrt(distSq)
            const falloff = 1 - dist / influenceR
            const smooth = falloff * falloff
            alpha = Math.min(0.95, alpha + smooth * (s.layer === 3 ? 0.24 : 0.16))
            if (s.layer === 3) {
              rawX += (dx / dist) * smooth * 6.5
              rawY += (dy / dist) * smooth * 6.5
            }
          }
        }

        alpha = Math.max(0, Math.min(0.95, alpha))

        if (s.layer === 3) {
          // Soft luminous halo + crisp core for foreground cosmic dust (restrained on narrow viewports)
          const mobileSoften = width < 640 ? 0.62 : 1
          const fgAlpha = alpha * mobileSoften
          const haloR = s.radius * (width < 640 ? 2.2 : 2.8)
          const grad = ctx.createRadialGradient(rawX, rawY, 0, rawX, rawY, haloR)
          grad.addColorStop(0, `rgba(248, 250, 252, ${fgAlpha})`)
          grad.addColorStop(0.38, `rgba(224, 242, 254, ${fgAlpha * 0.32})`)
          grad.addColorStop(1, "rgba(224, 242, 254, 0)")
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.arc(rawX, rawY, haloR, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.globalAlpha = alpha
          ctx.fillStyle = s.tint
          ctx.beginPath()
          ctx.arc(rawX, rawY, s.radius, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // Layer 4: Rare distant stellar flashes
      if (!reduced) {
        for (let i = pulses.length - 1; i >= 0; i--) {
          const p = pulses[i]
          p.life += dt
          if (p.life >= p.maxLife) {
            pulses.splice(i, 1)
            continue
          }
          const t = p.life / p.maxLife
          const bell = Math.sin(t * Math.PI)
          const intensity = bell * bell * 0.42
          const px = p.x - px1
          const py = p.y - py1
          const arm = p.size * (0.65 + 0.35 * bell)

          ctx.save()
          ctx.globalAlpha = intensity
          ctx.strokeStyle = p.tint
          ctx.lineWidth = 0.85
          ctx.beginPath()
          ctx.moveTo(px - arm, py)
          ctx.lineTo(px + arm, py)
          ctx.moveTo(px, py - arm)
          ctx.lineTo(px, py + arm)
          ctx.stroke()

          ctx.fillStyle = "#FFFFFF"
          ctx.beginPath()
          ctx.arc(px, py, 1.15, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
      }

      ctx.globalAlpha = 1

      if (!reduced) {
        animId = requestAnimationFrame(renderFrame)
      } else {
        animId = 0
      }
    }

    const start = () => {
      if (document.hidden) return
      lastTime = performance.now()
      if (reducedRef.current) {
        renderFrame(lastTime)
      } else if (animId === 0) {
        animId = requestAnimationFrame(renderFrame)
      }
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (animId !== 0) {
          cancelAnimationFrame(animId)
          animId = 0
        }
      } else {
        start()
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange)
    start()

    return () => {
      if (animId !== 0) cancelAnimationFrame(animId)
      unsubscribePointer()
      window.removeEventListener("resize", resize)
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [reducedMotion])

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-space-950">
      {/* Subtle deep-space atmospheric depth veil with damped parallax and staged reveal */}
      <div
        ref={nebulaRef}
        className="absolute -inset-6 will-change-transform transition-[background] duration-700"
        style={{
          opacity: reducedMotion ? 1 : 0.35,
          background: `radial-gradient(ellipse 74% 64% at 70% 56%, ${accent}15 0%, rgba(11, 18, 36, 0.52) 46%, #04060E 100%)`,
        }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />
    </div>
  )
}

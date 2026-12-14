import { useEffect, useRef } from "react"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"
import { cosmicPointer, subscribeCosmicPointer } from "../lib/cosmicPointer"

interface ConstellationStar {
  x: number
  y: number
  name?: string
  main?: boolean
}

interface ConstellationDef {
  stars: ConstellationStar[]
  connections: [number, number][]
}

const CONSTELLATIONS: ConstellationDef[] = [
  {
    // Ursa Major
    stars: [
      { x: 1470, y: 150, name: "Dubhe", main: true },
      { x: 1530, y: 185 },
      { x: 1580, y: 218 },
      { x: 1620, y: 256 },
      { x: 1700, y: 238 },
      { x: 1742, y: 315 },
      { x: 1662, y: 318 },
    ],
    connections: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3],
    ],
  },
  {
    // Orion
    stars: [
      { x: 160, y: 710, name: "Betelgeuse", main: true },
      { x: 300, y: 735 },
      { x: 195, y: 805 },
      { x: 225, y: 816 },
      { x: 255, y: 826 },
      { x: 175, y: 905 },
      { x: 290, y: 888, name: "Rigel", main: true },
      { x: 230, y: 642 },
    ],
    connections: [
      [0, 7],
      [1, 7],
      [0, 2],
      [1, 4],
      [2, 3],
      [3, 4],
      [2, 5],
      [4, 6],
      [5, 6],
    ],
  },
  {
    // Cassiopeia
    stars: [
      { x: 220, y: 130 },
      { x: 268, y: 178 },
      { x: 318, y: 148, name: "Cassiopeia", main: true },
      { x: 358, y: 205 },
      { x: 416, y: 156 },
    ],
    connections: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  },
  {
    // Cygnus
    stars: [
      { x: 1610, y: 705, name: "Deneb", main: true },
      { x: 1542, y: 762 },
      { x: 1465, y: 828 },
      { x: 1445, y: 724 },
      { x: 1638, y: 802 },
    ],
    connections: [
      [0, 1],
      [1, 2],
      [1, 3],
      [1, 4],
    ],
  },
]

interface ConstellationsProps {
  accent: string
}

export function Constellations({ accent }: ConstellationsProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    if (reducedMotion) {
      svg.style.opacity = "0.72"
      svg.style.transform = "translate3d(0, 0, 0)"
      return
    }

    const unsubscribePointer = subscribeCosmicPointer()
    let animId = 0
    let lastTime = performance.now()
    let introTime = 0
    let px = 0
    let py = 0

    const tick = (now: number) => {
      if (document.hidden) {
        animId = 0
        return
      }
      animId = requestAnimationFrame(tick)
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      introTime = Math.min(1.2, introTime + dt)
      const t = Math.max(0, Math.min(1, (introTime - 0.15) / 0.85))
      const reveal = (1 - Math.pow(1 - t, 3)) * 0.72

      const targetX = cosmicPointer.isCoarse ? 0 : -cosmicPointer.normX * 6.5
      const targetY = cosmicPointer.isCoarse ? 0 : -cosmicPointer.normY * 5.0
      px += (targetX - px) * Math.min(1, dt * 2.2)
      py += (targetY - py) * Math.min(1, dt * 2.2)

      svg.style.opacity = reveal.toFixed(3)
      svg.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0)`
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
    <svg
      ref={svgRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0 will-change-transform"
      style={{ opacity: reducedMotion ? 0.72 : 0 }}
      viewBox="0 0 1920 1080"
      preserveAspectRatio="xMidYMid slice"
    >
      {CONSTELLATIONS.map((constellation, idx) => (
        <g key={idx}>
          {constellation.connections.map(([startIdx, endIdx], lineIdx) => {
            const start = constellation.stars[startIdx]
            const end = constellation.stars[endIdx]
            return (
              <line
                key={lineIdx}
                x1={start.x}
                y1={start.y}
                x2={end.x}
                y2={end.y}
                stroke={accent}
                strokeWidth="0.75"
                strokeOpacity="0.11"
                style={{ transition: "stroke 0.5s ease" }}
              />
            )
          })}

          {constellation.stars.map((star, starIdx) => (
            <g key={starIdx}>
              <circle
                cx={star.x}
                cy={star.y}
                r={star.main ? "2" : "1.2"}
                fill={star.main ? "#E2E8F0" : accent}
                fillOpacity={star.main ? 0.35 : 0.25}
              />
              {star.main && star.name && (
                <text
                  x={star.x + 8}
                  y={star.y - 4}
                  fill="rgba(148, 163, 184, 0.28)"
                  className="font-mono text-[9px] tracking-wider select-none"
                >
                  {star.name}
                </text>
              )}
            </g>
          ))}
        </g>
      ))}
    </svg>
  )
}

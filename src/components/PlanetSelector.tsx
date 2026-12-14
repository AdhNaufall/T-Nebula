import { useEffect, useRef, useState } from "react"
import { motion } from "framer-motion"
import { CELESTIAL_BODIES, type PlanetType } from "../data/planets"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"
import { EASE_OBSERVATORY, MOTION_DURATION } from "../lib/motion"
import { getInitialThumbnails, renderPlanetThumbnails } from "../three/planetThumbnails"

interface PlanetSelectorProps {
  selected: PlanetType
  onSelect: (planet: PlanetType) => void
}

export function PlanetSelector({ selected, onSelect }: PlanetSelectorProps) {
  const [thumbnails, setThumbnails] = useState<Record<PlanetType, string>>(getInitialThumbnails)
  const [hoveredPlanet, setHoveredPlanet] = useState<PlanetType | null>(null)
  const buttonRefs = useRef<Partial<Record<PlanetType, HTMLButtonElement | null>>>({})
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    let active = true
    void renderPlanetThumbnails().then((rendered) => {
      if (active) {
        setThumbnails(rendered)
      }
    })
    return () => {
      active = false
    }
  }, [])

  const scrollButtonIntoView = (planet: PlanetType) => {
    buttonRefs.current[planet]?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      inline: "nearest",
      block: "nearest",
    })
  }

  const handleSelect = (planet: PlanetType) => {
    onSelect(planet)
    scrollButtonIntoView(planet)
  }

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let nextIndex = index
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % CELESTIAL_BODIES.length
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + CELESTIAL_BODIES.length) % CELESTIAL_BODIES.length
    } else if (e.key === "Home") {
      nextIndex = 0
    } else if (e.key === "End") {
      nextIndex = CELESTIAL_BODIES.length - 1
    } else {
      return
    }

    e.preventDefault()
    const target = CELESTIAL_BODIES[nextIndex]
    handleSelect(target.type)
    buttonRefs.current[target.type]?.focus()
  }

  return (
    <nav
      aria-label="Celestial target selector"
      className="w-full flex justify-center"
    >
      <div
        role="radiogroup"
        aria-label="Choose celestial object"
        className="planet-dock-scroll flex items-center gap-1 sm:gap-1.5 overflow-x-auto max-w-full px-2 py-1.5 rounded-xl border border-slate-400/16 bg-space-850/78"
      >
        {CELESTIAL_BODIES.map((body, idx) => {
          const isSelected = body.type === selected
          const isHovered = body.type === hoveredPlanet
          return (
            <button
              key={body.type}
              ref={(el) => {
                buttonRefs.current[body.type] = el
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => handleSelect(body.type)}
              onMouseEnter={() => setHoveredPlanet(body.type)}
              onMouseLeave={() => setHoveredPlanet((prev) => (prev === body.type ? null : prev))}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className="group relative flex items-center gap-2.5 min-h-[44px] px-3 py-1.5 rounded-lg shrink-0 transition-[color,border-color,transform,background-color] duration-200 ease-out border hover:-translate-y-[1px] active:translate-y-0"
              style={{
                backgroundColor: isSelected
                  ? `${body.accent}18`
                  : isHovered
                    ? `${body.accent}0D`
                    : "transparent",
                borderColor: isSelected
                  ? `${body.accent}66`
                  : isHovered
                    ? "rgba(148, 163, 184, 0.28)"
                    : "transparent",
              }}
            >
              <span className="relative flex items-center justify-center w-7 h-7 shrink-0">
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full transition-opacity duration-200 pointer-events-none"
                  style={{
                    background: `radial-gradient(circle, ${body.accent}38 0%, transparent 72%)`,
                    opacity: isSelected ? 0.9 : isHovered ? 0.65 : 0,
                  }}
                />
                <img
                  src={thumbnails[body.type]}
                  alt=""
                  width={28}
                  height={28}
                  className="relative z-10 w-7 h-7 object-contain shrink-0 transition-[filter,transform] duration-200 ease-out group-hover:brightness-110"
                />
              </span>

              <span
                className="text-xs font-medium tracking-wide whitespace-nowrap transition-colors duration-200"
                style={{
                  color: isSelected
                    ? body.accent
                    : isHovered
                      ? "#F1F5F9"
                      : "#CBD5E1",
                }}
              >
                {body.name}
              </span>

              {isSelected && (
                <motion.span
                  layoutId="planet-active-underline"
                  aria-hidden="true"
                  className="absolute bottom-0.5 left-3 right-3 h-0.5 rounded-full"
                  style={{ backgroundColor: body.accent }}
                  transition={{
                    duration: reducedMotion ? 0 : MOTION_DURATION.standard,
                    ease: EASE_OBSERVATORY,
                  }}
                />
              )}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

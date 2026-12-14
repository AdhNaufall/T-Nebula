import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { X, Check } from "lucide-react"
import {
  CELESTIAL_BODIES,
  CELESTIAL_MAP,
  DURATION_PRESETS,
  type CosmicState,
  type PlanetType,
} from "../data/planets"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"
import type { Settings } from "../hooks/useSettings"
import { EASE_OBSERVATORY, MOTION_DURATION } from "../lib/motion"

interface SettingsModalProps {
  isOpen: boolean
  settings: Settings
  timerState: CosmicState
  onClose: () => void
  onUpdateDuration: (duration: number) => void
  onUpdatePlanetType: (planet: PlanetType) => void
}

export function SettingsModal({
  isOpen,
  settings,
  timerState,
  onClose,
  onUpdateDuration,
  onUpdatePlanetType,
}: SettingsModalProps) {
  const [customInput, setCustomInput] = useState(String(settings.duration))
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  const currentBody = CELESTIAL_MAP[settings.planetType]
  const accent = currentBody.accent
  const isDurationLocked = timerState === "running" || timerState === "paused"

  useEffect(() => {
    setCustomInput(String(settings.duration))
  }, [settings.duration, isOpen])

  useEffect(() => {
    if (!isOpen) return
    closeBtnRef.current?.focus()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [isOpen, onClose])

  const commitCustomInput = (raw: string) => {
    if (isDurationLocked) return
    const parsed = Number.parseInt(raw, 10)
    if (Number.isFinite(parsed) && parsed >= 1) {
      const clamped = Math.min(180, parsed)
      onUpdateDuration(clamped)
      setCustomInput(String(clamped))
    } else {
      setCustomInput(String(settings.duration))
    }
  }

  const sliderClamped = Math.min(90, Math.max(5, settings.duration))
  const sliderPct = ((sliderClamped - 5) / 85) * 100

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            key="settings-backdrop"
            className="fixed inset-0 z-40 bg-black/62"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : MOTION_DURATION.fast }}
            onClick={onClose}
            aria-hidden="true"
          />

          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
            onClick={onClose}
          >
            <motion.div
              key="settings-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="mission-settings-title"
              className="relative w-full max-w-lg rounded-xl border border-slate-400/20 bg-space-850/96 backdrop-blur-md shadow-2xl max-h-[90dvh] overflow-y-auto"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.99 }}
              transition={{
                duration: reducedMotion ? 0 : 0.22,
                ease: EASE_OBSERVATORY,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 sm:p-6 space-y-6">
                {/* Header */}
                <div className="flex items-start justify-between gap-4 border-b border-slate-400/12 pb-4">
                  <div>
                    <h2
                      id="mission-settings-title"
                      className="font-display text-lg font-semibold text-ink-primary"
                    >
                      Session Configuration
                    </h2>
                    <p className="text-xs text-ink-secondary mt-0.5">
                      Configure focus interval length and celestial destination
                    </p>
                  </div>
                  <button
                    ref={closeBtnRef}
                    type="button"
                    onClick={onClose}
                    aria-label="Close session configuration"
                    className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-lg flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-white/6 transition-colors duration-150"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Duration Section */}
                <section aria-labelledby="duration-heading" className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h3
                      id="duration-heading"
                      className="text-sm font-medium text-ink-primary"
                    >
                      Focus Duration
                    </h3>
                    <div className="flex items-center gap-2">
                      <label htmlFor="custom-duration-input" className="sr-only">
                        Custom focus duration in minutes
                      </label>
                      <input
                        id="custom-duration-input"
                        type="number"
                        min={1}
                        max={180}
                        disabled={isDurationLocked}
                        value={customInput}
                        onChange={(e) => {
                          setCustomInput(e.target.value)
                          const parsed = Number.parseInt(e.target.value, 10)
                          if (!isDurationLocked && Number.isFinite(parsed) && parsed >= 1) {
                            onUpdateDuration(Math.min(180, parsed))
                          }
                        }}
                        onBlur={(e) => commitCustomInput(e.target.value)}
                        className="w-20 min-h-[44px] rounded-lg border border-slate-400/25 bg-space-900 px-2.5 text-center font-mono text-sm font-medium text-ink-primary transition-colors focus:border-slate-300/60 disabled:opacity-45"
                      />
                      <span className="text-xs text-ink-secondary">min</span>
                    </div>
                  </div>

                  {isDurationLocked && (
                    <p className="text-xs text-ink-secondary">
                      Reset the active focus timer to change session duration.
                    </p>
                  )}

                  <div className="grid grid-cols-4 gap-2">
                    {DURATION_PRESETS.map((preset) => {
                      const active = settings.duration === preset.minutes
                      return (
                        <button
                          key={preset.minutes}
                          type="button"
                          disabled={isDurationLocked}
                          onClick={() => onUpdateDuration(preset.minutes)}
                          className="min-h-[44px] rounded-lg border text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 hover:border-slate-300/40 active:translate-y-[0.5px] disabled:opacity-45 disabled:hover:border-slate-400/20"
                          style={{
                            backgroundColor: active
                              ? `${accent}1F`
                              : "rgba(15, 23, 42, 0.45)",
                            borderColor: active ? accent : "rgba(148, 163, 184, 0.2)",
                            color: active ? accent : "#CBD5E1",
                          }}
                        >
                          {preset.label}
                        </button>
                      )
                    })}
                  </div>

                  <div className="pt-1">
                    <label htmlFor="duration-range-slider" className="sr-only">
                      Focus duration slider
                    </label>
                    <input
                      id="duration-range-slider"
                      type="range"
                      min={5}
                      max={90}
                      step={5}
                      disabled={isDurationLocked}
                      value={sliderClamped}
                      onChange={(e) => onUpdateDuration(Number(e.target.value))}
                      className="nebula-slider w-full disabled:opacity-40"
                      style={{
                        background: isDurationLocked
                          ? "rgba(148, 163, 184, 0.22)"
                          : `linear-gradient(to right, ${accent} 0%, ${accent} ${sliderPct}%, rgba(148, 163, 184, 0.22) ${sliderPct}%, rgba(148, 163, 184, 0.22) 100%)`,
                      }}
                    />
                    <div className="flex justify-between font-mono text-[11px] text-ink-secondary mt-1.5">
                      <span>5 min</span>
                      <span>90 min</span>
                    </div>
                  </div>
                </section>

                {/* Celestial Destination Quick Picker */}
                <section aria-labelledby="destination-heading" className="space-y-3">
                  <h3
                    id="destination-heading"
                    className="text-sm font-medium text-ink-primary"
                  >
                    Celestial Target
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    {CELESTIAL_BODIES.map((body) => {
                      const selected = body.type === settings.planetType
                      return (
                        <button
                          key={body.type}
                          type="button"
                          onClick={() => onUpdatePlanetType(body.type)}
                          className="min-h-[44px] px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-left transition-[background-color,border-color,transform] duration-150 hover:border-slate-300/35 active:translate-y-[0.5px]"
                          style={{
                            backgroundColor: selected
                              ? `${body.accent}1A`
                              : "rgba(15, 23, 42, 0.4)",
                            borderColor: selected
                              ? body.accent
                              : "rgba(148, 163, 184, 0.18)",
                          }}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              aria-hidden="true"
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: body.swatchCore }}
                            />
                            <span
                              className="text-xs font-medium truncate transition-colors duration-150"
                              style={{ color: selected ? body.accent : "#E2E8F0" }}
                            >
                              {body.name}
                            </span>
                          </span>
                          {selected && (
                            <Check
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: body.accent }}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      )
                    })}
                  </div>

                  <div className="pt-2.5 border-t border-slate-400/12 min-h-[68px]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className="text-xs font-medium transition-colors duration-200"
                        style={{ color: accent }}
                      >
                        {currentBody.name} ({currentBody.designation})
                      </span>
                      <span className="font-mono text-[11px] text-ink-secondary">
                        {currentBody.telemetry.dayLength} rotation
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary mt-1 leading-relaxed">
                      {currentBody.description}
                    </p>
                  </div>
                </section>

                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] px-6 rounded-lg text-sm font-semibold transition-[filter,transform] duration-150 hover:brightness-105 active:translate-y-[1px]"
                    style={{
                      backgroundColor: accent,
                      color: "#060913",
                    }}
                  >
                    Done
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  )
}

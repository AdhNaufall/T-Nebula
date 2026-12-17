import { useEffect, useRef } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { X, Volume2, VolumeX, Sparkles, Orbit } from "lucide-react"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"
import { EASE_OBSERVATORY, MOTION_DURATION } from "../lib/motion"

interface SpaceControlPanelProps {
  isOpen: boolean
  onClose: () => void
  accent: string
  isSoundOn: boolean
  onToggleSound: () => void
  soundVolume: number
  onChangeVolume: (vol: number) => void
  isSparklesOn: boolean
  onToggleSparkles: () => void
  isShootingStarsOn: boolean
  onToggleShootingStars: () => void
}

export function SpaceControlPanel({
  isOpen,
  onClose,
  accent,
  isSoundOn,
  onToggleSound,
  soundVolume,
  onChangeVolume,
  isSparklesOn,
  onToggleSparkles,
  isShootingStarsOn,
  onToggleShootingStars,
}: SpaceControlPanelProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const reducedMotion = usePrefersReducedMotion()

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

  const volumePct = Math.round(soundVolume * 100)

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            key="space-control-backdrop"
            className="fixed inset-0 z-40 bg-black/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : MOTION_DURATION.fast }}
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            key="space-control-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="space-calibration-title"
            className="fixed bottom-0 inset-x-0 sm:bottom-auto sm:top-18 sm:right-8 sm:left-auto z-50 w-full sm:w-[344px] rounded-t-2xl sm:rounded-xl border border-slate-400/20 bg-space-850/94 backdrop-blur-md shadow-2xl pb-3 sm:pb-0"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.99 }}
            transition={{
              duration: reducedMotion ? 0 : MOTION_DURATION.fast,
              ease: EASE_OBSERVATORY,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5">
              <div className="flex items-start justify-between gap-3 mb-5">
                <div>
                  <h2
                    id="space-calibration-title"
                    className="font-display text-base font-semibold text-ink-primary"
                  >
                    Observatory Environment
                  </h2>
                  <p className="text-xs text-ink-secondary mt-0.5">
                    Audio synthesis and sky layer toggles
                  </p>
                </div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={onClose}
                  aria-label="Close environment controls"
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-lg flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-white/6 transition-colors duration-150"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-4">
                {/* Ambient Sound Toggle */}
                <div className="pb-4 border-b border-slate-400/12 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {isSoundOn ? (
                        <Volume2
                          className="w-4 h-4 shrink-0 transition-colors duration-200"
                          style={{ color: accent }}
                          aria-hidden="true"
                        />
                      ) : (
                        <VolumeX
                          className="w-4 h-4 shrink-0 text-ink-secondary"
                          aria-hidden="true"
                        />
                      )}
                      <span className="text-sm font-medium text-ink-primary">
                        Ambient Sound
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isSoundOn}
                      aria-label="Toggle ambient space sound"
                      onClick={onToggleSound}
                      className="min-w-[48px] min-h-[44px] flex items-center justify-end"
                    >
                      <span
                        className="relative inline-flex w-10 h-5.5 rounded-full p-0.5 transition-[background-color,border-color] duration-200 ease-out border"
                        style={{
                          backgroundColor: isSoundOn ? accent : "rgba(148, 163, 184, 0.2)",
                          borderColor: isSoundOn ? accent : "rgba(148, 163, 184, 0.3)",
                        }}
                      >
                        <span
                          className="w-4 h-4 rounded-full transition-transform duration-200 ease-out"
                          style={{
                            backgroundColor: isSoundOn ? "#060913" : "#F1F5F9",
                            transform: isSoundOn ? "translateX(18px)" : "translateX(0px)",
                          }}
                        />
                      </span>
                    </button>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <label htmlFor="ambient-volume-slider" className="text-ink-secondary">
                        Audio Volume
                      </label>
                      <span className="font-mono text-ink-primary tabular-nums">
                        {volumePct}%
                      </span>
                    </div>
                    <input
                      id="ambient-volume-slider"
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={soundVolume}
                      disabled={!isSoundOn}
                      onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
                      className="nebula-slider w-full disabled:opacity-40"
                      style={{
                        background: isSoundOn
                          ? `linear-gradient(to right, ${accent} 0%, ${accent} ${volumePct}%, rgba(148, 163, 184, 0.22) ${volumePct}%, rgba(148, 163, 184, 0.22) 100%)`
                          : "rgba(148, 163, 184, 0.22)",
                      }}
                    />
                  </div>
                </div>

                {/* Visual Environment Toggles */}
                <div className="space-y-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isSparklesOn}
                    onClick={onToggleSparkles}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-400/15 hover:border-slate-300/30 hover:bg-white/5 active:translate-y-[0.5px] flex items-center justify-between gap-3 text-left transition-[background-color,border-color,transform] duration-150"
                  >
                    <span className="flex items-center gap-2.5 text-sm text-ink-primary">
                      <Sparkles
                        className="w-4 h-4 shrink-0 transition-colors duration-200"
                        style={{ color: isSparklesOn ? accent : "#94A3B8" }}
                        aria-hidden="true"
                      />
                      Cursor Dust Trail
                    </span>
                    <span
                      className="font-mono text-xs px-2 py-0.5 rounded border transition-[color,border-color] duration-200"
                      style={{
                        color: isSparklesOn ? accent : "#94A3B8",
                        borderColor: isSparklesOn ? `${accent}55` : "rgba(148, 163, 184, 0.25)",
                      }}
                    >
                      {isSparklesOn ? "ON" : "OFF"}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isShootingStarsOn}
                    onClick={onToggleShootingStars}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-400/15 hover:border-slate-300/30 hover:bg-white/5 active:translate-y-[0.5px] flex items-center justify-between gap-3 text-left transition-[background-color,border-color,transform] duration-150"
                  >
                    <span className="flex items-center gap-2.5 text-sm text-ink-primary">
                      <Orbit
                        className="w-4 h-4 shrink-0 transition-colors duration-200"
                        style={{ color: isShootingStarsOn ? accent : "#94A3B8" }}
                        aria-hidden="true"
                      />
                      Shooting Stars
                    </span>
                    <span
                      className="font-mono text-xs px-2 py-0.5 rounded border transition-[color,border-color] duration-200"
                      style={{
                        color: isShootingStarsOn ? accent : "#94A3B8",
                        borderColor: isShootingStarsOn
                          ? `${accent}55`
                          : "rgba(148, 163, 184, 0.25)",
                      }}
                    >
                      {isShootingStarsOn ? "ON" : "OFF"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

import { useState, useEffect, useMemo, useRef, useCallback } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { Play, Pause, RotateCcw, Settings, Sliders, Volume2, VolumeX } from "lucide-react"
import {
  CELESTIAL_MAP,
  DURATION_PRESETS,
  MISSION_STATE_COPY,
  type CosmicState,
  type PlanetType,
} from "../data/planets"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"
import { useSettings } from "../hooks/useSettings"
import { EASE_OBSERVATORY, MOTION_DURATION } from "../lib/motion"
import { spaceAudio } from "../lib/spaceAudio"
import { CosmicStar } from "./CosmicStar"
import { Constellations } from "./Constellations"
import { PlanetSelector } from "./PlanetSelector"
import { SettingsModal } from "./SettingsModal"
import { ShootingStars } from "./ShootingStars"
import { SpaceControlPanel } from "./SpaceControlPanel"
import { SparkleTrail } from "./SparkleTrail"
import { StarfieldCanvas } from "./StarfieldCanvas"
import { TelemetryHUD } from "./TelemetryHUD"

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
}

export function CosmicTimer() {
  const { settings, visuals, updateDuration, updatePlanetType, updateVisuals } = useSettings()
  const reducedMotion = usePrefersReducedMotion()

  const [timerState, setTimerState] = useState<CosmicState>("idle")
  const [timeLeft, setTimeLeft] = useState(() => settings.duration * 60)
  const [completedCycles, setCompletedCycles] = useState(0)

  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isSpaceControlOpen, setIsSpaceControlOpen] = useState(false)
  const [launchPulseKey, setLaunchPulseKey] = useState(0)
  const [isSoundOn, setIsSoundOn] = useState(false)

  const targetEndTimeRef = useRef<number | null>(null)
  const envTriggerRef = useRef<HTMLButtonElement>(null)
  const settingsTriggerRef = useRef<HTMLButtonElement>(null)

  const body = CELESTIAL_MAP[settings.planetType]
  const accent = body.accent
  const missionCopy = MISSION_STATE_COPY[timerState]

  // Keep CSS accent token synchronized for focus indicators and range inputs
  useEffect(() => {
    document.documentElement.style.setProperty("--nebula-accent", accent)
  }, [accent])

  // Sync browser tab title with live orbit progress
  useEffect(() => {
    if (timerState === "running") {
      document.title = `${formatTime(timeLeft)} · ${body.name} · T-Nebula`
    } else if (timerState === "paused") {
      document.title = `Paused (${formatTime(timeLeft)}) · T-Nebula`
    } else if (timerState === "success") {
      document.title = `Aphelion Reached · T-Nebula`
    } else {
      document.title = `T-Nebula · Cosmic Focus Observatory`
    }
  }, [timerState, timeLeft, body.name])

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      spaceAudio.stop()
    }
  }, [])

  const triggerOrbitalPulse = useCallback(() => {
    setLaunchPulseKey((k) => k + 1)
  }, [])

  // Drift-free interval anchored to wall-clock target timestamp
  useEffect(() => {
    if (timerState !== "running") return

    if (targetEndTimeRef.current === null) {
      targetEndTimeRef.current = Date.now() + timeLeft * 1000
    }

    const tick = () => {
      if (targetEndTimeRef.current === null) return
      const remainingMs = targetEndTimeRef.current - Date.now()
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000))

      setTimeLeft((prev) => (prev === remainingSec ? prev : remainingSec))

      if (remainingSec <= 0) {
        targetEndTimeRef.current = null
        setTimerState("success")
        setCompletedCycles((c) => c + 1)
        spaceAudio.playCompletionChime()
      }
    }

    const interval = window.setInterval(tick, 250)
    return () => window.clearInterval(interval)
    // Intentionally keyed only on timerState to prevent interval churn per second
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerState])

  const handleToggleSound = () => {
    if (isSoundOn) {
      spaceAudio.stop()
      setIsSoundOn(false)
    } else {
      spaceAudio.start()
      spaceAudio.setVolume(visuals.soundVolume)
      setIsSoundOn(true)
    }
  }

  const handleChangeVolume = (vol: number) => {
    updateVisuals({ soundVolume: vol })
    spaceAudio.setVolume(vol)
  }

  const handleDurationChange = (nextMinutes: number) => {
    if (timerState === "running" || timerState === "paused") return
    updateDuration(nextMinutes)
    targetEndTimeRef.current = null
    setTimeLeft(nextMinutes * 60)
    if (timerState === "success") {
      setTimerState("idle")
    }
  }

  const handlePlanetSelect = (nextPlanet: PlanetType) => {
    if (nextPlanet === settings.planetType) return
    updatePlanetType(nextPlanet)
  }

  const handleStartOrToggle = () => {
    if (timerState === "idle") {
      const startSeconds = timeLeft > 0 ? timeLeft : settings.duration * 60
      targetEndTimeRef.current = Date.now() + startSeconds * 1000
      setTimeLeft(startSeconds)
      setTimerState("running")
      triggerOrbitalPulse()
    } else if (timerState === "paused") {
      targetEndTimeRef.current = Date.now() + timeLeft * 1000
      setTimerState("running")
    } else if (timerState === "running") {
      if (targetEndTimeRef.current !== null) {
        const remaining = Math.max(
          0,
          Math.ceil((targetEndTimeRef.current - Date.now()) / 1000),
        )
        setTimeLeft(remaining)
      }
      targetEndTimeRef.current = null
      setTimerState("paused")
    } else if (timerState === "success") {
      const resetSeconds = settings.duration * 60
      targetEndTimeRef.current = Date.now() + resetSeconds * 1000
      setTimeLeft(resetSeconds)
      setTimerState("running")
      triggerOrbitalPulse()
    }
  }

  const handleReset = () => {
    targetEndTimeRef.current = null
    setTimerState("idle")
    setTimeLeft(settings.duration * 60)
  }

  const handleCloseSpaceControl = useCallback(() => {
    setIsSpaceControlOpen(false)
    envTriggerRef.current?.focus()
  }, [])

  const handleCloseSettings = useCallback(() => {
    setIsSettingsOpen(false)
    settingsTriggerRef.current?.focus()
  }, [])

  const totalSeconds = settings.duration * 60
  const progressPercent = useMemo(() => {
    if (totalSeconds <= 0) return 0
    return Math.max(0, Math.min(100, ((totalSeconds - timeLeft) / totalSeconds) * 100))
  }, [timeLeft, totalSeconds])

  const isDurationLocked = timerState === "running" || timerState === "paused"
  const canReset = timerState !== "idle" || timeLeft !== totalSeconds

  const primaryCtaLabel = {
    idle: "Enter Orbit",
    running: "Pause Orbit",
    paused: "Resume Orbit",
    success: "Begin New Cycle",
  }[timerState]

  const statusIndicatorColor = {
    idle: "#94A3B8",
    running: accent,
    paused: "#F59E0B",
    success: "#34D399",
  }[timerState]

  return (
    <div className="relative min-h-dvh w-full bg-space-950 text-ink-primary flex flex-col overflow-x-hidden">
      {/* Multi-Layer Deep-Space Environment */}
      <StarfieldCanvas accent={accent} isRunning={timerState === "running"} />
      <Constellations accent={accent} />
      {visuals.shootingStarsEnabled && <ShootingStars color={accent} />}
      {visuals.sparklesEnabled && <SparkleTrail color={accent} />}

      {/* Main Observatory Shell */}
      <div className="relative z-10 mx-auto w-full max-w-7xl flex-1 flex flex-col justify-between px-4 sm:px-6 lg:px-10 py-3 sm:py-5 gap-3 sm:gap-5">
        {/* Top Navigation */}
        <motion.header
          initial={reducedMotion ? false : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.36, delay: reducedMotion ? 0 : 0.04, ease: EASE_OBSERVATORY }}
          className="flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <svg
                aria-hidden="true"
                width="26"
                height="26"
                viewBox="0 0 28 28"
                fill="none"
                className="shrink-0"
              >
                <circle
                  cx="14"
                  cy="14"
                  r="5.5"
                  fill={accent}
                  style={{ transition: "fill 0.4s ease" }}
                />
                <ellipse
                  cx="14"
                  cy="14"
                  rx="12"
                  ry="4.5"
                  transform="rotate(-24 14 14)"
                  stroke="#E2E8F0"
                  strokeOpacity="0.72"
                  strokeWidth="1.25"
                />
              </svg>
              <span className="font-display text-base sm:text-lg font-semibold tracking-wider text-ink-primary">
                T-NEBULA
              </span>
            </div>

            <span
              aria-hidden="true"
              className="hidden sm:block h-4 w-px bg-slate-400/20"
            />

            <div
              className="hidden sm:flex items-center gap-2 min-w-0"
              aria-live="polite"
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full shrink-0 transition-colors duration-300"
                style={{ backgroundColor: statusIndicatorColor }}
              />
              <span className="text-xs font-medium text-ink-secondary truncate">
                {missionCopy.title} ({missionCopy.status})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={isSoundOn}
              aria-label={isSoundOn ? "Mute ambient space sound" : "Enable ambient space sound"}
              title={isSoundOn ? "Mute ambient sound" : "Enable ambient sound"}
              className="min-w-[44px] min-h-[44px] px-2.5 sm:px-3 rounded-lg border bg-space-850/70 hover:bg-space-800/85 hover:border-slate-300/35 active:translate-y-[0.5px] text-ink-secondary hover:text-ink-primary flex items-center justify-center gap-2 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150"
              style={{
                borderColor: isSoundOn ? `${accent}55` : "rgba(148, 163, 184, 0.2)",
              }}
            >
              {isSoundOn ? (
                <Volume2 className="w-4 h-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden md:inline">
                {isSoundOn ? "Audio On" : "Audio Off"}
              </span>
            </button>

            <button
              ref={envTriggerRef}
              type="button"
              onClick={() => {
                setIsSettingsOpen(false)
                setIsSpaceControlOpen((open) => !open)
              }}
              aria-expanded={isSpaceControlOpen}
              aria-label="Open observatory environment controls"
              title="Observatory environment and audio"
              className="min-w-[44px] min-h-[44px] px-2.5 sm:px-3 rounded-lg border bg-space-850/70 hover:bg-space-800/85 hover:border-slate-300/35 active:translate-y-[0.5px] text-ink-secondary hover:text-ink-primary flex items-center justify-center gap-2 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150"
              style={{
                borderColor: isSpaceControlOpen ? `${accent}55` : "rgba(148, 163, 184, 0.2)",
              }}
            >
              <Sliders className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Environment</span>
            </button>

            <button
              ref={settingsTriggerRef}
              type="button"
              onClick={() => {
                setIsSpaceControlOpen(false)
                setIsSettingsOpen(true)
              }}
              aria-expanded={isSettingsOpen}
              aria-label="Open session configuration"
              title="Session configuration"
              className="min-w-[44px] min-h-[44px] px-2.5 sm:px-3 rounded-lg border bg-space-850/70 hover:bg-space-800/85 hover:border-slate-300/35 active:translate-y-[0.5px] text-ink-secondary hover:text-ink-primary flex items-center justify-center gap-2 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150"
              style={{
                borderColor: isSettingsOpen ? `${accent}55` : "rgba(148, 163, 184, 0.2)",
              }}
            >
              <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Configure</span>
            </button>
          </div>
        </motion.header>

        {/* Main Observatory Stage */}
        <main className="flex-1 flex flex-col justify-center">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-5 lg:gap-10">
            {/* 3D Celestial Centerpiece */}
            <motion.div
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reducedMotion ? 0 : 0.48, delay: reducedMotion ? 0 : 0.06, ease: EASE_OBSERVATORY }}
              className="lg:col-span-7 flex flex-col items-center justify-center"
            >
              <CosmicStar
                state={timerState}
                starType={settings.planetType}
                progressPercent={progressPercent}
                launchPulseKey={launchPulseKey}
              />
              <p className="hidden sm:block text-xs text-ink-muted mt-1 text-center">
                Drag sphere to inspect surface · Double-click to recenter axis
              </p>
            </motion.div>

            {/* Editorial Mission & Timer Console */}
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.42, delay: reducedMotion ? 0 : 0.1, ease: EASE_OBSERVATORY }}
              className="lg:col-span-5 flex flex-col items-center text-center lg:items-start lg:text-left w-full max-w-md mx-auto lg:mx-0"
            >
              {/* Synchronized planet heading & description dissolve without layout shift */}
              <div className="w-full min-h-[124px] sm:min-h-[138px] lg:min-h-[146px] flex flex-col justify-end">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={body.type}
                    initial={reducedMotion ? false : { opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={{
                      duration: reducedMotion ? 0 : 0.22,
                      ease: EASE_OBSERVATORY,
                    }}
                  >
                    <p className="font-mono text-xs uppercase tracking-widest text-ink-secondary">
                      {body.designation} · {body.classification}
                    </p>

                    <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-tight text-ink-primary mt-1.5">
                      {body.name}
                    </h1>

                    <p className="text-sm sm:text-[15px] text-ink-secondary leading-relaxed mt-2 max-w-md mx-auto lg:mx-0">
                      {body.description}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Integrated Countdown */}
              <div className="mt-4 sm:mt-6 w-full">
                <div
                  aria-live="off"
                  className="font-display text-5xl sm:text-7xl lg:text-[5.25rem] font-semibold tabular-nums tracking-tight leading-none text-ink-primary"
                >
                  {formatTime(timeLeft)}
                </div>

                <div className="mt-3 flex items-center justify-center lg:justify-start gap-2.5 text-xs text-ink-secondary">
                  <span
                    aria-hidden="true"
                    className="sm:hidden w-1.5 h-1.5 rounded-full shrink-0 transition-colors duration-300"
                    style={{ backgroundColor: statusIndicatorColor }}
                  />
                  <span
                    className="font-medium transition-colors duration-300"
                    style={{ color: accent }}
                  >
                    {missionCopy.title}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {settings.duration} min target ({Math.round(progressPercent)}%)
                  </span>
                </div>
              </div>

              {/* Duration Presets */}
              <div
                className="mt-5 sm:mt-6 w-full max-w-sm grid grid-cols-4 gap-2"
                role="group"
                aria-label="Session duration presets"
              >
                {DURATION_PRESETS.map((preset) => {
                  const selected = settings.duration === preset.minutes
                  return (
                    <button
                      key={preset.minutes}
                      type="button"
                      disabled={isDurationLocked}
                      onClick={() => handleDurationChange(preset.minutes)}
                      aria-pressed={selected}
                      className="min-h-[44px] rounded-lg border text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out hover:border-slate-300/40 hover:text-ink-primary active:translate-y-[0.5px] disabled:opacity-45 disabled:hover:border-slate-400/20"
                      style={{
                        backgroundColor: selected
                          ? `${accent}1F`
                          : "rgba(15, 23, 42, 0.45)",
                        borderColor: selected ? accent : "rgba(148, 163, 184, 0.2)",
                        color: selected ? accent : "#CBD5E1",
                      }}
                    >
                      {preset.label}
                    </button>
                  )
                })}
              </div>

              {/* Primary Timer Controls */}
              <div className="mt-4 sm:mt-5 w-full max-w-sm flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleStartOrToggle}
                  className="flex-1 min-h-[48px] px-6 rounded-lg text-sm font-semibold flex items-center justify-center gap-2.5 transition-[background-color,filter,transform,box-shadow] duration-200 ease-out hover:brightness-106 active:translate-y-[1px]"
                  style={{
                    backgroundColor: accent,
                    color: "#060913",
                    boxShadow: `0 6px 20px ${accent}26`,
                  }}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={timerState}
                      initial={reducedMotion ? false : { opacity: 0, y: 2 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reducedMotion ? undefined : { opacity: 0, y: -2 }}
                      transition={{ duration: reducedMotion ? 0 : MOTION_DURATION.fast }}
                      className="inline-flex items-center gap-2.5"
                    >
                      {timerState === "running" ? (
                        <Pause className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>{primaryCtaLabel}</span>
                    </motion.span>
                  </AnimatePresence>
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  disabled={!canReset}
                  aria-label="Reset timer"
                  className="group min-h-[48px] min-w-[48px] px-4 rounded-lg border border-slate-400/25 bg-space-850/75 hover:bg-space-800/90 hover:border-slate-300/38 active:translate-y-[1px] text-sm font-medium text-ink-primary flex items-center justify-center gap-2 transition-[background-color,border-color,transform] duration-150 disabled:opacity-40 disabled:hover:border-slate-400/25"
                >
                  <RotateCcw
                    className="w-4 h-4 shrink-0 transition-transform duration-200 group-enabled:group-hover:-rotate-45"
                    aria-hidden="true"
                  />
                  <span>Reset</span>
                </button>
              </div>
            </motion.div>
          </div>
        </main>

        {/* Bottom Celestial Selector + Telemetry Baseline */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.42, delay: reducedMotion ? 0 : 0.14, ease: EASE_OBSERVATORY }}
          className="space-y-3 pt-1"
        >
          <PlanetSelector
            selected={settings.planetType}
            onSelect={handlePlanetSelect}
          />
          <TelemetryHUD
            planetType={settings.planetType}
            state={timerState}
            progressPercent={progressPercent}
            completedCycles={completedCycles}
          />
        </motion.div>
      </div>

      {/* Environment & Audio Calibration Popover */}
      <SpaceControlPanel
        isOpen={isSpaceControlOpen}
        onClose={handleCloseSpaceControl}
        accent={accent}
        isSoundOn={isSoundOn}
        onToggleSound={handleToggleSound}
        soundVolume={visuals.soundVolume}
        onChangeVolume={handleChangeVolume}
        isSparklesOn={visuals.sparklesEnabled}
        onToggleSparkles={() =>
          updateVisuals({ sparklesEnabled: !visuals.sparklesEnabled })
        }
        isShootingStarsOn={visuals.shootingStarsEnabled}
        onToggleShootingStars={() =>
          updateVisuals({ shootingStarsEnabled: !visuals.shootingStarsEnabled })
        }
      />

      {/* Session Configuration Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        timerState={timerState}
        onClose={handleCloseSettings}
        onUpdateDuration={handleDurationChange}
        onUpdatePlanetType={handlePlanetSelect}
      />
    </div>
  )
}

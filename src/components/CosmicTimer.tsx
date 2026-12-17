import { useState, useEffect, useMemo, useRef, useCallback } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { Play, Pause, RotateCcw, Settings, Sliders, Volume2, VolumeX } from "lucide-react"
import {
  CELESTIAL_BODIES,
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
  const bodyIndex = useMemo(
    () =>
      String(
        Math.max(
          1,
          CELESTIAL_BODIES.findIndex((item) => item.type === settings.planetType) + 1,
        ),
      ).padStart(2, "0"),
    [settings.planetType],
  )
  const accent = body.accent
  const missionCopy = MISSION_STATE_COPY[timerState]

  useEffect(() => {
    document.documentElement.style.setProperty("--nebula-accent", accent)
  }, [accent])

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

  useEffect(() => {
    return () => {
      spaceAudio.stop()
    }
  }, [])

  const triggerOrbitalPulse = useCallback(() => {
    setLaunchPulseKey((k) => k + 1)
  }, [])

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

      {/* Main Observatory Layout & Desktop Full-Stage 3D Canvas */}
      <div className="w-full flex-1 flex flex-col justify-between px-4 sm:px-6 lg:px-10 xl:px-14 py-3 lg:py-4 gap-2.5 sm:gap-3 lg:gap-4 pointer-events-none">
        {/* Top Navigation */}
        <motion.header
          initial={reducedMotion ? false : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.36, delay: reducedMotion ? 0 : 0.04, ease: EASE_OBSERVATORY }}
          className="relative z-20 flex items-center justify-between gap-3 pointer-events-none"
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 pointer-events-auto">
            <div className="flex items-center gap-2.5 shrink-0">
              <svg
                aria-hidden="true"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                className="shrink-0"
              >
                <path
                  d="M19.2 7.8A8.5 8.5 0 1 1 15.8 4.6"
                  stroke="#E2E8F0"
                  strokeOpacity="0.62"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <path
                  d="M8.5 9.5H15.5M12 9.5V16.5"
                  stroke="#F1F5F9"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
                <circle
                  cx="18.2"
                  cy="5.8"
                  r="2.1"
                  fill={accent}
                  style={{ transition: "fill 0.4s ease" }}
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
              className="flex items-center gap-1.5 sm:gap-2 min-w-0"
              aria-live="polite"
            >
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full shrink-0 transition-colors duration-300"
                style={{ backgroundColor: statusIndicatorColor }}
              />
              <span className="text-[11px] sm:text-xs font-medium text-ink-secondary whitespace-nowrap">
                <span className="sm:hidden">{missionCopy.status}</span>
                <span className="hidden sm:inline">
                  {missionCopy.title} ({missionCopy.status})
                </span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0 pointer-events-auto">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={isSoundOn}
              aria-label={isSoundOn ? "Mute ambient space sound" : "Enable ambient space sound"}
              title={isSoundOn ? "Mute ambient sound" : "Enable ambient sound"}
              className="min-w-[44px] min-h-[44px] px-2.5 sm:px-3 rounded-lg border border-transparent hover:border-slate-400/20 hover:bg-white/[0.06] active:translate-y-[0.5px] text-ink-secondary hover:text-ink-primary flex items-center justify-center gap-2 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150"
              style={{
                backgroundColor: isSoundOn ? `${accent}14` : "transparent",
                borderColor: isSoundOn ? `${accent}40` : undefined,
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
              className="min-w-[44px] min-h-[44px] px-2.5 sm:px-3 rounded-lg border border-transparent hover:border-slate-400/20 hover:bg-white/[0.06] active:translate-y-[0.5px] text-ink-secondary hover:text-ink-primary flex items-center justify-center gap-2 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150"
              style={{
                backgroundColor: isSpaceControlOpen ? `${accent}14` : "transparent",
                borderColor: isSpaceControlOpen ? `${accent}40` : undefined,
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
              className="min-w-[44px] min-h-[44px] px-2.5 sm:px-3 rounded-lg border border-transparent hover:border-slate-400/20 hover:bg-white/[0.06] active:translate-y-[0.5px] text-ink-secondary hover:text-ink-primary flex items-center justify-center gap-2 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150"
              style={{
                backgroundColor: isSettingsOpen ? `${accent}14` : "transparent",
                borderColor: isSettingsOpen ? `${accent}40` : undefined,
              }}
            >
              <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Configure</span>
            </button>
          </div>
        </motion.header>

        {/* Expansive Planetary Stage: stacked cleanly below header on mobile/tablet, full-bleed right backdrop on desktop */}
        <CosmicStar
          state={timerState}
          starType={settings.planetType}
          progressPercent={progressPercent}
          launchPulseKey={launchPulseKey}
        />

        {/* Purposeful directional horizon scrims separating the monumental background planet from readable foreground typography */}
        <div
          aria-hidden="true"
          className="hidden lg:block fixed inset-0 z-[5] pointer-events-none"
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, rgba(6, 9, 19, 0.90) 0%, rgba(6, 9, 19, 0.72) 34%, rgba(6, 9, 19, 0.16) 58%, transparent 78%)",
            }}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-52"
            style={{
              background:
                "linear-gradient(0deg, rgba(6, 9, 19, 0.92) 0%, rgba(6, 9, 19, 0.62) 54%, transparent 100%)",
            }}
          />
          <div
            className="absolute inset-x-0 top-0 h-24"
            style={{
              background:
                "linear-gradient(180deg, rgba(6, 9, 19, 0.72) 0%, transparent 100%)",
            }}
          />
        </div>

        {/* Main Content: Deliberate Mobile Cockpit, 2-Col Tablet Deck, Desktop Left Observatory Console */}
        <main className="relative z-10 flex-1 flex flex-col justify-start sm:justify-center lg:flex-row lg:items-center lg:justify-between pointer-events-none">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.42, delay: reducedMotion ? 0 : 0.1, ease: EASE_OBSERVATORY }}
            className="pointer-events-auto relative z-10 w-full -mt-4 sm:mt-0 lg:w-[445px] xl:w-[485px] grid grid-cols-1 sm:grid-cols-12 lg:grid-cols-1 gap-3.5 sm:gap-8 lg:gap-0 items-end lg:items-start text-left shrink-0"
          >
            {/* Planet Identity Block */}
            <div className="sm:col-span-6 lg:col-span-1 w-full lg:min-h-[144px] flex flex-col justify-end">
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
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="font-mono text-xs font-medium tabular-nums shrink-0 transition-colors duration-300"
                        style={{ color: accent }}
                      >
                        {bodyIndex}
                      </span>
                      <span
                        aria-hidden="true"
                        className="w-3.5 h-px bg-slate-400/35 shrink-0"
                      />
                      <p className="font-mono text-[11px] lg:text-xs uppercase tracking-wider lg:tracking-widest text-ink-secondary truncate">
                        {body.designation}
                        <span className="hidden sm:inline"> · {body.classification}</span>
                      </p>
                    </div>
                    <span className="sm:hidden font-mono text-[11px] text-ink-muted tabular-nums shrink-0">
                      {body.telemetry.orbitalVelocity}
                    </span>
                  </div>

                  <h1 className="font-display text-[clamp(1.95rem,7.5vw,2.6rem)] sm:text-[clamp(2.25rem,4.5vw,3.35rem)] font-semibold tracking-tight leading-[1.06] text-ink-primary mt-1.5">
                    {body.name}
                  </h1>

                  <p className="text-xs sm:text-[15px] text-ink-secondary leading-relaxed mt-1.5 sm:mt-2 max-w-[38ch]">
                    {body.description}
                  </p>
                </motion.div>
              </AnimatePresence>

              <p className="hidden sm:block lg:hidden mt-3 text-[11px] text-ink-muted">
                Drag planet above to inspect surface · Double-click to recenter
              </p>
            </div>

            {/* Countdown, Orbital Rail & Tactile Controls Block */}
            <div className="sm:col-span-6 lg:col-span-1 w-full lg:mt-6">
              <div className="flex items-baseline justify-between gap-4 lg:block">
                <div
                  aria-live="off"
                  className="font-display text-[clamp(3.1rem,13vw,4.25rem)] sm:text-[clamp(3.4rem,6.5vw,5.4rem)] font-semibold tabular-nums tracking-tight leading-none text-ink-primary"
                >
                  {formatTime(timeLeft)}
                </div>

                <div className="lg:mt-3 flex flex-col items-end lg:flex-row lg:items-center gap-0.5 lg:gap-2.5 text-xs text-ink-secondary shrink-0">
                  <span
                    className="inline-flex items-center gap-1.5 font-medium transition-colors duration-300"
                    style={{ color: accent }}
                  >
                    <span
                      aria-hidden="true"
                      className="hidden sm:inline-block lg:hidden w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: statusIndicatorColor }}
                    />
                    {missionCopy.title}
                  </span>
                  <span aria-hidden="true" className="hidden lg:inline">
                    ·
                  </span>
                  <span className="font-mono text-[11px] sm:text-xs tabular-nums">
                    {settings.duration} min target ({Math.round(progressPercent)}%)
                  </span>
                </div>
              </div>

              {/* Calibrated Orbital Trajectory Rail */}
              <div
                aria-hidden="true"
                className="relative mt-3 w-full lg:max-w-sm h-[3px] rounded-full bg-slate-400/18"
              >
                <span className="absolute left-1/4 top-0 bottom-0 w-px bg-space-950/75" />
                <span className="absolute left-1/2 top-0 bottom-0 w-px bg-space-950/75" />
                <span className="absolute left-3/4 top-0 bottom-0 w-px bg-space-950/75" />
                <div
                  className="h-full rounded-full transition-[width,background-color] duration-300 ease-out"
                  style={{
                    width: `${progressPercent}%`,
                    backgroundColor: accent,
                  }}
                />
                {progressPercent > 0 && progressPercent < 100 && (
                  <span
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 h-2 rounded-full transition-[left,background-color] duration-300 ease-out"
                    style={{
                      left: `${progressPercent}%`,
                      backgroundColor: accent,
                    }}
                  />
                )}
              </div>

              {/* Unified Segmented Duration Selector */}
              <div
                className="mt-3.5 sm:mt-5 w-full lg:max-w-sm rounded-lg border border-slate-400/16 bg-space-900/75 p-1 grid grid-cols-4 gap-1"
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
                      className="min-h-[44px] rounded-md text-xs font-medium transition-[background-color,color,transform] duration-150 ease-out hover:text-ink-primary active:translate-y-[0.5px] disabled:opacity-45"
                      style={{
                        backgroundColor: selected ? `${accent}24` : "transparent",
                        color: selected ? accent : "#CBD5E1",
                      }}
                    >
                      {preset.label}
                    </button>
                  )
                })}
              </div>

              {/* Primary Timer Controls */}
              <div className="mt-3 sm:mt-4 w-full lg:max-w-sm flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleStartOrToggle}
                  className="flex-1 min-h-[48px] px-5 rounded-lg text-sm font-semibold flex items-center justify-center gap-2.5 transition-[background-color,filter,transform,box-shadow] duration-200 ease-out hover:brightness-106 active:translate-y-[1px]"
                  style={{
                    backgroundColor: accent,
                    color: "#060913",
                    boxShadow: `0 6px 20px ${accent}24`,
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
                  className="group min-h-[48px] min-w-[48px] px-4 rounded-lg border border-slate-400/22 bg-space-850/75 hover:bg-space-800/95 hover:border-slate-300/38 active:translate-y-[1px] text-sm font-medium text-ink-primary flex items-center justify-center gap-2 transition-[background-color,border-color,transform] duration-150 disabled:opacity-40 disabled:hover:border-slate-400/22"
                >
                  <RotateCcw
                    className="w-4 h-4 shrink-0 transition-transform duration-200 group-enabled:group-hover:-rotate-45"
                    aria-hidden="true"
                  />
                  <span>Reset</span>
                </button>
              </div>

              <p className="hidden lg:block mt-3.5 text-xs text-ink-muted tracking-wide">
                Drag planet to inspect surface · Double-click to recenter axis
              </p>
            </div>
          </motion.div>
        </main>

        {/* Bottom Celestial Selector + Telemetry Baseline */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.42, delay: reducedMotion ? 0 : 0.14, ease: EASE_OBSERVATORY }}
          className="relative z-10 space-y-2.5 pt-1 pointer-events-auto"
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

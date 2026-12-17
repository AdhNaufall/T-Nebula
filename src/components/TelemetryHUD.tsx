import {
  CELESTIAL_MAP,
  MISSION_STATE_COPY,
  type CosmicState,
  type PlanetType,
} from "../data/planets"

interface TelemetryHUDProps {
  planetType: PlanetType
  state: CosmicState
  progressPercent: number
  completedCycles: number
}

export function TelemetryHUD({
  planetType,
  state,
  progressPercent,
  completedCycles,
}: TelemetryHUDProps) {
  const body = CELESTIAL_MAP[planetType]
  const mission = MISSION_STATE_COPY[state]
  const clamped = Math.max(0, Math.min(100, progressPercent))

  return (
    <footer className="w-full border-t border-slate-400/12 pt-2.5 sm:pt-3.5 mt-0.5 sm:mt-1">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-2.5 sm:gap-y-3 gap-x-5 sm:gap-x-6 text-left">
        <div className="flex flex-col gap-1 min-w-0">
          <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
            Mission State
          </span>
          <span className="text-xs sm:text-sm font-medium text-ink-primary truncate">
            <span
              className="transition-colors duration-300"
              style={{ color: body.accent }}
            >
              {mission.title}
            </span>
            {" · "}
            <span className="font-mono tabular-nums">{Math.round(clamped)}%</span>
            {completedCycles > 0 ? ` (${completedCycles} done)` : ""}
          </span>
          <div
            aria-hidden="true"
            className="h-0.5 w-full max-w-[160px] rounded-full bg-slate-400/15 overflow-hidden mt-0.5"
          >
            <div
              className="h-full rounded-full transition-[width,background-color] duration-300 ease-out"
              style={{
                width: `${clamped}%`,
                backgroundColor: body.accent,
              }}
            />
          </div>
        </div>

        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
            Orbital Velocity
          </span>
          <span className="font-mono text-xs sm:text-sm text-ink-primary truncate tabular-nums">
            {body.telemetry.orbitalVelocity}
          </span>
        </div>

        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
            Gravity &amp; Tilt
          </span>
          <span className="font-mono text-xs sm:text-sm text-ink-primary truncate tabular-nums">
            {body.telemetry.gravity} · {body.telemetry.axialTiltDeg}°
          </span>
        </div>

        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
            Atmosphere
          </span>
          <span className="text-xs sm:text-sm text-ink-primary truncate">
            {body.telemetry.atmosphere}
          </span>
        </div>
      </div>
    </footer>
  )
}

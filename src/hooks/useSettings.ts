import { useState, useCallback } from "react"
import type { PlanetType, StarType } from "../data/planets"

export type { PlanetType, StarType }

export interface Settings {
  duration: number // in minutes
  planetType: PlanetType
}

export interface VisualPreferences {
  sparklesEnabled: boolean
  shootingStarsEnabled: boolean
  soundVolume: number
}

const STORAGE_KEY = "t-nebula:preferences:v1"

const DEFAULT_SETTINGS: Settings = {
  duration: 25,
  planetType: "earth",
}

const DEFAULT_VISUALS: VisualPreferences = {
  sparklesEnabled: true,
  shootingStarsEnabled: true,
  soundVolume: 0.45,
}

const VALID_PLANETS = new Set<PlanetType>([
  "sun",
  "mercury",
  "venus",
  "earth",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
])

function readPersistedState(): { settings: Settings; visuals: VisualPreferences } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { settings: DEFAULT_SETTINGS, visuals: DEFAULT_VISUALS }
    const parsed = JSON.parse(raw) as Partial<Settings & VisualPreferences>
    const duration =
      typeof parsed.duration === "number" && parsed.duration >= 1 && parsed.duration <= 180
        ? Math.round(parsed.duration)
        : DEFAULT_SETTINGS.duration
    const planetType =
      typeof parsed.planetType === "string" && VALID_PLANETS.has(parsed.planetType as PlanetType)
        ? (parsed.planetType as PlanetType)
        : DEFAULT_SETTINGS.planetType

    return {
      settings: { duration, planetType },
      visuals: {
        sparklesEnabled:
          typeof parsed.sparklesEnabled === "boolean"
            ? parsed.sparklesEnabled
            : DEFAULT_VISUALS.sparklesEnabled,
        shootingStarsEnabled:
          typeof parsed.shootingStarsEnabled === "boolean"
            ? parsed.shootingStarsEnabled
            : DEFAULT_VISUALS.shootingStarsEnabled,
        soundVolume:
          typeof parsed.soundVolume === "number" &&
          parsed.soundVolume >= 0 &&
          parsed.soundVolume <= 1
            ? parsed.soundVolume
            : DEFAULT_VISUALS.soundVolume,
      },
    }
  } catch {
    return { settings: DEFAULT_SETTINGS, visuals: DEFAULT_VISUALS }
  }
}

function writePersistedState(settings: Settings, visuals: VisualPreferences) {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...settings, ...visuals }),
    )
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function useSettings() {
  const [initial] = useState(readPersistedState)
  const [settings, setSettings] = useState<Settings>(initial.settings)
  const [visuals, setVisuals] = useState<VisualPreferences>(initial.visuals)

  const updateDuration = useCallback((duration: number) => {
    const clamped = Math.max(1, Math.min(180, Math.round(duration)))
    setSettings((prev) => {
      const next = { ...prev, duration: clamped }
      writePersistedState(next, visuals)
      return next
    })
  }, [visuals])

  const updatePlanetType = useCallback((planetType: PlanetType) => {
    setSettings((prev) => {
      const next = { ...prev, planetType }
      writePersistedState(next, visuals)
      return next
    })
  }, [visuals])

  const updateVisuals = useCallback(
    (patch: Partial<VisualPreferences>) => {
      setVisuals((prev) => {
        const next = { ...prev, ...patch }
        writePersistedState(settings, next)
        return next
      })
    },
    [settings],
  )

  return {
    settings,
    visuals,
    updateDuration,
    updatePlanetType,
    updateVisuals,
  }
}

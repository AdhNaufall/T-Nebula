export type PlanetType =
  | "sun"
  | "mercury"
  | "venus"
  | "earth"
  | "mars"
  | "jupiter"
  | "saturn"
  | "uranus"
  | "neptune"

export type StarType = PlanetType

export type CosmicState = "idle" | "running" | "paused" | "success"

export interface PlanetTelemetry {
  gravity: string
  atmosphere: string
  orbitalVelocity: string
  axialTiltDeg: number
  dayLength: string
}

export interface CelestialBody {
  type: PlanetType
  name: string
  designation: string
  classification: string
  description: string
  accent: string
  atmosphereColor: string
  swatchCore: string
  swatchSecondary: string
  texturePath?: string
  cloudTexturePath?: string
  telemetry: PlanetTelemetry
}

export const CELESTIAL_BODIES: CelestialBody[] = [
  {
    type: "sun",
    name: "Sun",
    designation: "SOL-00",
    classification: "G2V Main-Sequence Star",
    description:
      "Radiant hydrogen plasma furnace at the heart of the solar system. Built for high-output deep focus.",
    accent: "#FF7A33",
    atmosphereColor: "#FF8C3B",
    swatchCore: "#FFB347",
    swatchSecondary: "#D9480F",
    telemetry: {
      gravity: "27.90 g",
      atmosphere: "5,778 K photosphere",
      orbitalVelocity: "220.0 km/s",
      axialTiltDeg: 7.25,
      dayLength: "25.4 d",
    },
  },
  {
    type: "mercury",
    name: "Mercury",
    designation: "SOL-I",
    classification: "Terrestrial Planet",
    description:
      "Cratered silicate crust with virtually no atmosphere. Crisp, stripped-back clarity for quiet work.",
    accent: "#C8C2BA",
    atmosphereColor: "#9E978E",
    swatchCore: "#ABA49B",
    swatchSecondary: "#5A5550",
    texturePath: "/textures/mercurymap.jpg",
    telemetry: {
      gravity: "0.38 g",
      atmosphere: "Trace exosphere",
      orbitalVelocity: "47.36 km/s",
      axialTiltDeg: 0.03,
      dayLength: "58.6 d",
    },
  },
  {
    type: "venus",
    name: "Venus",
    designation: "SOL-II",
    classification: "Terrestrial Planet",
    description:
      "Wrapped in reflective golden sulfuric clouds and dense pressure. Steady, insulated concentration.",
    accent: "#F2BD5C",
    atmosphereColor: "#E8A948",
    swatchCore: "#ECC474",
    swatchSecondary: "#9E6B24",
    texturePath: "/textures/venusmap.jpg",
    telemetry: {
      gravity: "0.90 g",
      atmosphere: "92.0 bar, CO2 clouds",
      orbitalVelocity: "35.02 km/s",
      axialTiltDeg: 177.4,
      dayLength: "243 d (R)",
    },
  },
  {
    type: "earth",
    name: "Earth",
    designation: "SOL-III",
    classification: "Oceanic Terrestrial Planet",
    description:
      "Liquid oceans, shifting cloud decks, and a nitrogen-oxygen sky. Balanced cadence for sustained flow.",
    accent: "#5CE1E6",
    atmosphereColor: "#4DA6FF",
    swatchCore: "#3E8EDE",
    swatchSecondary: "#2F6B4F",
    texturePath: "/textures/earthmap1k.jpg",
    cloudTexturePath: "/textures/earthcloudmap.jpg",
    telemetry: {
      gravity: "1.00 g",
      atmosphere: "1.01 bar, N2 / O2",
      orbitalVelocity: "29.78 km/s",
      axialTiltDeg: 23.44,
      dayLength: "23h 56m",
    },
  },
  {
    type: "mars",
    name: "Mars",
    designation: "SOL-IV",
    classification: "Terrestrial Planet",
    description:
      "Iron-oxide plains, shield volcanoes, and thin rust haze. Sharp determination under a clear red sky.",
    accent: "#E8836B",
    atmosphereColor: "#D97554",
    swatchCore: "#C85A3F",
    swatchSecondary: "#7A301F",
    texturePath: "/textures/marsmap1k.jpg",
    telemetry: {
      gravity: "0.38 g",
      atmosphere: "0.006 bar, CO2 dust",
      orbitalVelocity: "24.07 km/s",
      axialTiltDeg: 25.19,
      dayLength: "24h 37m",
    },
  },
  {
    type: "jupiter",
    name: "Jupiter",
    designation: "SOL-V",
    classification: "Gas Giant",
    description:
      "Banded ammonia clouds and the Great Red Spot anticyclone. Commanding momentum for heavy sessions.",
    accent: "#E09858",
    atmosphereColor: "#D89B62",
    swatchCore: "#D4A373",
    swatchSecondary: "#8C5230",
    texturePath: "/textures/jupitermap.jpg",
    telemetry: {
      gravity: "2.53 g",
      atmosphere: "H2 / He cloud belts",
      orbitalVelocity: "13.07 km/s",
      axialTiltDeg: 3.13,
      dayLength: "9h 56m",
    },
  },
  {
    type: "saturn",
    name: "Saturn",
    designation: "SOL-VI",
    classification: "Ringed Gas Giant",
    description:
      "Oblate golden atmosphere encircled by crystalline water-ice rings. Patient structure for long arcs.",
    accent: "#E6C77A",
    atmosphereColor: "#DEC07C",
    swatchCore: "#DFC487",
    swatchSecondary: "#8D7344",
    texturePath: "/textures/saturnmap.jpg",
    telemetry: {
      gravity: "1.06 g",
      atmosphere: "H2 / He, ice rings",
      orbitalVelocity: "9.68 km/s",
      axialTiltDeg: 26.73,
      dayLength: "10h 42m",
    },
  },
  {
    type: "uranus",
    name: "Uranus",
    designation: "SOL-VII",
    classification: "Ice Giant",
    description:
      "Pale methane-cyan atmosphere rolling on a 98-degree axial tilt. Calm space for lateral problem solving.",
    accent: "#7CE4E8",
    atmosphereColor: "#6DD5DE",
    swatchCore: "#87D9E0",
    swatchSecondary: "#458894",
    texturePath: "/textures/uranusmap.jpg",
    telemetry: {
      gravity: "0.89 g",
      atmosphere: "H2 / He / CH4 haze",
      orbitalVelocity: "6.80 km/s",
      axialTiltDeg: 97.77,
      dayLength: "17h 14m (R)",
    },
  },
  {
    type: "neptune",
    name: "Neptune",
    designation: "SOL-VIII",
    classification: "Ice Giant",
    description:
      "Deep cobalt world swept by supersonic methane winds. Quiet isolation at the edge of the solar system.",
    accent: "#7498FF",
    atmosphereColor: "#4F7CFF",
    swatchCore: "#4970E0",
    swatchSecondary: "#1D3580",
    texturePath: "/textures/neptunemap.jpg",
    telemetry: {
      gravity: "1.14 g",
      atmosphere: "H2 / He / CH4 winds",
      orbitalVelocity: "5.43 km/s",
      axialTiltDeg: 28.32,
      dayLength: "16h 06m",
    },
  },
]

export const CELESTIAL_MAP: Record<PlanetType, CelestialBody> = Object.fromEntries(
  CELESTIAL_BODIES.map((body) => [body.type, body]),
) as Record<PlanetType, CelestialBody>

export interface DurationPreset {
  minutes: number
  label: string
}

export const DURATION_PRESETS: DurationPreset[] = [
  { minutes: 15, label: "15 min" },
  { minutes: 25, label: "25 min" },
  { minutes: 50, label: "50 min" },
  { minutes: 90, label: "90 min" },
]

export interface MissionStateCopy {
  title: string
  status: string
  summary: string
}

export const MISSION_STATE_COPY: Record<CosmicState, MissionStateCopy> = {
  idle: {
    title: "Orbital Hold",
    status: "Idle",
    summary: "Select a destination and duration to enter orbit.",
  },
  running: {
    title: "Deep Orbit",
    status: "Active",
    summary: "Focus orbit locked. Maintain steady trajectory.",
  },
  paused: {
    title: "Gravity Drift",
    status: "Paused",
    summary: "Orbital thrust suspended. Resume when ready.",
  },
  success: {
    title: "Aphelion Reached",
    status: "Complete",
    summary: "Focus cycle complete. Ready for your next orbit.",
  },
}

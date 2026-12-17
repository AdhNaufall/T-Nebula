import { useRef, useEffect, useState } from "react"
import * as THREE from "three"
import { CELESTIAL_MAP, type CosmicState, type PlanetType } from "../data/planets"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"
import { cosmicPointer, subscribeCosmicPointer } from "../lib/cosmicPointer"
import {
  attachEarthNightShader,
  attachSaturnBodyRingShadow,
  buildEarthDerivedMaps,
  buildEarthDetailCloudsMap,
  buildTerrainBumpMap,
  createAtmosphereMaterial,
  createSaturnRingMaterial,
  createSolarCoronaMaterial,
  createSunSurfaceMaterial,
  createSurfaceRimOverlayMaterial,
  generateCloudTexture,
  generateSaturnRingTexture,
  generateUranusRingTexture,
} from "../three/planetShaders"

export interface StageProjectionMetrics {
  centerX: number
  centerY: number
  sphereRadiusPx: number
  isDesktop: boolean
}

interface PlanetRendererProps {
  planetType: PlanetType
  state: CosmicState
  progressPercent?: number
  isDesktopStage: boolean
  onTexturesReady?: () => void
  onProjectionChange?: (metrics: StageProjectionMetrics) => void
}

interface PlanetSpan {
  spanX: number
  spanY: number
}

interface PlanetInstance {
  root: THREE.Group
  spinMesh: THREE.Object3D
  cloudMesh: THREE.Mesh | null
  ringMesh: THREE.Mesh | null
  sunMaterial: THREE.ShaderMaterial | null
  coronaMaterial: THREE.ShaderMaterial | null
  atmosphereMaterials: THREE.ShaderMaterial[]
  sunDirUniforms: THREE.Vector3[]
  span: PlanetSpan
  spinSign: number
  dispose: () => void
}

const SUN_DIR_START = new THREE.Vector3(1.18, 0.58, 0.28).normalize()
const SUN_DIR_END = new THREE.Vector3(0.4, 0.68, 1.18).normalize()
const SUN_DIRECTION = SUN_DIR_START.clone().lerp(SUN_DIR_END, 0.14).normalize()

const PLANET_SPANS: Record<PlanetType, PlanetSpan> = {
  sun: { spanX: 1.28, spanY: 1.28 },
  mercury: { spanX: 1.07, spanY: 1.07 },
  venus: { spanX: 1.12, spanY: 1.12 },
  earth: { spanX: 1.11, spanY: 1.11 },
  mars: { spanX: 1.09, spanY: 1.09 },
  jupiter: { spanX: 1.1, spanY: 1.05 },
  saturn: { spanX: 2.26, spanY: 1.26 },
  uranus: { spanX: 1.12, spanY: 1.58 },
  neptune: { spanX: 1.11, spanY: 1.11 },
}

function createPlanetInstance(
  planetType: PlanetType,
  textureCache: Map<string, THREE.Texture>,
  loader: THREE.TextureLoader,
  maxAnisotropy: number,
  initialSunDir: THREE.Vector3,
  onInitialReady?: () => void,
): PlanetInstance {
  const body = CELESTIAL_MAP[planetType]
  const root = new THREE.Group()
  const axialPivot = new THREE.Group()
  root.add(axialPivot)

  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []
  const ownedTextures: THREE.Texture[] = []
  const atmosphereMaterials: THREE.ShaderMaterial[] = []
  const sunDirUniforms: THREE.Vector3[] = []

  let disposed = false
  let cloudMesh: THREE.Mesh | null = null
  let ringMesh: THREE.Mesh | null = null
  let sunMaterial: THREE.ShaderMaterial | null = null
  let coronaMaterial: THREE.ShaderMaterial | null = null

  const sphereGeo = new THREE.SphereGeometry(1, 96, 96)
  geometries.push(sphereGeo)

  const getCachedTexture = (
    url: string,
    colorSpace: THREE.ColorSpace,
    onLoaded?: (tex: THREE.Texture) => void,
  ): THREE.Texture => {
    const existing = textureCache.get(url)
    if (existing) {
      if (existing.image && onLoaded) {
        onLoaded(existing)
      }
      return existing
    }
    const tex = loader.load(url, (loaded) => {
      if (disposed) return
      loaded.colorSpace = colorSpace
      loaded.anisotropy = maxAnisotropy
      loaded.needsUpdate = true
      onLoaded?.(loaded)
    })
    tex.colorSpace = colorSpace
    tex.anisotropy = maxAnisotropy
    textureCache.set(url, tex)
    return tex
  }

  let spinMesh: THREE.Object3D
  const tiltRad = (body.telemetry.axialTiltDeg * Math.PI) / 180

  if (planetType === "sun") {
    sunMaterial = createSunSurfaceMaterial()
    materials.push(sunMaterial)
    const sunSphere = new THREE.Mesh(sphereGeo, sunMaterial)
    axialPivot.add(sunSphere)
    spinMesh = sunSphere
    onInitialReady?.()

    const coronaGeo = new THREE.SphereGeometry(1.27, 64, 64)
    geometries.push(coronaGeo)
    coronaMaterial = createSolarCoronaMaterial()
    materials.push(coronaMaterial)
    const coronaMesh = new THREE.Mesh(coronaGeo, coronaMaterial)
    root.add(coronaMesh)

    // Soft wide solar halo extending gently into surrounding space
    const outerCoronaGeo = new THREE.SphereGeometry(1.44, 48, 48)
    geometries.push(outerCoronaGeo)
    const outerCoronaMat = createAtmosphereMaterial({
      color: "#FF7B24",
      sunDir: new THREE.Vector3(0, 0, 1),
      power: 4.4,
      intensity: 0.3,
      dayBias: 1.0,
    })
    materials.push(outerCoronaMat)
    atmosphereMaterials.push(outerCoronaMat)
    root.add(new THREE.Mesh(outerCoronaGeo, outerCoronaMat))

    axialPivot.rotation.z = tiltRad
  } else {
    let mainMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial

    if (planetType === "earth") {
      const earthMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.78,
        metalness: 0.03,
        clearcoat: 0.04,
        clearcoatRoughness: 0.65,
      })

      getCachedTexture(
        body.texturePath!,
        THREE.SRGBColorSpace,
        (tex) => {
          if (disposed) return
          earthMat.map = tex
          const img = tex.image as HTMLImageElement | undefined
          if (img && img.width > 0) {
            const derived = buildEarthDerivedMaps(img)
            ownedTextures.push(
              derived.roughnessMap,
              derived.bumpMap,
              derived.nightLightsMap,
            )
            earthMat.roughnessMap = derived.roughnessMap
            earthMat.bumpMap = derived.bumpMap
            earthMat.bumpScale = 0.02
            attachEarthNightShader(earthMat, derived.nightLightsMap, initialSunDir)
            if (earthMat.userData.sunDirUniform?.value) {
              sunDirUniforms.push(earthMat.userData.sunDirUniform.value)
            }
          }
          earthMat.needsUpdate = true
          onInitialReady?.()
        },
      )
      mainMat = earthMat
    } else if (planetType === "mercury" || planetType === "mars") {
      const rockyMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(body.swatchCore),
        roughness: 0.92,
        metalness: 0.04,
      })
      getCachedTexture(
        body.texturePath!,
        THREE.SRGBColorSpace,
        (tex) => {
          if (disposed) return
          rockyMat.map = tex
          rockyMat.color.setHex(0xffffff)
          const img = tex.image as HTMLImageElement | undefined
          if (img && img.width > 0) {
            const bump = buildTerrainBumpMap(img, planetType === "mercury" ? 1.68 : 1.48)
            ownedTextures.push(bump)
            rockyMat.bumpMap = bump
            rockyMat.bumpScale = planetType === "mercury" ? 0.038 : 0.04
          }
          rockyMat.needsUpdate = true
          onInitialReady?.()
        },
      )
      mainMat = rockyMat
    } else {
      const planetMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(body.swatchCore),
        roughness: planetType === "venus" ? 0.76 : 0.66,
        metalness: 0.03,
      })
      if (body.texturePath) {
        getCachedTexture(body.texturePath, THREE.SRGBColorSpace, (tex) => {
          if (disposed) return
          planetMat.map = tex
          planetMat.color.setHex(0xffffff)
          planetMat.needsUpdate = true
          onInitialReady?.()
        })
      } else {
        onInitialReady?.()
      }
      if (planetType === "saturn") {
        attachSaturnBodyRingShadow(
          planetMat,
          initialSunDir,
          new THREE.Vector3(0, 1, 0),
          1.25,
          2.38,
        )
        if (planetMat.userData.sunDirWorldUniform?.value) {
          sunDirUniforms.push(planetMat.userData.sunDirWorldUniform.value)
        }
      }
      mainMat = planetMat
    }

    materials.push(mainMat)
    const sphereMesh = new THREE.Mesh(sphereGeo, mainMat)

    // Physical planetary oblateness for gas giants
    if (planetType === "jupiter") {
      sphereMesh.scale.set(1, 0.935, 1)
    } else if (planetType === "saturn") {
      sphereMesh.scale.set(1, 0.902, 1)
    } else if (planetType === "uranus") {
      sphereMesh.scale.set(1, 0.977, 1)
    }

    if (planetType === "earth") {
      sphereMesh.rotation.y = -1.65
    } else if (planetType === "jupiter") {
      sphereMesh.rotation.y = -0.95
    }

    axialPivot.add(sphereMesh)
    spinMesh = sphereMesh

    // Cloud layers with sharp micro-relief for Earth's large-scale horizon view
    if (planetType === "earth" && body.cloudTexturePath) {
      const cloudGeo = new THREE.SphereGeometry(1.015, 72, 72)
      geometries.push(cloudGeo)
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.8,
        roughness: 0.94,
        metalness: 0,
        depthWrite: false,
      })
      getCachedTexture(body.cloudTexturePath, THREE.NoColorSpace, (tex) => {
        if (disposed) return
        const img = tex.image as HTMLImageElement | undefined
        if (img && img.width > 0) {
          const hiResClouds = buildEarthDetailCloudsMap(img)
          ownedTextures.push(hiResClouds)
          cloudMat.alphaMap = hiResClouds
          cloudMat.bumpMap = hiResClouds
          cloudMat.bumpScale = 0.008
        } else {
          cloudMat.alphaMap = tex
        }
        cloudMat.needsUpdate = true
      })
      materials.push(cloudMat)
      cloudMesh = new THREE.Mesh(cloudGeo, cloudMat)
      axialPivot.add(cloudMesh)
    } else if (planetType === "venus") {
      const cloudGeo = new THREE.SphereGeometry(1.014, 64, 64)
      geometries.push(cloudGeo)
      const veilTex = generateCloudTexture("rgba(252, 224, 152, 1)", 0.36)
      ownedTextures.push(veilTex)
      const cloudMat = new THREE.MeshStandardMaterial({
        map: veilTex,
        transparent: true,
        opacity: 0.58,
        roughness: 0.8,
        depthWrite: false,
      })
      materials.push(cloudMat)
      cloudMesh = new THREE.Mesh(cloudGeo, cloudMat)
      axialPivot.add(cloudMesh)
    } else if (planetType === "neptune") {
      const cloudGeo = new THREE.SphereGeometry(1.012, 64, 64)
      geometries.push(cloudGeo)
      const cirrusTex = generateCloudTexture("rgba(186, 218, 255, 1)", 0.3)
      ownedTextures.push(cirrusTex)
      const cloudMat = new THREE.MeshStandardMaterial({
        map: cirrusTex,
        transparent: true,
        opacity: 0.5,
        roughness: 0.7,
        depthWrite: false,
      })
      materials.push(cloudMat)
      cloudMesh = new THREE.Mesh(cloudGeo, cloudMat)
      axialPivot.add(cloudMesh)
    }

    // Ring systems (aligned strictly in planet's equatorial plane inside axialPivot)
    if (planetType === "saturn") {
      const innerR = 1.25
      const outerR = 2.38
      const ringGeo = new THREE.RingGeometry(innerR, outerR, 192, 2)
      geometries.push(ringGeo)

      const ringTex = generateSaturnRingTexture()
      ownedTextures.push(ringTex)
      const ringMat = createSaturnRingMaterial(ringTex, initialSunDir, innerR, outerR)
      materials.push(ringMat)
      atmosphereMaterials.push(ringMat)
      if (ringMat.uniforms.uSunDir?.value) {
        sunDirUniforms.push(ringMat.uniforms.uSunDir.value)
      }

      ringMesh = new THREE.Mesh(ringGeo, ringMat)
      ringMesh.rotation.x = Math.PI / 2
      axialPivot.add(ringMesh)
    } else if (planetType === "uranus") {
      const innerR = 1.36
      const outerR = 1.62
      const ringGeo = new THREE.RingGeometry(innerR, outerR, 128, 1)
      const pos = ringGeo.attributes.position
      const uv = ringGeo.attributes.uv
      const v3 = new THREE.Vector3()
      for (let i = 0; i < pos.count; i++) {
        v3.fromBufferAttribute(pos, i)
        const r = Math.sqrt(v3.x * v3.x + v3.y * v3.y)
        uv.setXY(i, (r - innerR) / (outerR - innerR), 0.5)
      }
      uv.needsUpdate = true
      geometries.push(ringGeo)

      const ringTex = generateUranusRingTexture()
      ownedTextures.push(ringTex)
      const ringMat = new THREE.MeshBasicMaterial({
        map: ringTex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      })
      materials.push(ringMat)

      ringMesh = new THREE.Mesh(ringGeo, ringMat)
      ringMesh.rotation.x = Math.PI / 2
      axialPivot.add(ringMesh)
    }

    // Dual-layer atmospheric scattering (tight Rayleigh horizon + wide soft scatter aura)
    const atmoConfig: Record<
      Exclude<PlanetType, "sun">,
      {
        scale: number
        power: number
        intensity: number
        rimIntensity: number
        dayBias: number
        outerScale: number
        outerIntensity: number
      }
    > = {
      mercury: { scale: 1.03, power: 4.6, intensity: 0.12, rimIntensity: 0.1, dayBias: 0.08, outerScale: 1.1, outerIntensity: 0.05 },
      venus: { scale: 1.1, power: 3.1, intensity: 0.88, rimIntensity: 0.45, dayBias: 0.36, outerScale: 1.24, outerIntensity: 0.28 },
      earth: { scale: 1.092, power: 3.2, intensity: 0.92, rimIntensity: 0.46, dayBias: 0.22, outerScale: 1.22, outerIntensity: 0.26 },
      mars: { scale: 1.076, power: 3.5, intensity: 0.58, rimIntensity: 0.34, dayBias: 0.18, outerScale: 1.18, outerIntensity: 0.18 },
      jupiter: { scale: 1.072, power: 3.6, intensity: 0.52, rimIntensity: 0.28, dayBias: 0.26, outerScale: 1.19, outerIntensity: 0.18 },
      saturn: { scale: 1.07, power: 3.7, intensity: 0.48, rimIntensity: 0.24, dayBias: 0.26, outerScale: 1.18, outerIntensity: 0.16 },
      uranus: { scale: 1.084, power: 3.3, intensity: 0.72, rimIntensity: 0.36, dayBias: 0.32, outerScale: 1.2, outerIntensity: 0.22 },
      neptune: { scale: 1.098, power: 3.1, intensity: 0.92, rimIntensity: 0.48, dayBias: 0.28, outerScale: 1.23, outerIntensity: 0.28 },
    }
    const cfg = atmoConfig[planetType]

    const addSphereShell = (radius: number, mat: THREE.ShaderMaterial) => {
      const geo = new THREE.SphereGeometry(radius, 64, 64)
      geometries.push(geo)
      materials.push(mat)
      atmosphereMaterials.push(mat)
      if (mat.uniforms.uSunDir?.value) {
        sunDirUniforms.push(mat.uniforms.uSunDir.value)
      }
      const mesh = new THREE.Mesh(geo, mat)
      if (planetType === "jupiter") mesh.scale.set(1, 0.935, 1)
      if (planetType === "saturn") mesh.scale.set(1, 0.902, 1)
      if (planetType === "uranus") mesh.scale.set(1, 0.977, 1)
      axialPivot.add(mesh)
    }

    addSphereShell(
      cfg.scale,
      createAtmosphereMaterial({
        color: body.atmosphereColor,
        sunDir: initialSunDir,
        power: cfg.power,
        intensity: cfg.intensity,
        dayBias: cfg.dayBias,
      }),
    )

    addSphereShell(
      cfg.outerScale,
      createAtmosphereMaterial({
        color: body.atmosphereColor,
        sunDir: initialSunDir,
        power: 4.1,
        intensity: cfg.outerIntensity,
        dayBias: cfg.dayBias * 0.75,
      }),
    )

    addSphereShell(
      1.003,
      createSurfaceRimOverlayMaterial(
        body.atmosphereColor,
        initialSunDir,
        4.4,
        cfg.rimIntensity,
      ),
    )

    // Framing tilt per celestial body
    if (planetType === "saturn") {
      axialPivot.rotation.z = (-24 * Math.PI) / 180
      axialPivot.rotation.x = 0.36
    } else if (planetType === "uranus") {
      axialPivot.rotation.z = (78 * Math.PI) / 180
      axialPivot.rotation.y = 0.46
      axialPivot.rotation.x = 0.14
    } else {
      axialPivot.rotation.z = (Math.min(32, body.telemetry.axialTiltDeg) * Math.PI) / 180
      axialPivot.rotation.x = 0.1
    }
  }

  return {
    root,
    spinMesh,
    cloudMesh,
    ringMesh,
    sunMaterial,
    coronaMaterial,
    atmosphereMaterials,
    sunDirUniforms,
    span: PLANET_SPANS[planetType],
    spinSign: planetType === "venus" ? -1 : 1,
    dispose: () => {
      disposed = true
      for (const g of geometries) g.dispose()
      for (const m of materials) m.dispose()
      for (const t of ownedTextures) t.dispose()
    },
  }
}

function computeStageFraming(
  width: number,
  height: number,
  span: PlanetSpan,
  fovDeg: number,
  isDesktop: boolean,
): {
  baseDistance: number
  centerX: number
  centerY: number
  sphereRadiusPx: number
} {
  const halfFovRad = THREE.MathUtils.degToRad(fovDeg * 0.5)
  const tanHalf = Math.tan(halfFovRad)

  if (isDesktop && width >= 1024) {
    // Monumental right-horizon backdrop placement matching an immersive cosmic observatory
    let centerX = width * 0.705
    let centerY = height * 0.615
    let pxPerUnit = Math.min(height * 0.495, width * 0.345)

    // Tune backdrop horizon per large-silhouette celestial system to keep the left console uncluttered
    if (span.spanX >= 2.0) {
      // Saturn's wide ring plane sweeps across the right backdrop without intruding into the left timer
      centerX = width * 0.735
      centerY = height * 0.56
      pxPerUnit = Math.min(height * 0.345, width * 0.235)
    } else if (span.spanY >= 1.45) {
      // Uranus's near-vertical rings remain gracefully framed from upper sky down toward the lower horizon
      centerX = width * 0.715
      centerY = height * 0.575
      pxPerUnit = Math.min(height * 0.335, width * 0.26)
    } else if (span.spanX >= 1.25) {
      // Sun radiates across its full disc and corona, anchored slightly deeper right for crisp text contrast
      centerX = width * 0.735
      centerY = height * 0.595
      pxPerUnit = Math.min(height * 0.42, width * 0.305)
    }

    pxPerUnit = Math.max(40, pxPerUnit)
    const baseDistance = (height * 0.5) / (pxPerUnit * tanHalf)

    return {
      baseDistance,
      centerX,
      centerY,
      sphereRadiusPx: pxPerUnit,
    }
  }

  // Stacked mobile & tablet framing: centered across full viewport width
  const centerX = width * 0.5
  const centerY = height * 0.5
  const maxHalfW = width * 0.5 * 0.94
  const maxHalfH = height * 0.5 * 0.94
  const pxPerUnit = Math.max(40, Math.min(maxHalfW / span.spanX, maxHalfH / span.spanY))
  const baseDistance = (height * 0.5) / (pxPerUnit * tanHalf)

  return {
    baseDistance,
    centerX,
    centerY,
    sphereRadiusPx: pxPerUnit,
  }
}

export function PlanetRenderer({
  planetType,
  state,
  progressPercent = 0,
  isDesktopStage,
  onTexturesReady,
  onProjectionChange,
}: PlanetRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  const [webglUnavailable, setWebglUnavailable] = useState(false)
  const [contextLost, setContextLost] = useState(false)
  const [isCanvasReady, setIsCanvasReady] = useState(false)

  // Live reactive refs read inside requestAnimationFrame without recreating WebGLRenderer
  const stateRef = useRef<CosmicState>(state)
  const progressRef = useRef<number>(progressPercent)
  const planetTypeRef = useRef<PlanetType>(planetType)
  const isDesktopStageRef = useRef<boolean>(isDesktopStage)
  const reducedMotionRef = useRef<boolean>(reducedMotion)
  const swapPlanetFnRef = useRef<((next: PlanetType) => void) | null>(null)
  const syncFramingFnRef = useRef<(() => void) | null>(null)
  const onTexturesReadyRef = useRef(onTexturesReady)
  const onProjectionChangeRef = useRef(onProjectionChange)

  useEffect(() => {
    onTexturesReadyRef.current = onTexturesReady
  }, [onTexturesReady])

  useEffect(() => {
    onProjectionChangeRef.current = onProjectionChange
  }, [onProjectionChange])

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    progressRef.current = progressPercent
  }, [progressPercent])

  useEffect(() => {
    reducedMotionRef.current = reducedMotion
  }, [reducedMotion])

  useEffect(() => {
    isDesktopStageRef.current = isDesktopStage
    syncFramingFnRef.current?.()
  }, [isDesktopStage])

  useEffect(() => {
    if (planetTypeRef.current !== planetType) {
      planetTypeRef.current = planetType
      swapPlanetFnRef.current?.(planetType)
    }
  }, [planetType])

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      })
    } catch {
      setWebglUnavailable(true)
      return
    }

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100)

    // Lighting rig tuned for luminous upper-right crescent horizon and deep left terminator falloff
    const hemiLight = new THREE.HemisphereLight(0x6b8fd0, 0x040710, 0.16)
    const sunLight = new THREE.DirectionalLight(0xfff5e6, 3.12)
    sunLight.position.copy(SUN_DIRECTION).multiplyScalar(10)
    const rimFill = new THREE.DirectionalLight(0x5b84cf, 0.36)
    rimFill.position.set(-4.2, -1.2, -4.8)
    scene.add(hemiLight, sunLight, rimFill)

    const textureCache = new Map<string, THREE.Texture>()
    const loadingManager = new THREE.LoadingManager(() => {
      onTexturesReadyRef.current?.()
    })
    const loader = new THREE.TextureLoader(loadingManager)

    const unsubscribePointer = subscribeCosmicPointer()

    const liveSunDir = SUN_DIRECTION.clone()
    const targetSunDir = SUN_DIRECTION.clone()
    const markReady = () => {
      setIsCanvasReady(true)
    }

    let activeInstance = createPlanetInstance(
      planetTypeRef.current,
      textureCache,
      loader,
      maxAnisotropy,
      liveSunDir,
      markReady,
    )
    if (!reducedMotionRef.current) {
      activeInstance.root.scale.setScalar(0.94)
    }
    scene.add(activeInstance.root)

    let stageWidth = 1024
    let stageHeight = 768
    let framing = computeStageFraming(
      stageWidth,
      stageHeight,
      activeInstance.span,
      camera.fov,
      isDesktopStageRef.current,
    )

    const applyCameraProjection = (snapDistance = false) => {
      framing = computeStageFraming(
        stageWidth,
        stageHeight,
        activeInstance.span,
        camera.fov,
        isDesktopStageRef.current,
      )
      camera.aspect = stageWidth / stageHeight

      if (isDesktopStageRef.current && stageWidth >= 1024) {
        const offsetX = stageWidth * 0.5 - framing.centerX
        const offsetY = stageHeight * 0.5 - framing.centerY
        camera.setViewOffset(
          stageWidth,
          stageHeight,
          offsetX,
          offsetY,
          stageWidth,
          stageHeight,
        )
      } else {
        camera.clearViewOffset()
      }
      camera.updateProjectionMatrix()

      if (snapDistance) {
        currentDist = reducedMotionRef.current
          ? framing.baseDistance
          : framing.baseDistance * 1.08
        camera.position.set(0, 0, currentDist)
      }

      onProjectionChangeRef.current?.({
        centerX: framing.centerX,
        centerY: framing.centerY,
        sphereRadiusPx: framing.sphereRadiusPx,
        isDesktop: isDesktopStageRef.current && stageWidth >= 1024,
      })
    }

    let transitionProgress = reducedMotionRef.current ? 1 : 0
    let currentSpinSpeed = 0.08
    let currentDist = framing.baseDistance

    const syncSize = () => {
      const rect = container.getBoundingClientRect()
      stageWidth = Math.max(1, Math.floor(rect.width))
      stageHeight = Math.max(1, Math.floor(rect.height))
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(stageWidth, stageHeight, false)
      applyCameraProjection(false)
    }

    syncFramingFnRef.current = () => {
      applyCameraProjection(false)
    }

    syncSize()
    applyCameraProjection(true)

    const resizeObserver = new ResizeObserver(() => {
      syncSize()
    })
    resizeObserver.observe(container)

    // Pointer drag-to-inspect state kept strictly independent from cursor parallax
    let isDragging = false
    let prevX = 0
    let prevY = 0
    let dragRotX = 0
    let dragRotY = reducedMotionRef.current ? 0 : -0.2
    let velX = 0
    let velY = 0
    let parallaxCamX = 0
    let parallaxCamY = 0
    let parallaxRotX = 0
    let parallaxRotY = 0

    const isOverCelestialBody = (clientX: number, clientY: number): boolean => {
      const rect = canvas.getBoundingClientRect()
      const lx = clientX - rect.left
      const ly = clientY - rect.top
      const hitRadius = framing.sphereRadiusPx * Math.max(activeInstance.span.spanX, activeInstance.span.spanY) * 1.05
      return Math.hypot(lx - framing.centerX, ly - framing.centerY) <= hitRadius
    }

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true
      prevX = e.clientX
      prevY = e.clientY
      velX = 0
      velY = 0
      canvas.style.cursor = "grabbing"
      try {
        canvas.setPointerCapture(e.pointerId)
      } catch {
        // Ignore if pointer capture is unavailable
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - prevX
        const dy = e.clientY - prevY
        dragRotY += dx * 0.007
        dragRotX = THREE.MathUtils.clamp(dragRotX + dy * 0.005, -0.65, 0.65)
        velX = dx * 0.006
        velY = dy * 0.004
        prevX = e.clientX
        prevY = e.clientY
      } else {
        canvas.style.cursor = isOverCelestialBody(e.clientX, e.clientY) ? "grab" : "default"
      }
    }

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return
      isDragging = false
      canvas.style.cursor = isOverCelestialBody(e.clientX, e.clientY) ? "grab" : "default"
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId)
        }
      } catch {
        // Ignore
      }
    }

    const onDoubleClick = () => {
      velX = 0
      velY = 0
      dragRotX = 0
      dragRotY = 0
    }

    canvas.addEventListener("pointerdown", onPointerDown)
    canvas.addEventListener("pointermove", onPointerMove)
    canvas.addEventListener("pointerup", onPointerUp)
    canvas.addEventListener("pointercancel", onPointerUp)
    canvas.addEventListener("dblclick", onDoubleClick)

    // Swap planet cleanly without rebuilding WebGLRenderer
    swapPlanetFnRef.current = (nextType: PlanetType) => {
      scene.remove(activeInstance.root)
      activeInstance.dispose()

      activeInstance = createPlanetInstance(
        nextType,
        textureCache,
        loader,
        maxAnisotropy,
        liveSunDir,
      )
      activeInstance.root.scale.setScalar(reducedMotionRef.current ? 1 : 0.9)
      dragRotX = 0
      dragRotY = reducedMotionRef.current ? 0 : -0.28
      transitionProgress = reducedMotionRef.current ? 1 : 0
      velX = 0
      velY = 0
      scene.add(activeInstance.root)
      applyCameraProjection(false)
    }

    let isContextLost = false
    let animId = 0
    let lastTime = performance.now()
    let elapsed = 0

    const renderLoop = (now: number) => {
      if (document.hidden || isContextLost) {
        animId = 0
        return
      }

      animId = requestAnimationFrame(renderLoop)
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now
      const reduced = reducedMotionRef.current
      const currentState = stateRef.current

      if (!reduced) {
        elapsed += dt
      }

      // Smooth planet entry transition
      if (transitionProgress < 1) {
        transitionProgress = Math.min(1, transitionProgress + dt * 2.15)
        const eased = 1 - Math.pow(1 - transitionProgress, 3)
        const s = 0.9 + 0.1 * eased
        activeInstance.root.scale.setScalar(s)
        if (!isDragging) {
          dragRotY = THREE.MathUtils.lerp(dragRotY, 0, Math.min(1, dt * 5.2))
        }
      } else if (!reduced && currentState === "success") {
        const pulse = 1 + Math.sin(elapsed * 2.1) * 0.014
        activeInstance.root.scale.setScalar(pulse)
      } else {
        activeInstance.root.scale.setScalar(1)
      }

      // Target spin speed by state
      let targetSpin = 0.075
      if (currentState === "running") targetSpin = 0.24
      else if (currentState === "paused") targetSpin = 0.02
      else if (currentState === "success") targetSpin = 0.34

      currentSpinSpeed = THREE.MathUtils.lerp(currentSpinSpeed, targetSpin, Math.min(1, dt * 3.5))

      if (!reduced) {
        activeInstance.spinMesh.rotation.y +=
          currentSpinSpeed * dt * activeInstance.spinSign

        if (activeInstance.cloudMesh) {
          activeInstance.cloudMesh.rotation.y +=
            currentSpinSpeed * 1.18 * dt * activeInstance.spinSign
        }

        if (activeInstance.ringMesh) {
          activeInstance.ringMesh.rotation.z += currentSpinSpeed * 0.12 * dt
        }

        // Gentle orbital levitation
        activeInstance.root.position.y = Math.sin(elapsed * 0.85) * 0.02

        // Drag inertia and soft vertical orientation recovery
        if (!isDragging) {
          dragRotY += velX
          dragRotX = THREE.MathUtils.clamp(dragRotX + velY, -0.65, 0.65)
          velX *= Math.pow(0.06, dt)
          velY *= Math.pow(0.06, dt)
          dragRotX = THREE.MathUtils.lerp(dragRotX, 0, Math.min(1, dt * 0.9))
        }

        // Refined cursor-driven camera parallax & subtle viewing-angle inclination
        const pointerActive = cosmicPointer.inside && !cosmicPointer.isCoarse
        const targetNx = pointerActive ? cosmicPointer.normX : 0
        const targetNy = pointerActive ? cosmicPointer.normY : 0
        const parallaxDamp = Math.min(1, dt * (pointerActive ? 3.2 : 2.2))

        parallaxCamX = THREE.MathUtils.lerp(parallaxCamX, targetNx * 0.085, parallaxDamp)
        parallaxCamY = THREE.MathUtils.lerp(parallaxCamY, -targetNy * 0.06, parallaxDamp)

        const rotScale = isDragging ? 0 : 1
        parallaxRotY = THREE.MathUtils.lerp(
          parallaxRotY,
          targetNx * 0.1 * rotScale,
          parallaxDamp,
        )
        parallaxRotX = THREE.MathUtils.lerp(
          parallaxRotX,
          targetNy * 0.065 * rotScale,
          parallaxDamp,
        )
      } else {
        parallaxCamX = 0
        parallaxCamY = 0
        parallaxRotX = 0
        parallaxRotY = 0
      }

      activeInstance.root.rotation.set(
        THREE.MathUtils.clamp(dragRotX + parallaxRotX, -0.72, 0.72),
        dragRotY + parallaxRotY,
        0,
      )

      // Update shaders
      if (activeInstance.sunMaterial) {
        activeInstance.sunMaterial.uniforms.uTime.value = elapsed
        activeInstance.sunMaterial.uniforms.uBloomBoost.value =
          currentState === "success" ? 1.14 : currentState === "running" ? 1.05 : 1.0
      }
      if (activeInstance.coronaMaterial) {
        activeInstance.coronaMaterial.uniforms.uTime.value = elapsed
        activeInstance.coronaMaterial.uniforms.uIntensity.value =
          currentState === "success" ? 1.25 : currentState === "running" ? 1.08 : 0.92
      }

      // Dynamic solar terminator progression driven cleanly by focus progress (0% -> 100%)
      const progressRatio = Math.max(0, Math.min(1, progressRef.current / 100))
      const solarFraction =
        currentState === "idle"
          ? 0.14
          : currentState === "success"
            ? 1.0
            : 0.06 + 0.94 * progressRatio

      targetSunDir.copy(SUN_DIR_START).lerp(SUN_DIR_END, solarFraction).normalize()
      liveSunDir.lerp(targetSunDir, reduced ? 1 : Math.min(1, dt * 2.6)).normalize()
      sunLight.position.copy(liveSunDir).multiplyScalar(10)
      rimFill.position.set(-liveSunDir.x * 4.5, -1.2, -liveSunDir.z * 4.8)
      for (let i = 0; i < activeInstance.sunDirUniforms.length; i++) {
        activeInstance.sunDirUniforms[i].copy(liveSunDir)
      }

      // Camera distance per planet & focus state
      let zoomMult = 1.0
      if (currentState === "running") zoomMult = 0.97
      else if (currentState === "success") zoomMult = 1.04
      const targetDist = framing.baseDistance * zoomMult
      currentDist = THREE.MathUtils.lerp(
        currentDist,
        targetDist,
        reduced ? 1 : Math.min(1, dt * 3.8),
      )

      camera.position.set(parallaxCamX, parallaxCamY, currentDist)
      camera.lookAt(0, 0, 0)

      renderer.render(scene, camera)
    }

    const startLoop = () => {
      if (animId !== 0 || document.hidden || isContextLost) return
      lastTime = performance.now()
      animId = requestAnimationFrame(renderLoop)
    }

    const stopLoop = () => {
      if (animId !== 0) {
        cancelAnimationFrame(animId)
        animId = 0
      }
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop()
      } else {
        startLoop()
      }
    }

    const onContextLost = (e: Event) => {
      e.preventDefault()
      isContextLost = true
      setContextLost(true)
      stopLoop()
    }

    const onContextRestored = () => {
      isContextLost = false
      setContextLost(false)
      startLoop()
    }

    document.addEventListener("visibilitychange", onVisibilityChange)
    canvas.addEventListener("webglcontextlost", onContextLost)
    canvas.addEventListener("webglcontextrestored", onContextRestored)

    startLoop()

    return () => {
      stopLoop()
      unsubscribePointer()
      swapPlanetFnRef.current = null
      syncFramingFnRef.current = null
      resizeObserver.disconnect()
      document.removeEventListener("visibilitychange", onVisibilityChange)
      canvas.removeEventListener("webglcontextlost", onContextLost)
      canvas.removeEventListener("webglcontextrestored", onContextRestored)
      canvas.removeEventListener("pointerdown", onPointerDown)
      canvas.removeEventListener("pointermove", onPointerMove)
      canvas.removeEventListener("pointerup", onPointerUp)
      canvas.removeEventListener("pointercancel", onPointerUp)
      canvas.removeEventListener("dblclick", onDoubleClick)

      scene.remove(activeInstance.root)
      activeInstance.dispose()
      for (const tex of textureCache.values()) {
        tex.dispose()
      }
      textureCache.clear()
      renderer.dispose()
    }
  }, [])

  const body = CELESTIAL_MAP[planetType]

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full select-none"
    >
      {webglUnavailable || contextLost ? (
        <div
          className="w-full h-full flex items-center justify-center"
          role="img"
          aria-label={`${body.name} celestial view`}
        >
          <div
            className="relative w-[min(65%,360px)] aspect-square rounded-full"
            style={{
              background: `radial-gradient(circle at 35% 32%, ${body.swatchCore} 0%, ${body.swatchSecondary} 58%, #070B16 100%)`,
              boxShadow: `0 0 80px ${body.accent}28`,
            }}
          />
          <span className="sr-only">{body.name} fallback visualization</span>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          aria-label={`Interactive 3D view of ${body.name}. Drag to rotate or double-click to recenter.`}
          className={`w-full h-full block touch-none transition-opacity duration-500 ease-out ${
            isCanvasReady ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  )
}

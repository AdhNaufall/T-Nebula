import { useRef, useEffect, useState } from "react"
import * as THREE from "three"
import { CELESTIAL_MAP, type CosmicState, type PlanetType } from "../data/planets"
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion"
import { cosmicPointer, subscribeCosmicPointer } from "../lib/cosmicPointer"
import {
  attachEarthNightShader,
  attachSaturnBodyRingShadow,
  buildEarthDerivedMaps,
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

interface PlanetRendererProps {
  planetType: PlanetType
  state: CosmicState
  onTexturesReady?: () => void
}

interface PlanetInstance {
  root: THREE.Group
  spinMesh: THREE.Object3D
  cloudMesh: THREE.Mesh | null
  ringMesh: THREE.Mesh | null
  sunMaterial: THREE.ShaderMaterial | null
  coronaMaterial: THREE.ShaderMaterial | null
  atmosphereMaterials: THREE.ShaderMaterial[]
  baseDistance: number
  spinSign: number
  dispose: () => void
}

const SUN_DIRECTION = new THREE.Vector3(-1.35, 0.52, 0.95).normalize()

const BASE_CAMERA_DISTANCE: Record<PlanetType, number> = {
  sun: 4.85,
  mercury: 4.25,
  venus: 4.3,
  earth: 4.35,
  mars: 4.25,
  jupiter: 4.45,
  saturn: 7.5,
  uranus: 5.25,
  neptune: 4.35,
}

function createPlanetInstance(
  planetType: PlanetType,
  textureCache: Map<string, THREE.Texture>,
  loader: THREE.TextureLoader,
  maxAnisotropy: number,
): PlanetInstance {
  const body = CELESTIAL_MAP[planetType]
  const root = new THREE.Group()
  const axialPivot = new THREE.Group()
  root.add(axialPivot)

  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []
  const ownedTextures: THREE.Texture[] = []
  const atmosphereMaterials: THREE.ShaderMaterial[] = []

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

    const coronaGeo = new THREE.SphereGeometry(1.32, 64, 64)
    geometries.push(coronaGeo)
    coronaMaterial = createSolarCoronaMaterial()
    materials.push(coronaMaterial)
    const coronaMesh = new THREE.Mesh(coronaGeo, coronaMaterial)
    root.add(coronaMesh)

    axialPivot.rotation.z = tiltRad
  } else {
    let mainMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial

    if (planetType === "earth") {
      const earthMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.04,
        clearcoat: 0.08,
        clearcoatRoughness: 0.5,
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
            earthMat.bumpScale = 0.016
            attachEarthNightShader(earthMat, derived.nightLightsMap, SUN_DIRECTION)
          }
          earthMat.needsUpdate = true
        },
      )
      mainMat = earthMat
    } else if (planetType === "mercury" || planetType === "mars") {
      const rockyMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(body.swatchCore),
        roughness: 0.91,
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
            const bump = buildTerrainBumpMap(img, planetType === "mercury" ? 1.5 : 1.35)
            ownedTextures.push(bump)
            rockyMat.bumpMap = bump
            rockyMat.bumpScale = planetType === "mercury" ? 0.026 : 0.028
          }
          rockyMat.needsUpdate = true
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
        })
      }
      if (planetType === "saturn") {
        attachSaturnBodyRingShadow(
          planetMat,
          SUN_DIRECTION,
          new THREE.Vector3(0, 1, 0),
          1.25,
          2.38,
        )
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

    // Start Earth showing Americas/Atlantic/Europe hemisphere cleanly
    if (planetType === "earth") {
      sphereMesh.rotation.y = -1.65
    } else if (planetType === "jupiter") {
      // Frame near Great Red Spot longitude
      sphereMesh.rotation.y = -0.85
    }

    axialPivot.add(sphereMesh)
    spinMesh = sphereMesh

    // Cloud layers
    if (planetType === "earth" && body.cloudTexturePath) {
      const cloudGeo = new THREE.SphereGeometry(1.016, 72, 72)
      geometries.push(cloudGeo)
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.78,
        roughness: 0.95,
        metalness: 0,
        depthWrite: false,
      })
      getCachedTexture(body.cloudTexturePath, THREE.NoColorSpace, (tex) => {
        if (disposed) return
        cloudMat.alphaMap = tex
        cloudMat.needsUpdate = true
      })
      materials.push(cloudMat)
      cloudMesh = new THREE.Mesh(cloudGeo, cloudMat)
      axialPivot.add(cloudMesh)
    } else if (planetType === "venus") {
      const cloudGeo = new THREE.SphereGeometry(1.014, 64, 64)
      geometries.push(cloudGeo)
      const veilTex = generateCloudTexture("rgba(252, 224, 152, 1)", 0.34)
      ownedTextures.push(veilTex)
      const cloudMat = new THREE.MeshStandardMaterial({
        map: veilTex,
        transparent: true,
        opacity: 0.55,
        roughness: 0.8,
        depthWrite: false,
      })
      materials.push(cloudMat)
      cloudMesh = new THREE.Mesh(cloudGeo, cloudMat)
      axialPivot.add(cloudMesh)
    } else if (planetType === "neptune") {
      const cloudGeo = new THREE.SphereGeometry(1.012, 64, 64)
      geometries.push(cloudGeo)
      const cirrusTex = generateCloudTexture("rgba(186, 218, 255, 1)", 0.28)
      ownedTextures.push(cirrusTex)
      const cloudMat = new THREE.MeshStandardMaterial({
        map: cirrusTex,
        transparent: true,
        opacity: 0.48,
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
      const ringMat = createSaturnRingMaterial(ringTex, SUN_DIRECTION, innerR, outerR)
      materials.push(ringMat)
      atmosphereMaterials.push(ringMat)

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
        opacity: 0.65,
        depthWrite: false,
      })
      materials.push(ringMat)

      ringMesh = new THREE.Mesh(ringGeo, ringMat)
      ringMesh.rotation.x = Math.PI / 2
      axialPivot.add(ringMesh)
    }

    // Atmospheric scattering shells (Fresnel)
    const atmoConfig: Record<
      Exclude<PlanetType, "sun">,
      { scale: number; power: number; intensity: number; rimIntensity: number; dayBias: number }
    > = {
      mercury: { scale: 1.03, power: 4.6, intensity: 0.12, rimIntensity: 0.08, dayBias: 0.08 },
      venus: { scale: 1.095, power: 3.2, intensity: 0.72, rimIntensity: 0.36, dayBias: 0.38 },
      earth: { scale: 1.085, power: 3.4, intensity: 0.82, rimIntensity: 0.38, dayBias: 0.24 },
      mars: { scale: 1.065, power: 3.8, intensity: 0.45, rimIntensity: 0.22, dayBias: 0.2 },
      jupiter: { scale: 1.06, power: 3.8, intensity: 0.4, rimIntensity: 0.18, dayBias: 0.28 },
      saturn: { scale: 1.06, power: 3.9, intensity: 0.38, rimIntensity: 0.18, dayBias: 0.28 },
      uranus: { scale: 1.08, power: 3.4, intensity: 0.62, rimIntensity: 0.3, dayBias: 0.34 },
      neptune: { scale: 1.09, power: 3.2, intensity: 0.78, rimIntensity: 0.4, dayBias: 0.3 },
    }
    const cfg = atmoConfig[planetType]
    const atmoGeo = new THREE.SphereGeometry(cfg.scale, 64, 64)
    geometries.push(atmoGeo)

    const atmoMat = createAtmosphereMaterial({
      color: body.atmosphereColor,
      sunDir: SUN_DIRECTION,
      power: cfg.power,
      intensity: cfg.intensity,
      dayBias: cfg.dayBias,
    })
    materials.push(atmoMat)
    atmosphereMaterials.push(atmoMat)

    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat)
    if (planetType === "jupiter") atmoMesh.scale.set(1, 0.935, 1)
    if (planetType === "saturn") atmoMesh.scale.set(1, 0.902, 1)
    if (planetType === "uranus") atmoMesh.scale.set(1, 0.977, 1)
    axialPivot.add(atmoMesh)

    const rimGeo = new THREE.SphereGeometry(1.003, 64, 64)
    geometries.push(rimGeo)
    const rimMat = createSurfaceRimOverlayMaterial(
      body.atmosphereColor,
      SUN_DIRECTION,
      4.4,
      cfg.rimIntensity,
    )
    materials.push(rimMat)
    atmosphereMaterials.push(rimMat)
    const rimMesh = new THREE.Mesh(rimGeo, rimMat)
    if (planetType === "jupiter") rimMesh.scale.set(1, 0.935, 1)
    if (planetType === "saturn") rimMesh.scale.set(1, 0.902, 1)
    if (planetType === "uranus") rimMesh.scale.set(1, 0.977, 1)
    axialPivot.add(rimMesh)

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
    baseDistance: BASE_CAMERA_DISTANCE[planetType],
    spinSign: planetType === "venus" ? -1 : 1,
    dispose: () => {
      disposed = true
      for (const g of geometries) g.dispose()
      for (const m of materials) m.dispose()
      for (const t of ownedTextures) t.dispose()
    },
  }
}

export function PlanetRenderer({ planetType, state, onTexturesReady }: PlanetRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  const [webglUnavailable, setWebglUnavailable] = useState(false)
  const [contextLost, setContextLost] = useState(false)

  // Live reactive refs read inside requestAnimationFrame without recreating WebGLRenderer
  const stateRef = useRef<CosmicState>(state)
  const planetTypeRef = useRef<PlanetType>(planetType)
  const reducedMotionRef = useRef<boolean>(reducedMotion)
  const swapPlanetFnRef = useRef<((next: PlanetType) => void) | null>(null)
  const onTexturesReadyRef = useRef(onTexturesReady)

  useEffect(() => {
    onTexturesReadyRef.current = onTexturesReady
  }, [onTexturesReady])

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    reducedMotionRef.current = reducedMotion
  }, [reducedMotion])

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
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100)

    // Lighting rig
    const hemiLight = new THREE.HemisphereLight(0x7096d6, 0x060a14, 0.28)
    const sunLight = new THREE.DirectionalLight(0xfff6e9, 2.75)
    sunLight.position.copy(SUN_DIRECTION).multiplyScalar(10)
    const rimFill = new THREE.DirectionalLight(0x4c72b8, 0.34)
    rimFill.position.set(5, -2.5, -5)
    scene.add(hemiLight, sunLight, rimFill)

    const textureCache = new Map<string, THREE.Texture>()
    const loadingManager = new THREE.LoadingManager(() => {
      onTexturesReadyRef.current?.()
    })
    const loader = new THREE.TextureLoader(loadingManager)

    const unsubscribePointer = subscribeCosmicPointer()

    let activeInstance = createPlanetInstance(
      planetTypeRef.current,
      textureCache,
      loader,
      maxAnisotropy,
    )
    if (!reducedMotionRef.current) {
      activeInstance.root.scale.setScalar(0.92)
    }
    scene.add(activeInstance.root)

    let transitionProgress = reducedMotionRef.current ? 1 : 0
    let currentSpinSpeed = 0.08
    let currentDist = reducedMotionRef.current
      ? activeInstance.baseDistance
      : activeInstance.baseDistance * 1.1
    camera.position.set(0, 0, currentDist)

    const syncSize = () => {
      const rect = container.getBoundingClientRect()
      const width = Math.max(1, Math.floor(rect.width))
      const height = Math.max(1, Math.floor(rect.height))
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }
    syncSize()

    const resizeObserver = new ResizeObserver(() => {
      syncSize()
    })
    resizeObserver.observe(container)

    // Pointer drag-to-inspect state kept strictly independent from cursor parallax
    let isDragging = false
    let prevX = 0
    let prevY = 0
    let dragRotX = 0
    let dragRotY = reducedMotionRef.current ? 0 : -0.22
    let velX = 0
    let velY = 0
    let parallaxCamX = 0
    let parallaxCamY = 0
    let parallaxRotX = 0
    let parallaxRotY = 0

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
      if (!isDragging) return
      const dx = e.clientX - prevX
      const dy = e.clientY - prevY
      dragRotY += dx * 0.007
      dragRotX = THREE.MathUtils.clamp(dragRotX + dy * 0.005, -0.65, 0.65)
      velX = dx * 0.006
      velY = dy * 0.004
      prevX = e.clientX
      prevY = e.clientY
    }

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return
      isDragging = false
      canvas.style.cursor = "grab"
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

      activeInstance = createPlanetInstance(nextType, textureCache, loader, maxAnisotropy)
      activeInstance.root.scale.setScalar(reducedMotionRef.current ? 1 : 0.88)
      dragRotX = 0
      dragRotY = reducedMotionRef.current ? 0 : -0.32
      transitionProgress = reducedMotionRef.current ? 1 : 0
      velX = 0
      velY = 0
      scene.add(activeInstance.root)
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
        const s = 0.88 + 0.12 * eased
        activeInstance.root.scale.setScalar(s)
        if (!isDragging) {
          dragRotY = THREE.MathUtils.lerp(dragRotY, 0, Math.min(1, dt * 5.2))
        }
      } else if (!reduced && currentState === "success") {
        const pulse = 1 + Math.sin(elapsed * 2.1) * 0.016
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
        activeInstance.root.position.y = Math.sin(elapsed * 0.85) * 0.032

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

        parallaxCamX = THREE.MathUtils.lerp(parallaxCamX, targetNx * 0.17, parallaxDamp)
        parallaxCamY = THREE.MathUtils.lerp(parallaxCamY, -targetNy * 0.12, parallaxDamp)

        // Subtle viewing angle response without fighting manual drag
        const rotScale = isDragging ? 0 : 1
        parallaxRotY = THREE.MathUtils.lerp(
          parallaxRotY,
          targetNx * 0.11 * rotScale,
          parallaxDamp,
        )
        parallaxRotX = THREE.MathUtils.lerp(
          parallaxRotX,
          targetNy * 0.07 * rotScale,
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

      // Camera framing + mouse parallax
      const aspectCompensation = camera.aspect < 0.95 ? 1.08 : 1.0
      let zoomMult = 1.0
      if (currentState === "running") zoomMult = 0.93
      else if (currentState === "success") zoomMult = 1.09
      const targetDist = activeInstance.baseDistance * zoomMult * aspectCompensation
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
      className="relative w-full h-full flex items-center justify-center select-none"
    >
      {webglUnavailable || contextLost ? (
        <div
          className="relative flex flex-col items-center justify-center w-3/4 h-3/4 rounded-full"
          role="img"
          aria-label={`${body.name} celestial view`}
          style={{
            background: `radial-gradient(circle at 35% 32%, ${body.swatchCore} 0%, ${body.swatchSecondary} 58%, #070B16 100%)`,
            boxShadow: `0 0 60px ${body.accent}24`,
          }}
        >
          {(planetType === "saturn" || planetType === "uranus") && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                borderRadius: "9999px",
                border: `3px solid ${body.accent}66`,
                transform:
                  planetType === "saturn"
                    ? "scaleX(1.65) scaleY(0.45) rotate(-18deg)"
                    : "scaleX(1.38) scaleY(0.42) rotate(74deg)",
              }}
            />
          )}
          <span className="sr-only">{body.name} fallback visualization</span>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          aria-label={`Interactive 3D view of ${body.name}. Drag to rotate or double-click to recenter.`}
          className="w-full h-full block touch-none"
          style={{
            cursor: "grab",
          }}
        />
      )}
    </div>
  )
}

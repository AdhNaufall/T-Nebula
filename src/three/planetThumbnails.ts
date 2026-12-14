import * as THREE from "three"
import { CELESTIAL_BODIES, type CelestialBody, type PlanetType } from "../data/planets"
import { createSunSurfaceMaterial, generateSaturnRingTexture } from "./planetShaders"

const THUMB_SIZE = 96

function drawFallbackThumbnail(body: CelestialBody): string {
  const canvas = document.createElement("canvas")
  canvas.width = THUMB_SIZE
  canvas.height = THUMB_SIZE
  const ctx = canvas.getContext("2d")!
  const cx = THUMB_SIZE / 2
  const cy = THUMB_SIZE / 2
  const r = body.type === "saturn" ? 21 : 28

  const grad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r)
  grad.addColorStop(0, body.swatchCore)
  grad.addColorStop(0.7, body.swatchSecondary)
  grad.addColorStop(1, "#070B16")

  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()

  if (body.type === "saturn" || body.type === "uranus") {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(body.type === "saturn" ? -0.32 : 1.15)
    ctx.strokeStyle =
      body.type === "saturn" ? "rgba(230, 199, 122, 0.78)" : "rgba(124, 228, 232, 0.45)"
    ctx.lineWidth = body.type === "saturn" ? 3.5 : 1.8
    ctx.beginPath()
    ctx.ellipse(0, 0, r * 1.95, r * 0.5, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  return canvas.toDataURL("image/png")
}

export function getInitialThumbnails(): Record<PlanetType, string> {
  return Object.fromEntries(
    CELESTIAL_BODIES.map((body) => [body.type, drawFallbackThumbnail(body)]),
  ) as Record<PlanetType, string>
}

export async function renderPlanetThumbnails(): Promise<Record<PlanetType, string>> {
  const fallback = getInitialThumbnails()
  let renderer: THREE.WebGLRenderer | null = null

  try {
    const offscreenCanvas = document.createElement("canvas")
    offscreenCanvas.width = THUMB_SIZE
    offscreenCanvas.height = THUMB_SIZE

    renderer = new THREE.WebGLRenderer({
      canvas: offscreenCanvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    })
    renderer.setPixelRatio(1)
    renderer.setSize(THUMB_SIZE, THUMB_SIZE, false)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30)
    const ambient = new THREE.HemisphereLight(0x88a8e6, 0x080c18, 0.4)
    const sun = new THREE.DirectionalLight(0xfff6e8, 2.6)
    sun.position.set(-2.5, 1.4, 2.5)
    scene.add(ambient, sun)

    const sphereGeo = new THREE.SphereGeometry(1, 48, 48)
    const loader = new THREE.TextureLoader()

    const loadTex = (url: string) =>
      new Promise<THREE.Texture | null>((resolve) => {
        loader.load(
          url,
          (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace
            resolve(tex)
          },
          undefined,
          () => resolve(null),
        )
      })

    const results: Partial<Record<PlanetType, string>> = {}

    for (const body of CELESTIAL_BODIES) {
      const group = new THREE.Group()
      const matList: THREE.Material[] = []
      const geoList: THREE.BufferGeometry[] = []
      const texList: THREE.Texture[] = []

      if (body.type === "sun") {
        const sunMat = createSunSurfaceMaterial()
        sunMat.uniforms.uTime.value = 2.4
        matList.push(sunMat)
        group.add(new THREE.Mesh(sphereGeo, sunMat))
      } else {
        const tex = body.texturePath ? await loadTex(body.texturePath) : null
        if (tex) texList.push(tex)

        const mat = new THREE.MeshStandardMaterial({
          map: tex ?? undefined,
          color: tex ? 0xffffff : new THREE.Color(body.swatchCore),
          roughness: body.type === "earth" ? 0.55 : 0.82,
          metalness: 0.04,
        })
        matList.push(mat)

        const planetMesh = new THREE.Mesh(sphereGeo, mat)
        if (body.type === "saturn") planetMesh.scale.set(1, 0.902, 1)
        if (body.type === "jupiter") planetMesh.scale.set(1, 0.935, 1)
        group.add(planetMesh)

        if (body.type === "saturn") {
          const innerR = 1.24
          const outerR = 2.32
          const ringGeo = new THREE.RingGeometry(innerR, outerR, 128)
          const pos = ringGeo.attributes.position
          const uv = ringGeo.attributes.uv
          const v3 = new THREE.Vector3()
          for (let i = 0; i < pos.count; i++) {
            v3.fromBufferAttribute(pos, i)
            const r = Math.sqrt(v3.x * v3.x + v3.y * v3.y)
            uv.setXY(i, (r - innerR) / (outerR - innerR), 0.5)
          }
          uv.needsUpdate = true
          geoList.push(ringGeo)

          const ringTex = generateSaturnRingTexture()
          texList.push(ringTex)
          const ringMat = new THREE.MeshBasicMaterial({
            map: ringTex,
            side: THREE.DoubleSide,
            transparent: true,
          })
          matList.push(ringMat)
          const ringMesh = new THREE.Mesh(ringGeo, ringMat)
          ringMesh.rotation.x = Math.PI / 2
          group.add(ringMesh)
        } else if (body.type === "uranus") {
          const ringGeo = new THREE.RingGeometry(1.36, 1.56, 64)
          geoList.push(ringGeo)
          const ringMat = new THREE.MeshBasicMaterial({
            color: 0x8be4ea,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.5,
          })
          matList.push(ringMat)
          const ringMesh = new THREE.Mesh(ringGeo, ringMat)
          ringMesh.rotation.x = Math.PI / 2
          group.add(ringMesh)
        }
      }

      if (body.type === "saturn") {
        group.rotation.z = (-24 * Math.PI) / 180
        group.rotation.x = 0.38
        camera.position.set(0, 0, 6.2)
      } else if (body.type === "uranus") {
        group.rotation.z = (74 * Math.PI) / 180
        group.rotation.y = 0.42
        group.rotation.x = 0.16
        camera.position.set(0, 0, 4.5)
      } else {
        group.rotation.z = ((body.telemetry.axialTiltDeg % 90) * Math.PI) / 180
        camera.position.set(0, 0, 3.85)
      }

      scene.add(group)
      renderer.render(scene, camera)
      results[body.type] = offscreenCanvas.toDataURL("image/png")
      scene.remove(group)

      for (const m of matList) m.dispose()
      for (const g of geoList) g.dispose()
      for (const t of texList) t.dispose()
    }

    sphereGeo.dispose()
    renderer.dispose()
    return { ...fallback, ...results }
  } catch {
    renderer?.dispose()
    return fallback
  }
}

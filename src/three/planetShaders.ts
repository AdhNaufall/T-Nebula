import * as THREE from "three"

const SIMPLEX_NOISE_3D = /* glsl */ `
vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(
    i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 1.0 / 7.0;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm(vec3 p) {
  float value = 0.0;
  float amp = 0.52;
  for (int i = 0; i < 5; i++) {
    value += amp * snoise(p);
    p = p * 2.08 + vec3(13.1, 7.7, 5.3);
    amp *= 0.5;
  }
  return value;
}
`

export function createSunSurfaceMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBloomBoost: { value: 1.0 },
      uOpacity: { value: 1.0 },
    },
    transparent: true,
    vertexShader: /* glsl */ `
      varying vec3 vUnitPos;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        vUnitPos = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBloomBoost;
      uniform float uOpacity;

      varying vec3 vUnitPos;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      ${SIMPLEX_NOISE_3D}

      void main() {
        vec3 p = vUnitPos * 3.1;
        float t = uTime * 0.09;

        // Multi-scale 3D plasma convection with zero UV seam
        float warp = fbm(p + vec3(t, -t * 0.6, t * 0.4));
        float plasma = fbm(p * 1.45 + vec3(warp * 0.85, -t * 0.45, warp * 0.5));
        float granules = snoise(vUnitPos * 14.0 + vec3(t * 1.4, t * 0.8, -t * 0.9));

        float heat = clamp(0.54 + plasma * 0.48 + granules * 0.14, 0.0, 1.0);
        float spots = smoothstep(0.24, 0.08, heat);

        vec3 deepUmbra = vec3(0.45, 0.09, 0.02);
        vec3 orangePlasma = vec3(0.95, 0.34, 0.05);
        vec3 goldPlasma = vec3(1.0, 0.72, 0.18);
        vec3 coreWhite = vec3(1.0, 0.95, 0.78);

        vec3 col = mix(orangePlasma, goldPlasma, smoothstep(0.28, 0.72, heat));
        col = mix(col, coreWhite, smoothstep(0.72, 0.96, heat));
        col = mix(col, deepUmbra, spots * 0.72);

        // Solar limb darkening
        float ndotv = clamp(dot(normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
        float limb = pow(ndotv, 0.46);
        vec3 limbEdgeTint = vec3(1.0, 0.32, 0.04);
        col = mix(limbEdgeTint * 0.85, col * 1.18, limb) * uBloomBoost;

        gl_FragColor = vec4(col, uOpacity);
      }
    `,
  })
}

export function createSolarCoronaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uOpacity: { value: 1.0 },
    },
    side: THREE.BackSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      varying vec3 vLocalDir;

      void main() {
        vLocalDir = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalDir = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uOpacity;

      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      varying vec3 vLocalDir;

      ${SIMPLEX_NOISE_3D}

      void main() {
        float viewDot = dot(normalize(vNormalDir), normalize(vViewDir));
        // On a BackSide sphere, viewDot goes from 0.0 at outer edge to -1.0 at center.
        // Fade cleanly to 0.0 at the outer mesh boundary so there is never a hard circle edge.
        float nd = clamp(-viewDot, 0.0, 1.0);
        float outerEdgeFade = smoothstep(0.0, 0.58, nd);
        float innerGlow = pow(nd, 1.8);
        float coronaFalloff = outerEdgeFade * innerGlow;

        float streamerNoise = snoise(vLocalDir * 4.2 + vec3(uTime * 0.12, -uTime * 0.08, uTime * 0.05));
        float streamer = 0.85 + 0.15 * streamerNoise;

        vec3 innerCol = vec3(1.0, 0.65, 0.22);
        vec3 outerCol = vec3(0.95, 0.28, 0.05);
        vec3 col = mix(outerCol, innerCol, smoothstep(0.15, 0.85, nd));

        float alpha = clamp(coronaFalloff * streamer * 0.62 * uIntensity * uOpacity, 0.0, 0.8);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  })
}

export interface AtmosphereOptions {
  color: string
  sunDir: THREE.Vector3
  power?: number
  intensity?: number
  dayBias?: number
}

export function createAtmosphereMaterial({
  color,
  sunDir,
  power = 3.8,
  intensity = 0.82,
  dayBias = 0.35,
}: AtmosphereOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uSunDir: { value: sunDir.clone().normalize() },
      uPower: { value: power },
      uIntensity: { value: intensity },
      uDayBias: { value: dayBias },
      uOpacity: { value: 1.0 },
    },
    side: THREE.BackSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * worldPos;
        vViewNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uSunDir;
      uniform float uPower;
      uniform float uIntensity;
      uniform float uDayBias;
      uniform float uOpacity;

      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        // BackSide normal dot viewDir is negative inside sphere and 0.0 at the outer shell boundary.
        float nd = clamp(-dot(normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
        float outerFeather = smoothstep(0.0, 0.48, nd);
        float fresnel = outerFeather * pow(nd, uPower * 0.48);

        float sunFacing = dot(normalize(vWorldNormal), normalize(uSunDir));
        float dayMask = mix(uDayBias, 1.0, smoothstep(-0.32, 0.52, sunFacing));
        float terminatorBoost = 1.0 + 0.28 * exp(-pow((sunFacing - 0.12) * 3.2, 2.0));

        float alpha = clamp(fresnel * dayMask * terminatorBoost * uIntensity * uOpacity, 0.0, 0.88);
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  })
}

export function createSurfaceRimOverlayMaterial(
  color: string,
  sunDir: THREE.Vector3,
  power = 4.5,
  intensity = 0.34,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uSunDir: { value: sunDir.clone().normalize() },
      uPower: { value: power },
      uIntensity: { value: intensity },
      uOpacity: { value: 1.0 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uSunDir;
      uniform float uPower;
      uniform float uIntensity;
      uniform float uOpacity;

      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        float ndotv = clamp(dot(normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, uPower);
        float sunTerm = smoothstep(-0.35, 0.45, dot(normalize(vWorldNormal), normalize(uSunDir)));
        float alpha = fresnel * mix(0.18, 1.0, sunTerm) * uIntensity * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  })
}

export function buildTerrainBumpMap(
  image: HTMLImageElement,
  contrast = 1.35,
): THREE.CanvasTexture {
  const width = Math.min(image.width || 1024, 1024)
  const height = Math.min(image.height || 512, 512)
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")!
  ctx.drawImage(image, 0, 0, width, height)

  const imgData = ctx.getImageData(0, 0, width, height)
  const data = imgData.data
  for (let i = 0; i < data.length; i += 4) {
    const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255
    const enhanced = Math.max(0, Math.min(255, Math.round(((lum - 0.5) * contrast + 0.5) * 255)))
    data[i] = enhanced
    data[i + 1] = enhanced
    data[i + 2] = enhanced
  }
  ctx.putImageData(imgData, 0, 0)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.NoColorSpace
  texture.wrapS = THREE.RepeatWrapping
  return texture
}

export interface EarthDerivedMaps {
  roughnessMap: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
  nightLightsMap: THREE.CanvasTexture
}

function pseudoHash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

export function buildEarthDerivedMaps(image: HTMLImageElement): EarthDerivedMaps {
  const width = 1024
  const height = 512
  const srcCanvas = document.createElement("canvas")
  srcCanvas.width = width
  srcCanvas.height = height
  const srcCtx = srcCanvas.getContext("2d")!
  srcCtx.drawImage(image, 0, 0, width, height)
  const srcData = srcCtx.getImageData(0, 0, width, height).data

  const roughCanvas = document.createElement("canvas")
  roughCanvas.width = width
  roughCanvas.height = height
  const roughCtx = roughCanvas.getContext("2d")!
  const roughImg = roughCtx.createImageData(width, height)

  const bumpCanvas = document.createElement("canvas")
  bumpCanvas.width = width
  bumpCanvas.height = height
  const bumpCtx = bumpCanvas.getContext("2d")!
  const bumpImg = bumpCtx.createImageData(width, height)

  const nightCanvas = document.createElement("canvas")
  nightCanvas.width = width
  nightCanvas.height = height
  const nightCtx = nightCanvas.getContext("2d")!
  const nightImg = nightCtx.createImageData(width, height)

  const isOceanMask = new Uint8Array(width * height)
  for (let p = 0; p < width * height; p++) {
    const i = p * 4
    const r = srcData[i]
    const g = srcData[i + 1]
    const b = srcData[i + 2]
    // Detect deep and shallow oceans in equirectangular earth map
    const ocean = b > r * 1.12 && b > g * 0.98 && r < 140
    isOceanMask[p] = ocean ? 1 : 0
  }

  for (let y = 0; y < height; y++) {
    const latNorm = Math.abs(y / height - 0.5) * 2 // 0 equator -> 1 poles
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      const i = p * 4
      const r = srcData[i]
      const g = srcData[i + 1]
      const b = srcData[i + 2]
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
      const ocean = isOceanMask[p] === 1

      // Roughness: natural ocean sheen (~0.42), matte landmasses (~0.88)
      const roughVal = ocean ? 108 : Math.min(242, Math.round(204 + lum * 38))
      roughImg.data[i] = roughVal
      roughImg.data[i + 1] = roughVal
      roughImg.data[i + 2] = roughVal
      roughImg.data[i + 3] = 255

      // Bump: flat ocean (40), topographic land relief (90..255)
      const bumpVal = ocean ? 40 : Math.min(255, Math.round(90 + lum * 165))
      bumpImg.data[i] = bumpVal
      bumpImg.data[i + 1] = bumpVal
      bumpImg.data[i + 2] = bumpVal
      bumpImg.data[i + 3] = 255

      // Night city lights: cluster near coastlines and temperate habitable land
      let light = 0
      if (!ocean && latNorm < 0.72 && lum < 0.78) {
        let nearCoast = false
        for (let dy = -3; dy <= 3 && !nearCoast; dy += 3) {
          const ny = Math.max(0, Math.min(height - 1, y + dy))
          for (let dx = -3; dx <= 3; dx += 3) {
            const nx = (x + dx + width) % width
            if (isOceanMask[ny * width + nx] === 1) {
              nearCoast = true
              break
            }
          }
        }
        const h1 = pseudoHash2D(Math.floor(x / 4), Math.floor(y / 4))
        const h2 = pseudoHash2D(Math.floor(x / 2), Math.floor(y / 2))
        const regionDensity = 0.5 + 0.5 * Math.sin(x * 0.04) * Math.cos(y * 0.05)
        const threshold = nearCoast ? 0.65 : 0.87
        if (h1 * 0.7 + regionDensity * 0.3 > threshold && h2 > 0.48) {
          light = Math.round(140 + h2 * 115)
        }
      }

      nightImg.data[i] = light
      nightImg.data[i + 1] = Math.round(light * 0.76)
      nightImg.data[i + 2] = Math.round(light * 0.38)
      nightImg.data[i + 3] = 255
    }
  }

  roughCtx.putImageData(roughImg, 0, 0)
  bumpCtx.putImageData(bumpImg, 0, 0)
  nightCtx.putImageData(nightImg, 0, 0)

  const roughnessMap = new THREE.CanvasTexture(roughCanvas)
  roughnessMap.colorSpace = THREE.NoColorSpace
  roughnessMap.wrapS = THREE.RepeatWrapping

  const bumpMap = new THREE.CanvasTexture(bumpCanvas)
  bumpMap.colorSpace = THREE.NoColorSpace
  bumpMap.wrapS = THREE.RepeatWrapping

  const nightLightsMap = new THREE.CanvasTexture(nightCanvas)
  nightLightsMap.colorSpace = THREE.SRGBColorSpace
  nightLightsMap.wrapS = THREE.RepeatWrapping

  return { roughnessMap, bumpMap, nightLightsMap }
}

/**
 * Enhances Earth cloud alpha with delicate high-frequency procedural wisps for sharp large-scale horizon views.
 */
export function buildEarthDetailCloudsMap(image: HTMLImageElement): THREE.CanvasTexture {
  const width = 1024
  const height = 512
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")!
  ctx.drawImage(image, 0, 0, width, height)

  const imgData = ctx.getImageData(0, 0, width, height)
  const data = imgData.data

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const base = data[idx] / 255
      if (base < 0.015) continue

      const swirl =
        Math.sin(x * 0.055 + Math.sin(y * 0.04) * 2.2) *
        Math.cos(y * 0.065 + Math.cos(x * 0.03) * 1.6)
      const grain = pseudoHash2D(Math.floor(x / 2), Math.floor(y / 2)) - 0.5
      const modWeight = Math.min(1, base * 2.2)
      const detail = Math.max(
        0,
        Math.min(1, base * (0.93 + swirl * 0.09 * modWeight + grain * 0.08 * modWeight)),
      )
      const v = Math.round(detail * 255)
      data[idx] = v
      data[idx + 1] = v
      data[idx + 2] = v
      data[idx + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = THREE.RepeatWrapping
  return tex
}

export function attachEarthNightShader(
  material: THREE.MeshPhysicalMaterial,
  nightMap: THREE.Texture,
  sunDir: THREE.Vector3,
) {
  material.userData.sunDirUniform = { value: sunDir.clone().normalize() }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNightMap = { value: nightMap }
    shader.uniforms.uSunDir = material.userData.sunDirUniform

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         varying vec3 vPlanetWorldNormal;
         varying vec2 vEarthUv;`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
         vPlanetWorldNormal = normalize(mat3(modelMatrix) * normal);
         vEarthUv = uv;`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform sampler2D uNightMap;
         uniform vec3 uSunDir;
         varying vec3 vPlanetWorldNormal;
         varying vec2 vEarthUv;`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
         float sunDot = dot(normalize(vPlanetWorldNormal), normalize(uSunDir));
         float nightFactor = smoothstep(0.14, -0.22, sunDot);
         vec3 cityColor = texture2D(uNightMap, vEarthUv).rgb;
         totalEmissiveRadiance += cityColor * nightFactor * 1.25;`,
      )
  }
  material.customProgramCacheKey = () => "earth-night-lights-v1"
}

export function generateSaturnRingTexture(): THREE.CanvasTexture {
  const width = 1024
  const height = 16
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")!
  const imgData = ctx.createImageData(width, height)

  for (let x = 0; x < width; x++) {
    const t = x / (width - 1) // 0 inner C ring -> 1 outer F ring
    let alpha = 0
    let r = 212
    let g = 188
    let b = 142

    // Fine concentric ringlets
    const ringlet =
      0.86 +
      0.08 * Math.sin(t * 210) +
      0.06 * Math.sin(t * 470 + 1.3)

    if (t < 0.04) {
      alpha = 0
    } else if (t < 0.22) {
      // C ring: translucent dusty charcoal-amber
      const u = (t - 0.04) / 0.18
      alpha = (0.14 + 0.16 * u) * ringlet
      r = 148
      g = 132
      b = 108
    } else if (t < 0.56) {
      // B ring: dense bright icy-golden ring
      const u = (t - 0.22) / 0.34
      alpha = (0.72 + 0.24 * Math.sin(u * Math.PI)) * ringlet
      r = 228
      g = 204
      b = 158
    } else if (t < 0.62) {
      // Cassini Division: dark translucent gap
      const u = (t - 0.56) / 0.06
      alpha = 0.06 + 0.04 * Math.abs(u - 0.5)
      r = 120
      g = 110
      b = 98
    } else if (t < 0.89) {
      // A ring with narrow Encke gap around t = 0.81
      const enckeDist = Math.abs(t - 0.81)
      const enckeDip = enckeDist < 0.012 ? 0.18 : 1.0
      alpha = 0.62 * ringlet * enckeDip
      r = 204
      g = 184
      b = 148
    } else if (t < 0.945) {
      // Roche division gap
      alpha = 0.03
    } else if (t < 0.975) {
      // Narrow F ring
      const fBell = Math.sin(((t - 0.945) / 0.03) * Math.PI)
      alpha = 0.32 * fBell
      r = 215
      g = 196
      b = 164
    }

    const cr = Math.min(255, Math.round(r * ringlet))
    const cg = Math.min(255, Math.round(g * ringlet))
    const cb = Math.min(255, Math.round(b * ringlet))
    const ca = Math.max(0, Math.min(255, Math.round(alpha * 255)))

    for (let y = 0; y < height; y++) {
      const idx = (y * width + x) * 4
      imgData.data[idx] = cr
      imgData.data[idx + 1] = cg
      imgData.data[idx + 2] = cb
      imgData.data[idx + 3] = ca
    }
  }

  ctx.putImageData(imgData, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  return tex
}

export function createSaturnRingMaterial(
  ringTex: THREE.Texture,
  sunDir: THREE.Vector3,
  innerRadius: number,
  outerRadius: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRingTex: { value: ringTex },
      uSunDir: { value: sunDir.clone().normalize() },
      uInnerRadius: { value: innerRadius },
      uOuterRadius: { value: outerRadius },
      uOblateness: { value: 0.902 },
      uOpacity: { value: 1.0 },
    },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec3 vPlanetCenterWorld;

      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vPlanetCenterWorld = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uRingTex;
      uniform vec3 uSunDir;
      uniform float uInnerRadius;
      uniform float uOuterRadius;
      uniform float uOblateness;
      uniform float uOpacity;

      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec3 vPlanetCenterWorld;

      void main() {
        float r = length(vLocalPos.xy);
        float u = clamp((r - uInnerRadius) / (uOuterRadius - uInnerRadius), 0.0, 1.0);
        vec4 texSample = texture2D(uRingTex, vec2(u, 0.5));
        if (texSample.a < 0.01) discard;

        // Analytic ray-sphere intersection from ring point toward sun direction
        vec3 rel = vWorldPos - vPlanetCenterWorld;
        vec3 sunDir = normalize(uSunDir);
        float proj = dot(rel, sunDir);
        float shadow = 1.0;
        if (proj < 0.0) {
          vec3 closest = rel - sunDir * proj;
          // Approximate oblate planet radius (~0.96 average)
          float distFromAxis = length(closest);
          shadow = smoothstep(0.92, 1.04, distFromAxis);
        }

        // Subtle solar illumination across ring plane + ambient cosmic fill
        float lightLevel = mix(0.14, 1.08, shadow);
        vec3 col = texSample.rgb * lightLevel;

        gl_FragColor = vec4(col, texSample.a * uOpacity);
      }
    `,
  })
}

export function attachSaturnBodyRingShadow(
  material: THREE.MeshStandardMaterial,
  sunDir: THREE.Vector3,
  ringNormalLocal: THREE.Vector3,
  innerRadius: number,
  outerRadius: number,
) {
  material.userData.sunDirWorldUniform = { value: sunDir.clone().normalize() }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDirWorld = material.userData.sunDirWorldUniform
    shader.uniforms.uRingNormalLocal = { value: ringNormalLocal.clone().normalize() }
    shader.uniforms.uInnerR = { value: innerRadius }
    shader.uniforms.uOuterR = { value: outerRadius }

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         varying vec3 vSatWorldPos;
         varying vec3 vSatCenterWorld;
         varying vec3 vSatRingNormalWorld;`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
         vSatWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vSatCenterWorld = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
         vSatRingNormalWorld = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform vec3 uSunDirWorld;
         uniform float uInnerR;
         uniform float uOuterR;
         varying vec3 vSatWorldPos;
         varying vec3 vSatCenterWorld;
         varying vec3 vSatRingNormalWorld;`,
      )
      .replace(
        "#include <dithering_fragment>",
        `vec3 satRel = vSatWorldPos - vSatCenterWorld;
         vec3 rNorm = normalize(vSatRingNormalWorld);
         vec3 lDir = normalize(uSunDirWorld);
         float denom = dot(lDir, rNorm);
         float ringShadow = 1.0;
         if (abs(denom) > 0.001) {
           float tHit = -dot(satRel, rNorm) / denom;
           if (tHit > 0.0) {
             vec3 hitPos = satRel + lDir * tHit;
             float hitR = length(hitPos);
             if (hitR > uInnerR && hitR < uOuterR) {
               // Cassini gap lets light pass through
               float uHit = (hitR - uInnerR) / (uOuterR - uInnerR);
               float cassiniOpen = smoothstep(0.54, 0.57, uHit) * (1.0 - smoothstep(0.60, 0.63, uHit));
               float edgeSoft = smoothstep(uInnerR, uInnerR + 0.08, hitR) * (1.0 - smoothstep(uOuterR - 0.1, uOuterR, hitR));
               ringShadow = mix(1.0, 0.36 + cassiniOpen * 0.5, edgeSoft);
             }
           }
         }
         gl_FragColor.rgb *= ringShadow;
         #include <dithering_fragment>`,
      )
  }
  material.customProgramCacheKey = () => "saturn-ring-shadow-v1"
}

export function generateUranusRingTexture(): THREE.CanvasTexture {
  const width = 256
  const height = 8
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")!
  const imgData = ctx.createImageData(width, height)

  for (let x = 0; x < width; x++) {
    const t = x / (width - 1)
    let alpha = 0
    if (t > 0.08 && t < 0.25) alpha = 0.16 * Math.sin(((t - 0.08) / 0.17) * Math.PI)
    if (t > 0.4 && t < 0.56) alpha = 0.22 * Math.sin(((t - 0.4) / 0.16) * Math.PI)
    if (t > 0.78 && t < 0.94) alpha = 0.44 * Math.sin(((t - 0.78) / 0.16) * Math.PI)

    for (let y = 0; y < height; y++) {
      const idx = (y * width + x) * 4
      imgData.data[idx] = 165
      imgData.data[idx + 1] = 225
      imgData.data[idx + 2] = 235
      imgData.data[idx + 3] = Math.round(alpha * 255)
    }
  }
  ctx.putImageData(imgData, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function generateCloudTexture(seedColor: string, opacityScale = 0.4): THREE.CanvasTexture {
  const width = 512
  const height = 256
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")!
  ctx.clearRect(0, 0, width, height)

  for (let i = 0; i < 42; i++) {
    const y = ((i * 37) % 210) + 23
    const bandH = 4 + (i % 5) * 2
    const x = (i * 89) % width
    const bandW = 90 + (i % 4) * 55
    const grad = ctx.createLinearGradient(x, y, x + bandW, y)
    grad.addColorStop(0, "rgba(255,255,255,0)")
    grad.addColorStop(0.5, seedColor)
    grad.addColorStop(1, "rgba(255,255,255,0)")
    ctx.globalAlpha = opacityScale * (0.35 + (i % 3) * 0.2)
    ctx.fillStyle = grad
    ctx.fillRect(x, y, bandW, bandH)
    if (x + bandW > width) {
      ctx.fillRect(x - width, y, bandW, bandH)
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  return tex
}

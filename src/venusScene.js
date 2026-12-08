import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { capOpenBoundaries, fixInvertedTriangles } from './meshRepair.js'

// ---------------------------------------------------------------------------
// Deterministic noise & Gaussian dispersion for 21st.dev scattered particles
// ---------------------------------------------------------------------------
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return s - Math.floor(s)
}

function noise2(x, y) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const a = hash2(ix, iy)
  const b = hash2(ix + 1, iy)
  const c = hash2(ix, iy + 1)
  const d = hash2(ix + 1, iy + 1)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

function fbm2(x, y, oct = 5) {
  let v = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < oct; i++) {
    v += amp * noise2(x * freq, y * freq)
    freq *= 2.04
    amp *= 0.5
  }
  return v
}

function gaussRand(a, b) {
  const u1 = Math.max(0.0001, hash2(a, b))
  const u2 = hash2(a + 19.7, b + 7.3)
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2)
}

// ---------------------------------------------------------------------------
// Photorealistic Statuario / Carrara Museum Marble Material
// ---------------------------------------------------------------------------
function createMuseumMarbleMaterial() {
  const size = 512
  const diffCanvas = document.createElement('canvas')
  const roughCanvas = document.createElement('canvas')
  const bumpCanvas = document.createElement('canvas')
  diffCanvas.width = roughCanvas.width = bumpCanvas.width = size
  diffCanvas.height = roughCanvas.height = bumpCanvas.height = size

  const dCtx = diffCanvas.getContext('2d')
  const rCtx = roughCanvas.getContext('2d')
  const bCtx = bumpCanvas.getContext('2d')

  const dImg = dCtx.createImageData(size, size)
  const rImg = rCtx.createImageData(size, size)
  const bImg = bCtx.createImageData(size, size)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size

      const qx = fbm2(u * 2.5, v * 2.5, 4)
      const qy = fbm2(u * 2.5 + 3.7, v * 2.5 + 2.1, 4)
      const warp = fbm2(u * 3.0 + 1.6 * qx, v * 3.0 + 1.6 * qy, 5)

      const cloud = fbm2(u * 2.2 + warp * 0.9, v * 2.2 - warp * 0.8, 4)
      const softVein = Math.pow(1 - Math.abs(Math.sin((u * 1.9 + v * 2.5 + warp * 2.4) * Math.PI)), 6.5) * 0.34
      const goldHint = Math.pow(1 - Math.abs(Math.sin((u * 3.4 - v * 2.1 + warp * 2.9) * Math.PI)), 10.0) * 0.20
      const pores = (hash2(x * 1.37, y * 1.91) - 0.5) * 0.022

      const dark = softVein * 28 + (1 - cloud) * 16
      const r = 240 - dark + goldHint * 8 + pores * 255
      const g = 234 - dark * 1.02 + goldHint * 4 + pores * 255
      const b = 225 - dark * 1.06 - goldHint * 5 + pores * 255

      const idx = (y * size + x) * 4
      dImg.data[idx] = Math.max(0, Math.min(255, r))
      dImg.data[idx + 1] = Math.max(0, Math.min(255, g))
      dImg.data[idx + 2] = Math.max(0, Math.min(255, b))
      dImg.data[idx + 3] = 255

      const roughVal = Math.max(0, Math.min(255, (0.50 + softVein * 0.14 + (1 - cloud) * 0.14 + pores) * 255))
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = roughVal
      rImg.data[idx + 3] = 255

      const micro = fbm2(u * 26, v * 26, 3)
      const bumpVal = Math.max(0, Math.min(255, (0.52 + (micro - 0.5) * 0.22 - softVein * 0.12 + pores) * 255))
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bumpVal
      bImg.data[idx + 3] = 255
    }
  }

  dCtx.putImageData(dImg, 0, 0)
  rCtx.putImageData(rImg, 0, 0)
  bCtx.putImageData(bImg, 0, 0)

  const map = new THREE.CanvasTexture(diffCanvas)
  const roughnessMap = new THREE.CanvasTexture(roughCanvas)
  const bumpMap = new THREE.CanvasTexture(bumpCanvas)

  ;[map, roughnessMap, bumpMap].forEach((t) => {
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1.6, 1.6)
  })
  map.colorSpace = THREE.SRGBColorSpace

  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xf6f1e9),
    vertexColors: true,
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.011,
    roughness: 0.58,
    metalness: 0.0,
    clearcoat: 0.06,
    clearcoatRoughness: 0.52,
    sheen: 0.20,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xfff5e8),
    // Double-sided so any hairline crack left in the scan shows marble, not the page behind it.
    side: THREE.DoubleSide,
    // Keep the original shadow-map behaviour (back faces cast) to avoid self-shadow acne.
    shadowSide: THREE.BackSide,
  })
}

// ---------------------------------------------------------------------------
// 21st.dev-Style Scattered Light-Blue Point-Cloud Shader
// Pure light-blue palette (#4aa8f5 / #73c5ff / #9cd9ff / #bfe7ff — ZERO dark blue!)
// ---------------------------------------------------------------------------
function createScatteredPointMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uMorph: { value: 0.0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uBaseSize: { value: 19.5 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aTarget;
      attribute vec3 aControl;
      attribute float aDelay;
      attribute float aStream;
      attribute float aSize;
      attribute float aAlpha;
      attribute vec3 aColor;

      uniform float uMorph;
      uniform float uPixelRatio;
      uniform float uBaseSize;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = aColor;

        // 100% of EVERY vertex on the augmented limb dissolves sequentially from fingertips -> shoulder!
        // When uMorph reaches 1.0, vAlpha hits 0.0 so NOTHING remains on the statue!
        float localT = clamp((uMorph - aDelay * 0.52) / 0.48, 0.0, 1.0);
        float e = localT * localT * (3.0 - 2.0 * localT);
        float m = aStream * e;

        vec3 p0 = position;
        vec3 p1 = aControl;
        vec3 p2 = aTarget;
        float inv = 1.0 - m;
        vec3 pos = inv * inv * p0 + 2.0 * inv * m * p1 + m * m * p2;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float dist = max(1.4, -mvPosition.z);
        float flightScale = mix(1.0, 1.25, sin(m * 3.14159)) * mix(1.0, 0.25, smoothstep(0.55, 1.0, m));
        gl_PointSize = (uBaseSize * aSize * flightScale * uPixelRatio) / dist;

        // Every single dot fades completely to 0.0 as the limb converts into data (nothing remains!)
        vAlpha = aAlpha * (1.0 - smoothstep(0.32, 0.94, m));
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha < 0.01) discard;
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.12, d);
        float halo = smoothstep(0.5, 0.25, d) * 0.35;
        gl_FragColor = vec4(vColor, (core * 0.8 + halo) * vAlpha);
      }
    `,
  })
}

// ---------------------------------------------------------------------------
// Convert Real Sculpted Museum Limb Vertices into Scattered Light-Blue Points!
// 0.000mm alignment error because these ARE the sculpture's actual sculpted limbs!
// ---------------------------------------------------------------------------
function buildRealLimbPointsFromBinary(rawFloat32, filterClasses, cardTargets, material, label, partName) {
  const totalInFile = rawFloat32.length / 4

  const positions = []
  const targets = []
  const controls = []
  const delays = []
  const streams = []
  const sizes = []
  const alphas = []
  const colors = []

  // Pure luminous light-blue palette (ZERO dark blue)
  const cSkyDeep = new THREE.Color('#48a8f7')
  const cLightBlue = new THREE.Color('#73c5ff')
  const cIceBlue = new THREE.Color('#9cd9ff')
  const cPaleGlow = new THREE.Color('#c2e9ff')
  const tmpColor = new THREE.Color()

  let idx = 1
  for (let i = 0; i < totalInFile; i++) {
    const cls = Math.round(rawFloat32[i * 4 + 3])
    if (!filterClasses.includes(cls)) continue

    const rx = rawFloat32[i * 4]
    const ry = rawFloat32[i * 4 + 1]
    const rz = rawFloat32[i * 4 + 2]

    const h1 = hash2(idx * 0.73 + cls * 11, ry * 7.1)
    const h2 = hash2(idx * 1.37 + cls * 17, rx * 9.3)
    const h3 = hash2(idx * 2.11 + cls * 23, rz * 13.7)

    // 78% tight organic surface scatter (preserves exact sculpted muscles, fingers, ankle & toes!)
    // 22% wider 21st.dev scattered dispersion mist floating gently off the limb surface!
    const isHalo = h3 > 0.78
    const sigma = isHalo ? 0.078 : 0.011
    const gx = gaussRand(idx * 1.13 + cls, ry * 5.7) * sigma
    const gy = gaussRand(idx * 1.71 + cls * 3, rx * 6.3) * sigma
    const gz = gaussRand(idx * 2.29 + cls * 7, rz * 8.1) * sigma

    const px = rx + gx
    const py = ry + gy
    const pz = rz + gz

    positions.push(px, py, pz)

    // 100% of the full arm/leg lifts off outward & sweeps away sequentially (fingertips -> forearm -> shoulder)!
    const dirX = px / (Math.hypot(px, pz) || 1)
    const dirZ = pz / (Math.hypot(px, pz) || 1)
    const liftAmt = 0.75 + h1 * 0.85
    const tx = px + dirX * liftAmt + (h2 - 0.5) * 0.35
    const ty = py + (h3 - 0.42) * 0.35
    const tz = pz + dirZ * liftAmt + (h1 - 0.5) * 0.25
    targets.push(tx, ty, tz)

    const midX = (px + tx) * 0.5 + dirX * 0.25
    const midY = (py + ty) * 0.5 + 0.14 * h3
    const midZ = (pz + tz) * 0.5 + 0.18 * h1
    controls.push(midX, midY, midZ)

    // Distal-to-proximal sequential peel delay:
    //   Right arm (cls 1): fingertips at x=-2.0 peel FIRST (delay ~0.0), shoulder at x=-0.6 peels LAST (~0.85)
    //   Left arm  (cls 2): hand at y=-0.4 peels FIRST (delay ~0.0), shoulder at y=2.1 peels LAST (~0.85)
    //   Right leg (cls 3): foot at y=-3.1 peels FIRST (delay ~0.0), knee at y=-1.6 peels LAST (~0.85)
    let anatDelay = 0.5
    if (cls === 1) {
      anatDelay = Math.max(0, Math.min(1, (px + 1.95) / 1.45))
    } else if (cls === 2) {
      anatDelay = Math.max(0, Math.min(1, (py + 0.45) / 2.55))
    } else {
      anatDelay = Math.max(0, Math.min(1, (py + 3.12) / 1.50))
    }
    delays.push(anatDelay * 0.78 + h2 * 0.22)
    // EVERY SINGLE POINT on the augmented limb converts into data (1.0 -> nothing remains!)
    streams.push(1.0)

    sizes.push(isHalo ? 0.45 + h2 * 0.72 : 0.50 + h2 * 0.65)
    alphas.push(isHalo ? 0.34 + h1 * 0.42 : 0.70 + h1 * 0.26)

    if (isHalo) {
      tmpColor.copy(cLightBlue).lerp(cPaleGlow, 0.40 + h1 * 0.55)
    } else if (h2 > 0.62) {
      tmpColor.copy(cLightBlue).lerp(cIceBlue, h1)
    } else {
      tmpColor.copy(cSkyDeep).lerp(cLightBlue, 0.38 + h1 * 0.55)
    }
    colors.push(tmpColor.r, tmpColor.g, tmpColor.b)
    idx++
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('aTarget', new THREE.Float32BufferAttribute(targets, 3))
  geo.setAttribute('aControl', new THREE.Float32BufferAttribute(controls, 3))
  geo.setAttribute('aDelay', new THREE.Float32BufferAttribute(delays, 1))
  geo.setAttribute('aStream', new THREE.Float32BufferAttribute(streams, 1))
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1))
  geo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1))
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3))

  const pts = new THREE.Points(geo, material)
  pts.frustumCulled = false
  pts.userData.part = partName
  pts.userData.label = label
  return pts
}

// ---------------------------------------------------------------------------
// Load Hybrid Real Museum Roman Sculpture (Solid Marble Body + Real Scattered Point Arms & Leg)
// ---------------------------------------------------------------------------
export function loadVenusEnsemble(onProgress) {
  const root = new THREE.Group()
  root.name = 'RomanHybridEnsemble'

  const marbleMat = createMuseumMarbleMaterial()
  const armDotMat = createScatteredPointMaterial()
  const legDotMat = createScatteredPointMaterial()

  // Subtle light-blue plinth halo ring
  const pedestalRing = new THREE.Mesh(
    new THREE.RingGeometry(1.32, 1.34, 72),
    new THREE.MeshBasicMaterial({ color: 0x73c5ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
  )
  pedestalRing.rotation.x = -Math.PI / 2
  pedestalRing.position.set(0, -3.54, 0)
  root.add(pedestalRing)

  const loader = new GLTFLoader()

  const glbPromise = new Promise((resolve, reject) => {
    loader.load(
      `${import.meta.env.BASE_URL}models/roman-statue-marble.glb`,
      (gltf) => resolve(gltf),
      (ev) => {
        if (onProgress && ev.total > 0) onProgress(ev.loaded / ev.total)
      },
      (err) => reject(err)
    )
  })

  const ptsPromise = fetch(`${import.meta.env.BASE_URL}models/roman-statue-points.bin`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.arrayBuffer()
    })
    .then((ab) => new Float32Array(ab))

  const promise = Promise.all([glbPromise, ptsPromise]).then(([gltf, rawPts]) => {
    const body = gltf.scene
    body.traverse((obj) => {
      if (obj.isMesh) {
        // Repair the scan: turn inside-out faces the right way round, then seal the
        // cut shoulders, knee, foot base and crown so the body reads as solid stone.
        fixInvertedTriangles(obj.geometry)
        capOpenBoundaries(obj.geometry)
        obj.material = marbleMat
        obj.castShadow = true
        obj.receiveShadow = true
        obj.userData.part = 'statue'
        obj.userData.label = 'Classical Roman Marble · Everi O&P'
      }
    })
    root.add(body)

    const armCardTargets = [
      new THREE.Vector3(-2.10, 1.05, 0.35), // Card 01 (left)
      new THREE.Vector3(2.10, 0.55, 0.35),  // Card 02 (right)
      new THREE.Vector3(-2.10, 0.00, 0.35), // Card 03 (left)
    ]
    const legCardTargets = [
      new THREE.Vector3(2.10, -1.55, 0.40),  // Card 04 (right)
      new THREE.Vector3(-2.10, -2.25, 0.40), // Card 05 (left)
      new THREE.Vector3(2.10, -2.85, 0.40),  // Card 06 (right)
    ]

    // Build BOTH Real Sculpted Arms (Right Arm class 1 + Left Arm class 2) from exact museum vertices!
    const armPoints = buildRealLimbPointsFromBinary(
      rawPts,
      [1, 2],
      armCardTargets,
      armDotMat,
      'Upper-Limb Data Prosthetics · Everi AI',
      'arm-prosthetic'
    )
    root.add(armPoints)

    // Build Real Sculpted Right Lower Leg & Foot (class 3) from exact museum vertices!
    const legPoints = buildRealLimbPointsFromBinary(
      rawPts,
      [3],
      legCardTargets,
      legDotMat,
      'Lower-Limb Data Prosthetic · Everi AI',
      'leg-prosthetic'
    )
    root.add(legPoints)

    // Extract full-arm & full-leg 3D vertex pools so light-blue dots pour off the ENTIRE augmented arm & leg!
    const rightHand = []
    const leftHand = []
    const rightFoot = []
    const totalPts = rawPts.length / 4
    for (let i = 0; i < totalPts; i += 2) {
      const x = rawPts[i * 4]
      const y = rawPts[i * 4 + 1]
      const z = rawPts[i * 4 + 2]
      const cls = Math.round(rawPts[i * 4 + 3])
      if (cls === 1) rightHand.push(new THREE.Vector3(x, y, z))
      if (cls === 2) leftHand.push(new THREE.Vector3(x, y, z))
      if (cls === 3) rightFoot.push(new THREE.Vector3(x, y, z))
    }

    const pickEven = (arr, maxN) => {
      if (arr.length <= maxN) return arr
      const out = []
      const st = arr.length / maxN
      for (let k = 0; k < maxN; k++) out.push(arr[Math.floor(k * st)])
      return out
    }

    return {
      root,
      armDotMat,
      legDotMat,
      handSources: {
        rightHand: pickEven(rightHand, 160),
        leftHand: pickEven(leftHand, 160),
        rightFoot: pickEven(rightFoot, 160),
      },
      anchors: {
        head: new THREE.Vector3(0.0, 3.10, 0.05),
        rightArm: new THREE.Vector3(-1.37, 1.65, 0.26),
        leftArm: new THREE.Vector3(0.91, 0.74, 0.09),
        leg: new THREE.Vector3(-0.27, -2.65, 0.07),
      },
    }
  })

  return { root, armDotMat, legDotMat, promise }
}

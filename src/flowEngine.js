import * as THREE from 'three'

// ---------------------------------------------------------------------------
// 21st.dev-Style Hand-to-Card Particle Flow & Conversion Engine
// Projects REAL 3D vertices from the sculpture's point-cloud hands & foot
// onto screen space, flows luminous light-blue dots across curved telemetry
// rivers, and assembles them directly into each Everi Info Card's rounded
// perimeter & dot-matrix surface as you scroll down!
// ---------------------------------------------------------------------------

function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123
  return s - Math.floor(s)
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v))
}

function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

/**
 * Samples a point along a rounded rectangle perimeter (u in [0, 1]) or interior dot grid.
 */
function sampleCardTarget(u, isPerimeter, x, y, w, h, r, seed) {
  if (isPerimeter) {
    // Walk cleanly around the rounded rectangle perimeter so arriving dots literally draw the card frame!
    const straightX = Math.max(1, w - 2 * r)
    const straightY = Math.max(1, h - 2 * r)
    const cornerLen = Math.PI * 0.5 * r
    const total = 2 * straightX + 2 * straightY + 4 * cornerLen
    let d = (u % 1) * total

    if (d < straightX) return [x + r + d, y]
    d -= straightX
    if (d < cornerLen) {
      const a = -Math.PI / 2 + (d / cornerLen) * (Math.PI / 2)
      return [x + w - r + Math.cos(a) * r, y + r + Math.sin(a) * r]
    }
    d -= cornerLen
    if (d < straightY) return [x + w, y + r + d]
    d -= straightY
    if (d < cornerLen) {
      const a = (d / cornerLen) * (Math.PI / 2)
      return [x + w - r + Math.cos(a) * r, y + h - r + Math.sin(a) * r]
    }
    d -= cornerLen
    if (d < straightX) return [x + w - r - d, y + h]
    d -= straightX
    if (d < cornerLen) {
      const a = Math.PI / 2 + (d / cornerLen) * (Math.PI / 2)
      return [x + r + Math.cos(a) * r, y + h - r + Math.sin(a) * r]
    }
    d -= cornerLen
    if (d < straightY) return [x, y + h - r - d]
    d -= straightY
    const a = Math.PI + (d / cornerLen) * (Math.PI / 2)
    return [x + r + Math.cos(a) * r, y + r + Math.sin(a) * r]
  }

  // Interior structured micro-dot matrix (dissolves smoothly into the frosted glass card!)
  const cols = 12
  const rows = 7
  const cellIdx = Math.floor(seed * cols * rows)
  const gx = (cellIdx % cols + 0.5) / cols
  const gy = (Math.floor(cellIdx / cols) + 0.5) / rows
  return [x + 14 + gx * (w - 28), y + 14 + gy * (h - 28)]
}

export class HandToCardFlowEngine {
  constructor(canvasEl, cards) {
    this.canvas = canvasEl
    this.ctx = canvasEl.getContext('2d')
    this.cards = cards
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.width = window.innerWidth
    this.height = window.innerHeight

    // Live 3D source vertex pools (updated once roman-statue-points.bin loads)
    this.sources = {
      rightHand: [new THREE.Vector3(-1.62, 1.78, 0.34)],
      leftHand: [new THREE.Vector3(0.96, 0.25, 0.14)],
      rightFoot: [new THREE.Vector3(-0.34, -2.92, 0.18)],
    }

    // Pre-allocate 230 light-blue flow particles per card (~1,380 particles total)
    this.palette = [
      '72, 168, 247',  // #48a8f7 crisp Everi sky
      '115, 197, 255', // #73c5ff luminous light blue
      '156, 217, 255', // #9cd9ff airy ice blue
      '194, 233, 255', // #c2e9ff pale glow
    ]

    this.streams = cards.map((card, cIdx) => {
      const count = 230
      const particles = []
      for (let i = 0; i < count; i++) {
        const s1 = hash1(cIdx * 997 + i * 1.37)
        const s2 = hash1(cIdx * 571 + i * 2.19)
        const s3 = hash1(cIdx * 313 + i * 3.71)
        const s4 = hash1(cIdx * 179 + i * 5.13)
        particles.push({
          srcIndexSeed: s1,
          isPerimeter: i < 150, // 150 dots assemble the exact rounded border; 80 fill the interior dot matrix!
          targetU: (i / 150) + (s2 - 0.5) * 0.015,
          interiorSeed: s3,
          delay: s2 * 0.42, // staggered departure from hand fingertips
          arcBulge: (s4 - 0.5) * 150,
          arcLift: -30 - s1 * 85,
          size: 1.5 + s3 * 2.1,
          rgb: this.palette[Math.floor(s4 * this.palette.length) % this.palette.length],
          css: `rgb(${this.palette[Math.floor(s4 * this.palette.length) % this.palette.length]})`,
          pulsePhase: s1 * Math.PI * 2,
        })
      }
      return { card, particles }
    })

    this._tmp3 = new THREE.Vector3()
    this.resize()
  }

  setSourcePools(pools) {
    if (pools.rightHand?.length) this.sources.rightHand = pools.rightHand
    if (pools.leftHand?.length) this.sources.leftHand = pools.leftHand
    if (pools.rightFoot?.length) this.sources.rightFoot = pools.rightFoot
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.width = window.innerWidth
    this.height = window.innerHeight
    this.canvas.width = Math.round(this.width * this.dpr)
    this.canvas.height = Math.round(this.height * this.dpr)
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
  }

  _project3D(localVec, pivot, camera) {
    this._tmp3.copy(localVec)
    pivot.localToWorld(this._tmp3)
    this._tmp3.project(camera)
    return [
      (this._tmp3.x * 0.5 + 0.5) * this.width,
      (-this._tmp3.y * 0.5 + 0.5) * this.height,
      this._tmp3.z,
    ]
  }

  /**
   * Renders the glowing light-blue dots flowing out of the sculpture's real hands & foot
   * directly into each active Everi Info Card's screen rectangle + 21st.dev Animated Beam!
   */
  render(cardStates, pivot, camera, timeSec, hideAll = false) {
    const ctx = this.ctx
    const anyActive = !hideAll && cardStates.some((st) => st && st.flowProgress > 0.005)
    if (!anyActive && this._wasEmpty) return
    ctx.clearRect(0, 0, this.width, this.height)
    this._wasEmpty = !anyActive
    if (!anyActive) return

    for (let s = 0; s < this.streams.length; s++) {
      const { card, particles } = this.streams[s]
      const st = cardStates[s]
      if (!st || st.flowProgress <= 0.005) continue

      // Source pool: Arm cards (01..04) stream from BOTH full augmented arms; Leg cards (05..06) stream from the right leg/foot!
      const pool =
        card.source === 'leg'
          ? this.sources.rightFoot
          : card.col === 0
            ? this.sources.rightHand
            : this.sources.leftHand

      // Project anchor centroid of this hand/foot for the 21st.dev Animated Beam
      const hub3D = pool[0]
      const [hubX, hubY] = this._project3D(hub3D, pivot, camera)

      const { left, top, width, height, flowProgress, cardVis } = st
      const edgeX = card.side === 'left' ? left + width : left
      const edgeY = top + height * 0.44

      // 1. 21st.dev Animated Beam active while data is actively flowing from the dissolving limb -> card,
      //    then fades cleanly out once the limb has 100% converted into the card (nothing remains on the limb!)
      const beamAlpha = smoothstep(0.05, 0.38, flowProgress) * (1 - smoothstep(0.76, 0.98, cardVis))
      if (beamAlpha > 0.01 && this.width > 960) {
        const ctrlX = hubX + (edgeX - hubX) * 0.5
        const ctrlY = Math.min(hubY, edgeY) - 48

        // Soft static base guide arc
        ctx.save()
        ctx.beginPath()
        ctx.moveTo(hubX, hubY)
        ctx.quadraticCurveTo(ctrlX, ctrlY, edgeX, edgeY)
        ctx.strokeStyle = `rgba(115, 197, 255, ${(0.24 * beamAlpha).toFixed(3)})`
        ctx.lineWidth = 1.4
        ctx.stroke()

        // Animated light-blue comet pulse traveling from hand -> card along the beam!
        const pulseT = (timeSec * 0.55 + s * 0.31) % 1
        const pTail = Math.max(0, pulseT - 0.22)
        const steps = 14
        ctx.beginPath()
        for (let k = 0; k <= steps; k++) {
          const u = pTail + (pulseT - pTail) * (k / steps)
          const inv = 1 - u
          const bx = inv * inv * hubX + 2 * inv * u * ctrlX + u * u * edgeX
          const by = inv * inv * hubY + 2 * inv * u * ctrlY + u * u * edgeY
          if (k === 0) ctx.moveTo(bx, by)
          else ctx.lineTo(bx, by)
        }
        const grad = ctx.createLinearGradient(hubX, hubY, edgeX, edgeY)
        grad.addColorStop(0, `rgba(156, 217, 255, 0)`)
        grad.addColorStop(0.5, `rgba(72, 168, 247, ${(0.85 * beamAlpha).toFixed(3)})`)
        grad.addColorStop(1, `rgba(194, 233, 255, ${(0.95 * beamAlpha).toFixed(3)})`)
        ctx.strokeStyle = grad
        ctx.lineWidth = 2.6
        ctx.lineCap = 'round'
        ctx.stroke()

        // Glowing hand origin telemetry node
        ctx.beginPath()
        ctx.arc(hubX, hubY, 4.2, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(72, 168, 247, ${(0.9 * beamAlpha).toFixed(3)})`
        ctx.fill()
        ctx.beginPath()
        ctx.arc(hubX, hubY, 9.5, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(115, 197, 255, ${(0.22 * beamAlpha).toFixed(3)})`
        ctx.fill()
        ctx.restore()
      }

      // 2. Flowing Light-Blue Data Dots pouring out of the real 3D hand -> assembling the card!
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i]
        const localT = clamp01((flowProgress - pt.delay * 0.55) / (1 - pt.delay * 0.55))
        if (localT <= 0.004) continue

        // Smooth cubic ease for fluid scroll-driven flow from hand to card
        const e = localT * localT * (3 - 2 * localT)

        // Exact 3D source vertex inside the real sculpted hand/foot
        const src3D = pool[Math.floor(pt.srcIndexSeed * pool.length) % pool.length]
        const [ox, oy] = this._project3D(src3D, pivot, camera)

        // Exact target pixel ON the card's rounded rectangle perimeter or dot-matrix interior
        const [tx, ty] = sampleCardTarget(
          pt.targetU,
          pt.isPerimeter,
          left,
          top,
          width,
          height,
          20,
          pt.interiorSeed
        )

        // Curved river arc control point between hand and card
        const cx = (ox + tx) * 0.5 + pt.arcBulge * (1 - e * 0.4)
        const cy = (oy + ty) * 0.5 + pt.arcLift

        const inv = 1 - e
        const px = inv * inv * ox + 2 * inv * e * cx + e * e * tx
        const py = inv * inv * oy + 2 * inv * e * cy + e * e * ty

        // Velocity trail while dots are mid-flight (e in 0.08..0.88) so the flow direction is visually unmistakable!
        const inFlight = Math.sin(e * Math.PI)
        // Once card is fully materialized (cardVis ~ 1), interior dots dissolve gently into the glass surface
        // while perimeter dots sparkle subtly along the card's light-blue border!
        let alpha
        if (pt.isPerimeter) {
          alpha = smoothstep(0.0, 0.14, e) * (1 - cardVis * 0.52)
        } else {
          alpha = smoothstep(0.0, 0.14, e) * (1 - smoothstep(0.35, 0.92, cardVis))
        }
        if (alpha <= 0.015) continue

        // Draw delicate light-blue velocity streak while flowing across screen.
        // Colour strings are precomputed; alpha goes through globalAlpha so no
        // strings are built per particle per frame (avoids GC hitches on scroll).
        if (inFlight > 0.15) {
          const ePrev = Math.max(0, e - 0.048)
          const invP = 1 - ePrev
          const prevX = invP * invP * ox + 2 * invP * ePrev * cx + ePrev * ePrev * tx
          const prevY = invP * invP * oy + 2 * invP * ePrev * cy + ePrev * ePrev * ty
          ctx.globalAlpha = alpha * 0.38 * inFlight
          ctx.beginPath()
          ctx.moveTo(prevX, prevY)
          ctx.lineTo(px, py)
          ctx.strokeStyle = pt.css
          ctx.lineWidth = pt.size * 0.85
          ctx.lineCap = 'round'
          ctx.stroke()
        }

        // Draw luminous light-blue circular dot
        const r = pt.size * (0.85 + 0.35 * inFlight)
        ctx.globalAlpha = Math.min(0.95, alpha)
        ctx.beginPath()
        ctx.arc(px, py, r, 0, Math.PI * 2)
        ctx.fillStyle = pt.css
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
  }
}

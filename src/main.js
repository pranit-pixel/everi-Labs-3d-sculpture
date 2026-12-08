import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import './style.css'
import { loadVenusEnsemble } from './venusScene.js'
import { HandToCardFlowEngine } from './flowEngine.js'
import { EVERI_CARDS } from './works.js'

const $ = (sel) => document.querySelector(sel)
const $$ = (sel) => [...document.querySelectorAll(sel)]

const canvas = $('#c')
const flowCanvas = $('#flow-canvas')
const loaderEl = $('#loader')
const loaderTxt = $('#loader-txt')
const sigEl = $('#sig')
const sigPath = $('#sig-path')
const sigGlow = $('#sig-glow')
const boxEl = $('#box')
const hudEl = $('#hud')
const clockEl = $('#clock')
const nowI = $('#now-i')
const nowT = $('#now-t')
const nowS = $('#now-s')
const flyCount = $('#fly-count')
const depthFill = $('#depth-fill')
const copyToast = $('#copy-toast')
const menuBtn = $('#menu-btn')
const mnav = $('#mnav')
const cardsRoot = $('#data-cards-root')

const flowEngine = new HandToCardFlowEngine(flowCanvas, EVERI_CARDS)

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// ---------------------------------------------------------------------------
// Live clock
// ---------------------------------------------------------------------------
function updateClock() {
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    clockEl.textContent = `${fmt.format(new Date())} PT`
  } catch {
    const d = new Date()
    clockEl.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
}
updateClock()
setInterval(updateClock, 15000)

// ---------------------------------------------------------------------------
// Three.js Renderer & Bright Museum Daylight + Everi Ice-Blue Skylight Rig
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
})
renderer.setClearColor(0x000000, 0)
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.04
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap

const scene = new THREE.Scene()
scene.background = null

// Studio daylight environment for lifelike honed marble scattering & subtle specular highlights
const pmrem = new THREE.PMREMGenerator(renderer)
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
scene.environment = envTex
scene.environmentIntensity = 0.36

const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 100)
camera.position.set(0, 2.42, 6.05)

// Bright gallery daylight hemisphere (crisp white zenith, subtle cool Everi shadow bounce)
const hemi = new THREE.HemisphereLight(0xffffff, 0xc8daf0, 0.72)
scene.add(hemi)

// Primary warm-sunlight sculptural key light from upper front-right (carves marble drapery folds)
const keyLight = new THREE.DirectionalLight(0xfff8ef, 2.35)
keyLight.position.set(4.6, 5.8, 5.0)
keyLight.castShadow = true
keyLight.shadow.mapSize.set(2048, 2048)
keyLight.shadow.camera.near = 1
keyLight.shadow.camera.far = 22
keyLight.shadow.camera.left = -4
keyLight.shadow.camera.right = 4
keyLight.shadow.camera.top = 5.5
keyLight.shadow.camera.bottom = -5.5
keyLight.shadow.bias = -0.0004
keyLight.shadow.normalBias = 0.018
scene.add(keyLight)

// Cool Everi ice-blue architectural rim light from back-left (links marble to Everi palette!)
const rimLight = new THREE.DirectionalLight(0x9bc8f5, 1.35)
rimLight.position.set(-4.8, 3.0, -3.5)
scene.add(rimLight)

// Gentle front-left museum fill so shadows remain luminous marble grey, never harsh black
const fillLight = new THREE.DirectionalLight(0xeef5ff, 0.65)
fillLight.position.set(-3.2, -0.5, 3.6)
scene.add(fillLight)

// Pivot group holding the Louvre Venus de Milo marble scan + Point-Cloud Arm & Leg
const sculpturePivot = new THREE.Group()
scene.add(sculpturePivot)

let anchors = {
  head: new THREE.Vector3(-0.14, 3.02, 0.34),
  rightArm: new THREE.Vector3(-0.80, 0.72, 0.54),
  leftArm: new THREE.Vector3(1.04, 0.78, 0.22),
  leg: new THREE.Vector3(0.48, -2.25, 0.84),
}
let venusMeshGroup = null

const ensemble = loadVenusEnsemble((prog) => {
  if (loaderTxt) loaderTxt.textContent = `Loading marble scan · ${Math.round(prog * 100)}%`
})
sculpturePivot.add(ensemble.root)

ensemble.promise
  .then((loaded) => {
    anchors = loaded.anchors
    venusMeshGroup = loaded.root
    if (loaded.handSources) flowEngine.setSourcePools(loaded.handSources)
    setTimeout(() => {
      loaderEl.classList.add('done')
      initSignatureReveal()
    }, reducedMotion ? 80 : 320)
  })
  .catch((err) => {
    console.error('Failed to load Venus GLB:', err)
    loaderEl.classList.add('done')
  })

// ---------------------------------------------------------------------------
// State: STRICTLY STILL WHEN CURSOR IS UP / NOT SCROLLING!
//   - Zero auto-rotation
//   - Zero idle mouse-hover drift
//   - Rotates & descends smoothly ONLY while scrolling (or dragging while cursor is down)
// ---------------------------------------------------------------------------
const state = {
  scrollTarget: 0,       // 0.0 (hero bust) .. 1.0 (bottom prosthetic leg & plinth)
  scrollCurrent: 0,
  dragAngle: 0,          // manual horizontal rotation only while pointer is down
  dragTarget: 0,
  isDragging: false,
  dragStartX: 0,
  dragMoved: 0,
  mouseScreenX: -999,
  mouseScreenY: -999,
  activeView: '',
  activeWorkId: EVERI_CARDS[0].id,
  activeFlyIndex: 0,
  cameraShiftX: 0,
  hoveredPart: null,
  hoveredLabel: '',
}

const raycaster = new THREE.Raycaster()
const pointerNDC = new THREE.Vector2(-9, -9)
const tmpVec = new THREE.Vector3()
const tmpRightArmScreen = new THREE.Vector3()
const tmpLeftArmScreen = new THREE.Vector3()
const tmpLegScreen = new THREE.Vector3()

function clamp01(v) {
  return Math.max(0, Math.min(1, v))
}

function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

// Write an inline style only when its value changes (avoids per-frame style recalcs).
function setStyle(el, prop, value) {
  const cache = el._styleCache || (el._styleCache = {})
  if (cache[prop] === value) return
  cache[prop] = value
  el.style[prop] = value
}

// ---------------------------------------------------------------------------
// Signature SVG Stroke Reveal
// ---------------------------------------------------------------------------
function initSignatureReveal() {
  if (!sigPath || !sigGlow) return
  const len = sigPath.getTotalLength()
  ;[sigPath, sigGlow].forEach((p) => {
    p.style.strokeDasharray = `${len} ${len}`
    p.style.strokeDashoffset = reducedMotion ? '0' : `${len}`
  })
  if (reducedMotion) return
  requestAnimationFrame(() => {
    setTimeout(() => {
      ;[sigPath, sigGlow].forEach((p) => {
        p.style.transition = 'stroke-dashoffset 2.0s cubic-bezier(0.22, 1, 0.36, 1)'
        p.style.strokeDashoffset = '0'
      })
    }, 120)
  })
}

// ---------------------------------------------------------------------------
// Build 21st.dev Spotlight + Border-Beam Everi Info Cards
// ---------------------------------------------------------------------------
const cardElements = []
const sparkPatterns = [
  [38, 52, 46, 68, 74, 88, 94],
  [44, 62, 78, 86, 92, 98, 100],
  [30, 48, 55, 72, 84, 92, 96],
  [92, 82, 70, 56, 44, 36, 28],
  [35, 58, 76, 84, 94, 96, 100],
  [42, 56, 68, 76, 86, 94, 100],
]

EVERI_CARDS.forEach((card, idx) => {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'data-card'
  btn.dataset.id = card.id
  btn.dataset.side = card.side
  const barsHtml = (sparkPatterns[idx % sparkPatterns.length])
    .map((h) => `<i style="height:${h}%"></i>`)
    .join('')

  btn.innerHTML = `
    <div class="dc-top">
      <span class="dc-eyebrow"><span class="dc-dot"></span>${card.eyebrow}</span>
      <span class="dc-metric-box">${card.metric}</span>
    </div>
    <h3 class="dc-title">${card.title}</h3>
    <p class="dc-desc">${card.shortDesc}</p>
    <div class="dc-bars" aria-hidden="true">${barsHtml}</div>
    <div class="dc-foot">
      <span>${card.metricLabel}</span>
      <span class="dc-cta">Inspect module →</span>
    </div>
  `
  // 21st.dev pointer-following spotlight glow
  btn.addEventListener('pointermove', (e) => {
    const r = btn.getBoundingClientRect()
    btn.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`)
    btn.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`)
  })
  btn.addEventListener('click', () => {
    state.scrollTarget = card.scrollStop
    openProject(card.id)
  })
  cardsRoot.appendChild(btn)
  cardElements.push({ card, el: btn })
})

// ---------------------------------------------------------------------------
// Populate Platform List & Drawer Views
// ---------------------------------------------------------------------------
const selList = $('#sel-list')
EVERI_CARDS.forEach((w) => {
  const li = document.createElement('li')
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'sel-item'
  btn.innerHTML = `
    <img src="${w.thumb}" alt="${w.title}" loading="lazy" />
    <span>
      <span class="t">${w.title}</span>
      <span class="k">${w.kind}</span>
    </span>
    <span class="n">${w.num}</span>
  `
  btn.addEventListener('click', () => {
    state.scrollTarget = w.scrollStop
    openProject(w.id)
  })
  li.appendChild(btn)
  selList.appendChild(li)
})

function updateNavActive() {
  $$('.col-nav button').forEach((b) => b.classList.remove('is-active'))
  if (state.activeView === 'selected') $('#selected-open')?.classList.add('is-active')
  if (state.activeView === 'about') $('#about-open')?.classList.add('is-active')
  if (state.activeView === 'contact') $('#contact-open')?.classList.add('is-active')
  if (!state.activeView && state.scrollTarget > 0.08) $('#work-open')?.classList.add('is-active')
}

function setDrawer(view) {
  state.activeView = view
  boxEl.setAttribute('data-view', view)
  document.body.classList.toggle('boxed', Boolean(view))
  document.body.classList.toggle('side', view === 'about' || view === 'contact')
  closeMobileNav()
  updateNavActive()

  const url = new URL(window.location.href)
  url.searchParams.delete('open')
  url.searchParams.delete('work')
  if (view === 'about' || view === 'contact' || view === 'selected') {
    url.searchParams.set('open', view)
  } else if (view === 'project' && state.activeWorkId) {
    url.searchParams.set('work', state.activeWorkId)
  }
  try {
    history.replaceState(null, '', url.toString())
  } catch {}
}

function openProject(workId) {
  const work = EVERI_CARDS.find((w) => w.id === workId) || EVERI_CARDS[0]
  state.activeWorkId = work.id

  $('#proj-kind').textContent = `${work.eyebrow} · ${work.metric} ${work.metricLabel}`
  $('#proj-title').textContent = work.title
  $('#proj-desc').textContent = work.desc

  const projUrl = $('#proj-url')
  if (work.url) {
    projUrl.href = work.url
    projUrl.hidden = false
  } else {
    projUrl.hidden = true
  }

  const gal = $('#proj-gallery')
  gal.innerHTML = ''
  work.gallery.forEach((src, idx) => {
    const fig = document.createElement('figure')
    const img = document.createElement('img')
    img.src = src
    img.alt = `${work.title} preview ${idx + 1}`
    fig.appendChild(img)
    gal.appendChild(fig)
  })

  $('#proj-scroll').scrollTop = 0
  setDrawer('project')
}

function goHome() {
  setDrawer('')
  state.scrollTarget = 0
}

function beginDescent() {
  setDrawer('')
  state.scrollTarget = Math.max(state.scrollTarget, 0.28)
}

// Mobile nav
function closeMobileNav() {
  mnav.classList.remove('open')
  menuBtn.setAttribute('aria-expanded', 'false')
}

menuBtn.addEventListener('click', () => {
  const open = mnav.classList.toggle('open')
  menuBtn.setAttribute('aria-expanded', String(open))
})

$$('[data-mnav]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.mnav
    closeMobileNav()
    if (target === 'work') beginDescent()
    else setDrawer(target)
  })
})

// UI controls
$('#home').addEventListener('click', (e) => {
  e.preventDefault()
  goHome()
})
$('#start')?.addEventListener('click', beginDescent)
$('#back').addEventListener('click', goHome)
$('#sel-descend').addEventListener('click', beginDescent)

$('#selected-open').addEventListener('click', () => setDrawer(state.activeView === 'selected' ? '' : 'selected'))
$('#work-open').addEventListener('click', beginDescent)
$('#about-open').addEventListener('click', () => setDrawer(state.activeView === 'about' ? '' : 'about'))
$('#contact-open').addEventListener('click', () => setDrawer(state.activeView === 'contact' ? '' : 'contact'))

$$('.col-go').forEach((el) => {
  el.addEventListener('click', (e) => {
    if (e.target.closest('a')) return
    setDrawer('about')
  })
})
$$('[data-close]').forEach((btn) => btn.addEventListener('click', () => setDrawer('')))
$$('[data-open-contact]').forEach((btn) => btn.addEventListener('click', () => setDrawer('contact')))

$('#now-btn').addEventListener('click', () => {
  const w = EVERI_CARDS[state.activeFlyIndex] || EVERI_CARDS[0]
  openProject(w.id)
})

let toastTimer = 0
$('#copy-link').addEventListener('click', async () => {
  const btn = $('#copy-link')
  try {
    await navigator.clipboard.writeText(window.location.href)
  } catch {}
  btn.classList.add('done')
  btn.querySelector('span').textContent = 'Copied'
  copyToast.classList.add('on')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    btn.classList.remove('done')
    btn.querySelector('span').textContent = 'Copy link'
    copyToast.classList.remove('on')
  }, 1800)
})

const cform = $('#cform')
const cdone = $('#c-done')
cform.addEventListener('submit', (e) => {
  e.preventDefault()
  cform.classList.add('tried')
  if (!cform.checkValidity()) return
  cform.hidden = true
  cdone.hidden = false
})
$('#c-reset').addEventListener('click', () => {
  cform.reset()
  cform.classList.remove('tried')
  cdone.hidden = true
  cform.hidden = false
})

// ---------------------------------------------------------------------------
// Scroll Wheel, Touch & Pointer Drag (Cursor Up = 100% STILL!)
// ---------------------------------------------------------------------------
window.addEventListener(
  'wheel',
  (e) => {
    if (e.target.closest('.box')) return
    e.preventDefault()
    const delta = e.deltaMode === 1 ? e.deltaY * 28 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY
    state.scrollTarget = clamp01(state.scrollTarget + delta * 0.00022)
    updateNavActive()
  },
  { passive: false }
)

let touchStartY = 0
let touchDragging = false

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return
  state.isDragging = true
  state.dragStartX = e.clientX
  state.dragMoved = 0
  touchStartY = e.clientY
  touchDragging = e.pointerType !== 'mouse'
  canvas.classList.add('dragging')
})

window.addEventListener('pointermove', (e) => {
  const nx = (e.clientX / window.innerWidth) * 2 - 1
  const ny = -(e.clientY / window.innerHeight) * 2 + 1
  state.mouseScreenX = e.clientX
  state.mouseScreenY = e.clientY
  pointerNDC.set(nx, ny)

  // ONLY rotate when pointer button is DOWN! When cursor is up, statue stays 100% still!
  if (state.isDragging) {
    const dx = e.clientX - state.dragStartX
    state.dragStartX = e.clientX
    state.dragMoved += Math.abs(dx)
    state.dragTarget += dx * 0.0075

    if (touchDragging) {
      const dy = touchStartY - e.clientY
      touchStartY = e.clientY
      state.scrollTarget = clamp01(state.scrollTarget + dy * 0.0014)
    }
  }
})

window.addEventListener('pointerup', (e) => {
  const wasClick = state.isDragging && state.dragMoved < 6
  state.isDragging = false
  touchDragging = false
  canvas.classList.remove('dragging')

  if (wasClick && e.target === canvas && state.hoveredPart) {
    if (state.hoveredPart === 'arm-prosthetic') {
      state.scrollTarget = EVERI_CARDS[0].scrollStop
      openProject(EVERI_CARDS[0].id)
    } else if (state.hoveredPart === 'leg-prosthetic') {
      state.scrollTarget = EVERI_CARDS[3].scrollStop
      openProject(EVERI_CARDS[3].id)
    }
  }
})

window.addEventListener('pointercancel', () => {
  state.isDragging = false
  touchDragging = false
  canvas.classList.remove('dragging')
})

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.activeView) setDrawer('')
    closeMobileNav()
    return
  }
  if (e.target.closest('input, textarea')) return
  if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
    e.preventDefault()
    state.scrollTarget = clamp01(state.scrollTarget + (e.key === 'ArrowDown' ? 0.06 : 0.14))
  } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
    e.preventDefault()
    state.scrollTarget = clamp01(state.scrollTarget - (e.key === 'ArrowUp' ? 0.06 : 0.14))
  } else if (e.key === 'Home') {
    goHome()
  } else if (e.key === 'End') {
    state.scrollTarget = 1
  }
})

// Restore query params
const initParams = new URLSearchParams(window.location.search)
if (initParams.get('work')) {
  const w = EVERI_CARDS.find((item) => item.id === initParams.get('work'))
  if (w) {
    state.scrollTarget = w.scrollStop
    openProject(w.id)
  }
} else if (['about', 'contact', 'selected'].includes(initParams.get('open'))) {
  setDrawer(initParams.get('open'))
}

// ---------------------------------------------------------------------------
// Resize
// ---------------------------------------------------------------------------
function onResize() {
  const w = window.innerWidth
  const h = window.innerHeight
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  renderer.setSize(w, h, false)
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  renderer.setPixelRatio(dpr)
  ensemble.armDotMat.uniforms.uPixelRatio.value = dpr
  ensemble.legDotMat.uniforms.uPixelRatio.value = dpr
  flowEngine.resize()
  for (const { el } of cardElements) el._measured = false
}
window.addEventListener('resize', onResize)
onResize()
// Web fonts change card heights once they arrive; re-measure then.
document.fonts?.ready.then(() => {
  for (const { el } of cardElements) el._measured = false
})

// ---------------------------------------------------------------------------
// Update 21st.dev Floating Cards + Pixel-Exact Hand-to-Card Dot Flow Conversion!
// ---------------------------------------------------------------------------
function updateFloatingCards(p, timeSec) {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const isNarrow = vw <= 960
  const pad = Math.max(20, Math.min(48, vw * 0.036))
  const gap = 16

  // Left-stage 2x2 Bento dimensions (occupies left ~53% of viewport while sculpture stands unobstructed on right!)
  const bentoAreaW = Math.min(760, vw * 0.54 - pad)
  const armCardW = isNarrow ? Math.min(340, vw - pad * 2) : Math.floor((bentoAreaW - gap) / 2)
  // Right-stage stacked cards for the leg section (occupies right ~46% while sculpture sweeps to the left!)
  const legCardW = isNarrow ? Math.min(340, vw - pad * 2) : Math.min(420, Math.floor(vw * 0.36))

  const flowStates = []

  for (let i = 0; i < cardElements.length; i++) {
    const { card, el } = cardElements[i]

    const flowEnter = smoothstep(card.scrollStart - 0.09, card.scrollPeak - 0.02, p)
    const flowExit = card.scrollEnd > 1.0 ? 1.0 : 1.0 - smoothstep(card.scrollPeak + 0.14, card.scrollEnd + 0.04, p)
    const flowProgress = clamp01(flowEnter * flowExit)

    // 21st.dev spring-lift crystallization right out of the converged light-blue dots
    const cardVis = smoothstep(0.38, 0.84, flowProgress)

    // Only touch width / measure when it actually changes: writing a style and
    // reading offsetWidth in the same frame forced a full layout per card per frame.
    const targetW = card.source === 'arm' ? armCardW : legCardW
    const wantW = isNarrow ? '' : `${targetW}px`
    if (el._wantW !== wantW) {
      el._wantW = wantW
      el.style.width = wantW
      el._measured = false
    }
    if (!el._measured) {
      el._cardW = el.offsetWidth || targetW
      el._cardH = el.offsetHeight || 205
      el._measured = el.offsetWidth > 0
    }
    const cardW = el._cardW
    const cardH = el._cardH

    let leftPx
    let topPx
    if (isNarrow) {
      leftPx = (vw - cardW) * 0.5
      topPx = card.row === 1 ? vh * 0.52 : vh * 0.18
    } else if (card.source === 'arm') {
      // 2x2 21st.dev Bento Grid cleanly on the LEFT half while sculpture stands heroically on the RIGHT!
      leftPx = pad + card.col * (armCardW + gap)
      const gridTotalH = cardH * 2 + gap
      const gridStartY = Math.max(92, Math.min(vh - gridTotalH - 104, (vh - gridTotalH) * 0.48))
      topPx = gridStartY + card.row * (cardH + gap)
    } else {
      // 2 stacked 21st.dev Cards cleanly on the RIGHT half while sculpture sweeps across to the LEFT!
      leftPx = vw - legCardW - pad
      const stackTotalH = cardH * 2 + gap
      const stackStartY = Math.max(96, Math.min(vh - stackTotalH - 104, (vh - stackTotalH) * 0.48))
      topPx = stackStartY + card.row * (cardH + gap)
    }

    flowStates.push({
      left: leftPx,
      top: topPx,
      width: cardW,
      height: cardH,
      flowProgress,
      cardVis,
    })

    if (cardVis < 0.015 || state.activeView) {
      setStyle(el, 'opacity', '0')
      el.classList.remove('is-live')
      continue
    }

    // Authentic 21st.dev spring entrance: subtle 3D perspective pitch + directional slide from sculpture side + blur-to-sharp!
    const inv = 1 - cardVis
    const blurPx = inv * 6.0
    const tiltDeg = inv * 8.5
    const liftPx = inv * 22.0
    const slideX = (card.side === 'left' ? 1 : -1) * inv * 32.0
    const scale = 0.92 + cardVis * 0.08

    // Writes are skipped when nothing changed, so settled cards cost nothing.
    setStyle(el, 'left', `${leftPx.toFixed(1)}px`)
    setStyle(el, 'top', `${topPx.toFixed(1)}px`)
    setStyle(el, 'opacity', cardVis.toFixed(3))
    setStyle(el, 'filter', blurPx > 0.15 ? `blur(${blurPx.toFixed(1)}px)` : 'none')
    setStyle(
      el,
      'transform',
      `perspective(1000px) translate3d(${slideX.toFixed(1)}px, ${liftPx.toFixed(1)}px, 0) rotateX(${tiltDeg.toFixed(2)}deg) scale(${scale.toFixed(3)})`
    )
    el.classList.toggle('is-live', cardVis > 0.5)
  }

  flowEngine.render(flowStates, sculpturePivot, camera, timeSec, Boolean(state.activeView))
}

// ---------------------------------------------------------------------------
// Main Animation Loop
//   - Sculpture stays 100% STILL when cursor is up and not scrolling!
//   - Camera descends smoothly + sculpture rotates smoothly ONLY on scroll (or active drag)
//   - Prosthetic arm & leg cobalt data dots stream into floating Everi Info Cards!
// ---------------------------------------------------------------------------
let lastTime = performance.now()

function animate(now) {
  requestAnimationFrame(animate)
  const dt = Math.min(0.05, (now - lastTime) / 1000)
  lastTime = now

  // 1. Silky scroll & drag damping (settles completely to zero velocity when idle!)
  const smooth = 1 - Math.exp(-dt * 5.6)
  state.scrollCurrent = lerp(state.scrollCurrent, state.scrollTarget, smooth)
  if (Math.abs(state.scrollCurrent - state.scrollTarget) < 0.00005) {
    state.scrollCurrent = state.scrollTarget
  }

  state.dragAngle = lerp(state.dragAngle, state.dragTarget, 1 - Math.exp(-dt * 7.5))
  if (Math.abs(state.dragAngle - state.dragTarget) < 0.00005) {
    state.dragAngle = state.dragTarget
  }

  const p = state.scrollCurrent // 0.0 (hero bust) .. 1.0 (bottom prosthetic leg & plinth)

  // 2. FACING CAMERA AT TOP & BOTTOM, SMOOTHLY ROTATING AS YOU SCROLL (100% STILL WHEN CURSOR UP / IDLE!)
  const scrollRotation = p * Math.PI * 2.0
  sculpturePivot.rotation.y = scrollRotation + state.dragAngle

  // 3. 100% Full Augmented Arm & Full Augmented Leg Dissolve into Data!
  //    By p = 0.30, armMorph = 1.0 -> ENTIRE augmented arm has converted into the 4 Everi cards & NOTHING remains!
  //    By p = 0.84, legMorph = 1.0 -> ENTIRE augmented right leg/foot has converted into the lower cards & NOTHING remains!
  const armMorph = smoothstep(0.06, 0.30, p)
  const legMorph = smoothstep(0.58, 0.84, p)

  ensemble.armDotMat.uniforms.uMorph.value = armMorph
  ensemble.legDotMat.uniforms.uMorph.value = legMorph

  // 4. Camera descends + Awwwards / Apple Split-Stage Horizontal Choreography!
  //    - Hero (p=0): Sculpture DEAD CENTER (shiftX = 0)
  //    - Arm 4-Card Bento (p=0.14..0.56): Sculpture glides cleanly RIGHT (cameraShiftX = -1.28) so 4 cards fill LEFT 54%!
  //    - Leg Cards (p=0.62..1.00): Sculpture sweeps smoothly RIGHT -> LEFT (cameraShiftX = +1.18) so leg cards fill RIGHT!
  const isMobile = window.innerWidth <= 860
  const baseZ = isMobile ? 7.0 : 6.05
  const midPullback = Math.sin(p * Math.PI) * (isMobile ? 0.50 : 0.45)
  const targetCamZ = baseZ + midPullback - p * 0.45

  const targetCamY = lerp(2.42, -2.28, p)
  const targetLookY = lerp(2.12, -2.42, p)

  let stageShiftX = 0
  if (!isMobile) {
    if (state.activeView) {
      // Left drawer open -> keep sculpture cleanly on the right
      stageShiftX = -1.25
    } else {
      const toRight = smoothstep(0.06, 0.24, p)       // 0 -> 1: Center -> Right stage (sculpture on right, 4 cards on left)
      const rightToLeft = smoothstep(0.54, 0.74, p)   // 0 -> 1: Right -> Left stage (sculpture sweeps left, leg cards on right)
      stageShiftX = lerp(0, -1.28, toRight) + lerp(0, 2.46, rightToLeft)
    }
  }
  state.cameraShiftX = lerp(state.cameraShiftX, stageShiftX, 1 - Math.exp(-dt * 6.0))

  camera.position.x = lerp(camera.position.x, state.cameraShiftX, 1 - Math.exp(-dt * 6.5))
  camera.position.y = lerp(camera.position.y, targetCamY, 1 - Math.exp(-dt * 7))
  camera.position.z = lerp(camera.position.z, targetCamZ, 1 - Math.exp(-dt * 7))
  camera.lookAt(state.cameraShiftX, targetLookY, 0)

  // Key light glides down softly with camera height so both bust, arm, and leg marble look luminous
  keyLight.position.y = lerp(5.8, 0.8, p)

  // 5. Sync UI body state & bottom .flybar
  const away = p > 0.045
  const far = p > 0.09
  document.body.classList.toggle('away', away)
  document.body.classList.toggle('far', far)

  if (depthFill) depthFill.style.transform = `scaleX(${Math.max(0.04, p)})`

  let nearestIdx = 0
  let bestDist = Infinity
  for (let i = 0; i < EVERI_CARDS.length; i++) {
    const d = Math.abs(p - EVERI_CARDS[i].scrollStop)
    if (d < bestDist) {
      bestDist = d
      nearestIdx = i
    }
  }
  if (nearestIdx !== state.activeFlyIndex) {
    state.activeFlyIndex = nearestIdx
    const w = EVERI_CARDS[nearestIdx]
    nowI.textContent = w.indexLabel
    nowT.textContent = w.title
    nowS.textContent = w.kind
    flyCount.textContent = `${nearestIdx + 1} of ${EVERI_CARDS.length} stages`
  }

  // 6. Update floating 21st.dev Everi Info Cards + Hand-to-Card Light-Blue Dot Flow Canvas
  updateFloatingCards(p, now * 0.001)

  // 7. Softly mask the background signature behind Venus's marble head at hero
  if (!away && sigEl) {
    tmpVec.copy(anchors.head)
    sculpturePivot.localToWorld(tmpVec)
    tmpVec.project(camera)
    const hx = (tmpVec.x * 0.5 + 0.5) * window.innerWidth
    const hy = (-tmpVec.y * 0.5 + 0.5) * window.innerHeight
    sigEl.style.setProperty('--hx', `${hx.toFixed(1)}px`)
    sigEl.style.setProperty('--hy', `${hy.toFixed(1)}px`)
    sigEl.style.setProperty('--hrx', `${Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.24)}px`)
    sigEl.style.setProperty('--hry', `${Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.34)}px`)
  }

  // 8. Passive raycast tooltip HUD (doesn't move the statue — strictly read-only!)
  //    Raycasting a 120k-triangle mesh + 20k points is expensive, so only pick
  //    when the scene is at rest, the pointer has moved, and at most ~8x/second.
  const sceneMoving =
    state.scrollCurrent !== state.scrollTarget || state.dragAngle !== state.dragTarget || state.isDragging
  if (sceneMoving) {
    if (state.hoveredPart || hudEl.classList.contains('on')) {
      state.hoveredPart = null
      canvas.classList.remove('hot')
      hudEl.classList.remove('on')
    }
    pickState.dirty = true
  }
  if (!sceneMoving && pickState.dirty && now - pickState.last > 120) {
    pickState.dirty = false
    pickState.last = now
    pickHover()
  }

  renderer.render(scene, camera)
}

const pickState = { dirty: true, last: 0 }
window.addEventListener('pointermove', (e) => {
  pickState.dirty = true
  // Keep the tooltip glued to the cursor between (throttled) picks.
  if (hudEl.classList.contains('on')) {
    hudEl.style.left = `${e.clientX}px`
    hudEl.style.top = `${e.clientY}px`
  }
})

function pickHover() {
  if (
    venusMeshGroup &&
    !state.isDragging &&
    state.mouseScreenX > 0 &&
    !document.elementFromPoint(state.mouseScreenX, state.mouseScreenY)?.closest('.box, .topbar, .flybar, .hero-row, .data-card')
  ) {
    raycaster.params.Points.threshold = 0.14
    raycaster.setFromCamera(pointerNDC, camera)
    const hits = raycaster.intersectObject(venusMeshGroup, true)
    if (hits.length > 0) {
      const hitObj = hits[0].object
      state.hoveredPart = hitObj.userData.part || null
      state.hoveredLabel = hitObj.userData.label || ''
      canvas.classList.toggle('hot', state.hoveredPart === 'arm-prosthetic' || state.hoveredPart === 'leg-prosthetic')
      if (state.hoveredLabel) {
        hudEl.textContent = state.hoveredLabel
        hudEl.style.left = `${state.mouseScreenX}px`
        hudEl.style.top = `${state.mouseScreenY}px`
        hudEl.classList.add('on')
      }
    } else {
      state.hoveredPart = null
      canvas.classList.remove('hot')
      hudEl.classList.remove('on')
    }
  } else {
    state.hoveredPart = null
    canvas.classList.remove('hot')
    hudEl.classList.remove('on')
  }
}

requestAnimationFrame(animate)

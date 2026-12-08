import * as THREE from 'three'

// ---------------------------------------------------------------------------
// Flip triangles whose winding disagrees with their smooth vertex normals.
// About 4% of the scan's faces are wound inside-out; with front-face culling
// they vanish (white pinholes), with double-siding they render dark.
// ---------------------------------------------------------------------------
export function fixInvertedTriangles(geometry) {
  const index = geometry.index
  const pos = geometry.attributes.position
  const nor = geometry.attributes.normal
  if (!index || !pos || !nor) return 0

  const ix = index.array
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const ab = new THREE.Vector3()
  const ac = new THREE.Vector3()
  const face = new THREE.Vector3()
  const vn = new THREE.Vector3()
  const tmp = new THREE.Vector3()
  let flipped = 0

  for (let i = 0; i < ix.length; i += 3) {
    a.fromBufferAttribute(pos, ix[i])
    b.fromBufferAttribute(pos, ix[i + 1])
    c.fromBufferAttribute(pos, ix[i + 2])
    face.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a))
    vn.fromBufferAttribute(nor, ix[i])
      .add(tmp.fromBufferAttribute(nor, ix[i + 1]))
      .add(tmp.fromBufferAttribute(nor, ix[i + 2]))
    if (face.dot(vn) < 0) {
      const t = ix[i + 1]
      ix[i + 1] = ix[i + 2]
      ix[i + 2] = t
      flipped++
    }
  }
  if (flipped) index.needsUpdate = true
  return flipped
}

// ---------------------------------------------------------------------------
// Close the open cuts in the marble body (shoulders, knee, foot base, crown)
// so the sculpture reads as solid stone instead of showing the page through.
//
//   1. Find true hole edges (edges used by exactly one triangle).
//   2. Trace them into closed loops, one per hole.
//   3. Fill each loop with its minimum-area triangulation (Liepa / Barequet-
//      Sharir dynamic programme). Unlike a fan to the centroid this follows
//      non-planar rims smoothly and never throws shards outside the body.
// ---------------------------------------------------------------------------
const MAX_DP_LOOP = 400 // O(n^3); larger loops fall back to a centroid fan

export function capOpenBoundaries(geometry) {
  const index = geometry.index
  const pos = geometry.attributes.position
  if (!index || !pos) return geometry

  const idx = index.array
  const vCount = pos.count

  // Weld by position so UV/normal seams are not mistaken for holes.
  const weld = new Uint32Array(vCount)
  const keyToId = new Map()
  for (let i = 0; i < vCount; i++) {
    const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`
    let id = keyToId.get(k)
    if (id === undefined) {
      id = i
      keyToId.set(k, id)
    }
    weld[i] = id
  }

  // Undirected edge use counts, remembering the direction of the first use.
  const edgeCount = new Map()
  const edgeDir = new Map()
  for (let t = 0; t < idx.length; t += 3) {
    for (let j = 0; j < 3; j++) {
      const a = weld[idx[t + j]]
      const b = weld[idx[t + ((j + 1) % 3)]]
      if (a === b) continue
      const key = a < b ? a * vCount + b : b * vCount + a
      edgeCount.set(key, (edgeCount.get(key) || 0) + 1)
      if (!edgeDir.has(key)) edgeDir.set(key, [a, b])
    }
  }

  // Hole edges as an undirected graph. The scan's winding is inconsistent
  // along some rims, so loops are traced ignoring direction and each cap is
  // oriented afterwards by a majority vote of its rim edges.
  const adj = new Map()
  const holeDir = new Set() // "a,b" as wound in the existing triangle
  let holeEdges = 0
  for (const [key, c] of edgeCount) {
    if (c !== 1) continue
    const [a, b] = edgeDir.get(key)
    if (!adj.has(a)) adj.set(a, [])
    if (!adj.has(b)) adj.set(b, [])
    adj.get(a).push(b)
    adj.get(b).push(a)
    holeDir.add(a * vCount + b)
    holeEdges++
  }
  if (holeEdges === 0) return geometry

  const used = new Set()
  const ekey = (a, b) => (a < b ? a * vCount + b : b * vCount + a)
  const takeEdge = (v) => {
    for (const w of adj.get(v)) {
      const k = ekey(v, w)
      if (!used.has(k)) {
        used.add(k)
        return w
      }
    }
    return undefined
  }

  const loops = []
  for (const start of adj.keys()) {
    let first
    while ((first = takeEdge(start)) !== undefined) {
      const loop = [start]
      const seenAt = new Map([[start, 0]])
      let v = first
      while (v !== undefined && v !== start) {
        // Figure-eight through a non-manifold vertex: split off the inner loop.
        if (seenAt.has(v)) {
          const at = seenAt.get(v)
          const inner = loop.splice(at)
          for (const u of inner) seenAt.delete(u)
          if (inner.length >= 3) loops.push(inner)
        }
        seenAt.set(v, loop.length)
        loop.push(v)
        v = takeEdge(v)
      }
      if (loop.length >= 3) loops.push(loop)
    }
  }

  // Orient each loop so it runs the same way as the existing rim triangles.
  for (const loop of loops) {
    let votes = 0
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i]
      const b = loop[(i + 1) % loop.length]
      if (holeDir.has(a * vCount + b)) votes++
      else if (holeDir.has(b * vCount + a)) votes--
    }
    if (votes < 0) loop.reverse()
  }

  const normal = geometry.attributes.normal
  const uv = geometry.attributes.uv
  const color = geometry.attributes.color

  const newPos = []
  const newNor = []
  const newUv = []
  const newCol = []
  const newIdx = []
  let next = vCount

  const A = new THREE.Vector3()
  const B = new THREE.Vector3()
  const C = new THREE.Vector3()
  const ab = new THREE.Vector3()
  const ac = new THREE.Vector3()
  const cr = new THREE.Vector3()

  const triArea = (i, j, k, P) => {
    A.fromArray(P, i * 3)
    B.fromArray(P, j * 3)
    C.fromArray(P, k * 3)
    return cr.crossVectors(ab.subVectors(B, A), ac.subVectors(C, A)).length() * 0.5
  }

  for (const loop of loops) {
    const n = loop.length
    const P = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      P[i * 3] = pos.getX(loop[i])
      P[i * 3 + 1] = pos.getY(loop[i])
      P[i * 3 + 2] = pos.getZ(loop[i])
    }

    // Local triangles as [i, m, j] with i < m < j over the loop's order.
    const tris = []
    let extra = null // centroid for the fan fallback
    if (n === 3) {
      tris.push([0, 1, 2])
    } else if (n <= MAX_DP_LOOP) {
      const W = new Float64Array(n * n)
      const O = new Int32Array(n * n).fill(-1)
      for (let gap = 2; gap < n; gap++) {
        for (let i = 0; i + gap < n; i++) {
          const j = i + gap
          let best = Infinity
          let bestM = -1
          for (let m = i + 1; m < j; m++) {
            const w = W[i * n + m] + W[m * n + j] + triArea(i, m, j, P)
            if (w < best) {
              best = w
              bestM = m
            }
          }
          W[i * n + j] = best
          O[i * n + j] = bestM
        }
      }
      const stack = [[0, n - 1]]
      while (stack.length) {
        const [i, j] = stack.pop()
        if (j - i < 2) continue
        const m = O[i * n + j]
        tris.push([i, m, j])
        stack.push([i, m], [m, j])
      }
    } else {
      extra = new THREE.Vector3()
      for (let i = 0; i < n; i++) extra.add(A.fromArray(P, i * 3))
      extra.divideScalar(n)
      for (let i = 0; i < n; i++) tris.push([i, (i + 1) % n, -1])
    }

    // Duplicate rim vertices so caps get their own normals and the body's
    // smooth shading stays untouched. Normals: area-weighted cap faces.
    const base = next
    const capNormals = new Float32Array((n + 1) * 3)
    const local = (k) => (k === -1 ? n : k)
    const point = (k, v) => (k === -1 ? v.copy(extra) : v.fromArray(P, k * 3))

    const faces = []
    for (const [i, m, j] of tris) {
      // Existing triangles run loop[i] -> loop[i+1]; the cap must run the other way.
      const f = [j, m, i]
      point(f[0], A)
      point(f[1], B)
      point(f[2], C)
      cr.crossVectors(ab.subVectors(B, A), ac.subVectors(C, A))
      for (const k of f) {
        const L = local(k)
        capNormals[L * 3] += cr.x
        capNormals[L * 3 + 1] += cr.y
        capNormals[L * 3 + 2] += cr.z
      }
      faces.push(f)
    }

    const count = extra ? n + 1 : n
    for (let L = 0; L < count; L++) {
      const isCenter = L === n
      const src = isCenter ? -1 : loop[L]
      if (isCenter) newPos.push(extra.x, extra.y, extra.z)
      else newPos.push(P[L * 3], P[L * 3 + 1], P[L * 3 + 2])

      cr.fromArray(capNormals, L * 3)
      if (cr.lengthSq() < 1e-20 && normal && !isCenter) cr.fromBufferAttribute(normal, src)
      cr.normalize()
      newNor.push(cr.x, cr.y, cr.z)

      if (uv) {
        if (isCenter) newUv.push(uv.getX(loop[0]), uv.getY(loop[0]))
        else newUv.push(uv.getX(src), uv.getY(src))
      }
      if (color) {
        const s = isCenter ? loop[0] : src
        for (let c = 0; c < color.itemSize; c++) newCol.push(color.array[s * color.itemSize + c])
      }
    }
    next += count

    for (const f of faces) newIdx.push(base + local(f[0]), base + local(f[1]), base + local(f[2]))
  }

  if (newIdx.length === 0) return geometry

  const merge = (attr, extraArr, itemSize) => {
    const outArr = new Float32Array(attr.array.length + extraArr.length)
    outArr.set(attr.array, 0)
    outArr.set(extraArr, attr.array.length)
    return new THREE.BufferAttribute(outArr, itemSize)
  }

  geometry.setAttribute('position', merge(pos, newPos, 3))
  if (normal) geometry.setAttribute('normal', merge(normal, newNor, 3))
  if (uv) geometry.setAttribute('uv', merge(uv, newUv, 2))
  if (color) geometry.setAttribute('color', merge(color, newCol, color.itemSize))

  const outIdx = new Uint32Array(idx.length + newIdx.length)
  outIdx.set(idx, 0)
  outIdx.set(newIdx, idx.length)
  geometry.setIndex(new THREE.BufferAttribute(outIdx, 1))
  geometry.computeBoundingSphere()
  geometry.computeBoundingBox()

  geometry.userData.capLoops = loops.map((l) => l.length)
  geometry.userData.capTriangles = newIdx.length / 3
  return geometry
}

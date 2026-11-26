import * as T from 'three'

const columns = 9
const rows = 11
const height = 3.2
const thickness = 0.067
const stepTime = 1 / 120

export class Paper {
  constructor() {
    let seed = 21573
    const random = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    this.nodes = []
    this.edges = []
    this.hinges = []
    this.elapsed = 0
    const indices = []
    const uv = []
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const u =
          (x + (x === 0 || x === columns - 1 ? 0 : (random() - 0.5) * 0.5)) /
          (columns - 1)
        const v =
          (y + (y === 0 || y === rows - 1 ? 0 : (random() - 0.5) * 0.5)) /
          (rows - 1)
        const rest = new T.Vector3()
        this.nodes.push({
          rest,
          folded: new T.Vector3(),
          pos: rest.clone(),
          old: rest.clone(),
          x,
          y,
          u,
          v,
        })
        uv.push(u, 1 - v)
        if (x >= columns - 1 || y >= rows - 1) continue
        const a = y * columns + x,
          b = a + 1,
          c = a + columns,
          d = c + 1
        if (random() > 0.5) indices.push(a, c, d, a, d, b)
        else indices.push(a, c, b, b, c, d)
      }
    }
    const sides = new Map()
    for (let i = 0; i < indices.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j],
          b = indices[i + ((j + 1) % 3)],
          opposite = indices[i + ((j + 2) % 3)]
        const key = Math.min(a, b) * this.nodes.length + Math.max(a, b)
        if (sides.has(key))
          this.hinges.push(this.link(sides.get(key), opposite))
        else {
          sides.set(key, opposite)
          this.edges.push(this.link(a, b))
        }
      }
    }
    this.geometry = new T.BufferGeometry()
    this.geometry.setIndex(indices)
    this.positions = new T.BufferAttribute(
      new Float32Array(this.nodes.length * 3),
      3,
    ).setUsage(T.DynamicDrawUsage)
    this.geometry.setAttribute('position', this.positions)
    this.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    this.geometry.boundingSphere = new T.Sphere(new T.Vector3(), 6)
    this.material = new T.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0,
      side: T.DoubleSide,
      flatShading: true,
    })
    this.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.92, 0.88, 0.79);',
      )
    }
    const grain = document.createElement('canvas')
    grain.width = grain.height = 128
    const ctx = grain.getContext('2d')
    const data = ctx.createImageData(128, 128)
    for (let i = 0; i < data.data.length; i += 4) {
      const tone = 128 + random() * 105
      data.data.set([tone, tone, tone, 255], i)
    }
    ctx.putImageData(data, 0, 0)
    const fiber = new T.CanvasTexture(grain)
    fiber.wrapS = fiber.wrapT = T.RepeatWrapping
    fiber.repeat.set(5, 6)
    this.material.bumpMap = fiber
    this.material.bumpScale = 0.008
    this.mesh = new T.Mesh(this.geometry, this.material)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.customDepthMaterial = new T.MeshDepthMaterial({
      depthPacking: T.RGBADepthPacking,
      side: T.DoubleSide,
    })
    this.center = new T.Vector3()
    this.delta = new T.Vector3()
    const right = columns - 1,
      bottom = rows - 1
    this.gripIndices = [
      [0, 0],
      [right, 0],
      [0, bottom],
      [right, bottom],
      [0, 4],
      [right, 6],
      [3, 0],
      [5, bottom],
    ].map(([x, y]) => this.nodes[y * columns + x])
    this.sync()
  }

  link(a, b) {
    const left = this.nodes[a].pos,
      right = this.nodes[b].pos
    const length = left.distanceTo(right)
    return { left, right, length, original: length }
  }

  setPortrait({ image, outline, nose = { x: 0.5, y: 0.61 } }) {
    const width = (height * image.width) / image.height
    const uv = this.geometry.attributes.uv
    for (const [index, node] of this.nodes.entries()) {
      const v = T.MathUtils.lerp(0.019, 0.983, node.v)
      const intersections = []
      for (let i = 0; i < outline.length; i++) {
        const a = outline[i],
          b = outline[(i + 1) % outline.length]
        if ((a.y <= v && b.y > v) || (b.y <= v && a.y > v)) {
          intersections.push(
            T.MathUtils.lerp(a.x, b.x, (v - a.y) / (b.y - a.y)),
          )
        }
      }
      const left = intersections.length ? Math.min(...intersections) : 0.49
      const right = intersections.length ? Math.max(...intersections) : 0.51
      const u = T.MathUtils.lerp(left, right, node.u)
      const across = 2 * node.u - 1
      const center = 1 - Math.abs(across)
      const cheek = 0.14 * Math.sin(Math.PI * v) * Math.sin(Math.PI * node.u)
      const bridge =
        0.31 *
        Math.max(0, 1 - 5 * Math.abs(u - nose.x)) *
        Math.max(0, 1 - 5 * Math.abs(v - nose.y))
      const ridge =
        Math.sin(2.4 * node.x + 1.45 * node.y) *
        (0.05 + Math.abs(across) * 0.075)
      const relief =
        0.18 * center - 0.18 * Math.abs(across) + cheek + bridge + ridge
      node.rest.set((u - 0.5) * width, (0.5 - v) * height, relief * 0.44)
      const tuck = 0.97 - 0.14 * Math.abs(across)
      node.folded.set(
        node.rest.x * tuck,
        node.rest.y * 0.95 + 0.036 * Math.sin(node.x * 1.17 + node.y * 0.73),
        relief,
      )
      uv.setXY(index, u, 1 - v)
      node.pos.copy(node.rest)
    }
    uv.needsUpdate = true
    for (const link of [...this.edges, ...this.hinges])
      link.original = link.left.distanceTo(link.right)
    this.setTexture(image)
  }

  setTexture(canvas) {
    this.material.map?.dispose()
    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = 8
    this.material.map = texture
    this.material.needsUpdate = true
    this.reset()
  }

  reset() {
    this.elapsed = 0
    this.grab = null
    this.press = null
    this.fold = null
    this.pose = 'flat'
    this.activeUntil = 0
    for (const n of this.nodes) {
      n.pos.copy(n.rest)
      n.old.copy(n.rest)
    }
    for (const link of [...this.edges, ...this.hinges])
      link.length = link.original
    this.sync()
  }

  squeeze(time) {
    if (this.press || this.fold || this.grab) return
    if (this.pose === 'flat') {
      this.fold = { time, starts: this.nodes.map(({ pos }) => pos.clone()) }
      return 'fold'
    }
    this.press = {
      time,
      starts: this.gripIndices.map(({ pos }) => pos.clone()),
      phase: Math.random() * 8,
    }
    this.activeUntil = time + 3400
    // Break axial symmetry so the compressed sheet can buckle out of its plane.
    for (const n of this.nodes) {
      n.old.z -=
        0.018 * Math.sin(n.x * 1.8 + this.press.phase) * Math.cos(n.y * 0.67)
    }
    this.pose = 'crumpling'
    return 'crumple'
  }

  begin(face, point, time) {
    if (this.press || this.fold) return false
    const patch = [face.a, face.b, face.c].map((i) => this.nodes[i])
    this.grab = {
      patch,
      origins: patch.map((n) => n.pos.clone().sub(point)),
      start: point.clone(),
      supports: [...this.nodes]
        .sort(
          (a, b) =>
            b.pos.distanceToSquared(point) - a.pos.distanceToSquared(point),
        )
        .slice(0, 8)
        .map((node) => ({ node, anchor: node.pos.clone() })),
      target: point.clone(),
    }
    this.activeUntil = time + 1200
    return true
  }

  release(time) {
    this.grab = null
    this.activeUntil = time + 1750
  }

  solve(link, strength) {
    const { left, right, length } = link
    const difference = this.delta.subVectors(right, left)
    const distance = difference.length()
    if (distance < 1e-6) return
    difference.multiplyScalar(((distance - length) / distance) * strength * 0.5)
    left.add(difference)
    right.sub(difference)
  }

  separate() {
    // Keep distant parts of the sheet apart with a thin, grid-based point contact.
    const buckets = new Map()
    for (const n of this.nodes) {
      const x = Math.floor(n.pos.x / thickness),
        y = Math.floor(n.pos.y / thickness),
        z = Math.floor(n.pos.z / thickness)
      for (let dz = -1; dz <= 1; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const neighbors = buckets.get(
              x + dx + (y + dy) * 1024 + (z + dz) * 1048576,
            )
            if (!neighbors) continue
            for (const other of neighbors) {
              if (Math.abs(other.x - n.x) <= 1 && Math.abs(other.y - n.y) <= 1)
                continue
              const offset = this.delta.subVectors(n.pos, other.pos)
              const lengthSq = offset.lengthSq()
              if (lengthSq <= 1e-10 || lengthSq >= thickness * thickness)
                continue
              offset.multiplyScalar(0.5 * (thickness / Math.sqrt(lengthSq) - 1))
              n.pos.add(offset)
              other.pos.sub(offset)
            }
          }
        }
      }
      const key = x + y * 1024 + z * 1048576
      if (!buckets.has(key)) buckets.set(key, [])
      buckets.get(key).push(n)
    }
  }

  step(time) {
    const pressAge = this.press ? (time - this.press.time) / 1000 : 0
    if (pressAge > 1.42) {
      this.press = null
      this.pose = 'crumpled'
    }
    const squeeze = this.press ? T.MathUtils.smoothstep(pressAge, 0, 1.02) : 0
    const pressure = this.press
      ? 1 - T.MathUtils.smoothstep(pressAge, 1.26, 1.42)
      : 0
    for (const n of this.nodes) {
      const velocity = this.delta
        .subVectors(n.pos, n.old)
        .multiplyScalar(0.85)
        .clampLength(0, 0.14)
      n.old.copy(n.pos)
      n.pos.add(velocity)
      n.pos.z = Math.max(-0.64, n.pos.z)
    }
    for (let round = 0; round < 8; round++) {
      if (this.press) {
        this.gripIndices.forEach((n, i) => {
          const origin = this.press.starts[i]
          const phase = this.press.phase + 2.1 * i
          const scale = 1 - squeeze * (0.59 + 0.14 * Math.sin(phase))
          this.delta.set(
            origin.x * scale,
            origin.y * scale,
            origin.z + squeeze * 0.63 * Math.cos(phase),
          )
          n.pos.lerp(this.delta, pressure * 0.82)
        })
      }
      if (this.grab) {
        const { patch, origins, target } = this.grab
        for (const { node, anchor } of this.grab.supports)
          node.pos.lerp(anchor, 0.22)
        patch.forEach((n, i) =>
          n.pos.lerp(this.delta.copy(target).add(origins[i]), 0.53),
        )
      }
      for (const hinge of this.hinges) this.solve(hinge, 0.16)
      for (const edge of this.edges) this.solve(edge, 1)
      if (round === 3 || round === 7) this.separate()
    }
    // A sharp bend yields: the hinge keeps a shorter rest distance after release.
    for (const hinge of this.hinges) {
      const distance = hinge.left.distanceTo(hinge.right)
      if (distance < hinge.length * 0.81) {
        hinge.length = Math.max(
          hinge.original * 0.26,
          T.MathUtils.lerp(hinge.length, distance, 0.16),
        )
      }
    }
    if (!this.grab) {
      this.center.set(0, 0, 0)
      for (const n of this.nodes) this.center.add(n.pos)
      this.center.multiplyScalar(0.09 / this.nodes.length)
      for (const n of this.nodes) {
        n.pos.sub(this.center)
        n.old.sub(this.center)
      }
    }
  }

  update(time, dt) {
    if (this.fold) {
      const t = T.MathUtils.smoothstep(time - this.fold.time, 0, 730)
      this.nodes.forEach((node, index) => {
        const delay =
          (Math.abs(node.x - (columns - 1) / 2) / columns + node.y / rows) *
          0.27
        const progress = T.MathUtils.smoothstep(t, delay, 0.78 + delay * 0.65)
        node.pos.lerpVectors(this.fold.starts[index], node.folded, progress)
        node.old.copy(node.pos)
      })
      if (t === 1) {
        for (const link of [...this.edges, ...this.hinges])
          link.length = link.left.distanceTo(link.right)
        this.fold = null
        this.pose = 'folded'
      }
      this.sync()
      return
    }
    if (!this.grab && !this.press && time > this.activeUntil) return
    this.elapsed = Math.min(this.elapsed + dt, stepTime * 4)
    while (this.elapsed >= stepTime) {
      this.step(time - this.elapsed * 1000)
      this.elapsed -= stepTime
    }
    this.sync()
  }

  sync() {
    this.nodes.forEach(({ pos }, i) =>
      this.positions.setXYZ(i, pos.x, pos.y, pos.z),
    )
    this.positions.needsUpdate = true
    this.geometry.computeVertexNormals()
  }
}

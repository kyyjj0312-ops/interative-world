import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const radius = 3
export const plaza = { angle: -0.54, lat: 0.26 }
export const pit = { angle: 0.77, lat: -0.23, width: 0.15 }
export function surfaceDirection(angle: number, lat: number) {
  return new T.Vector3(
    Math.cos(lat) * Math.sin(angle),
    Math.sin(lat),
    Math.cos(lat) * Math.cos(angle),
  )
}
export const pitDirection = surfaceDirection(pit.angle, pit.lat)
const pitEdge = Math.cos(pit.width)

const rad = Math.PI / 180
const leaf = ['#8c7165', '#9c8073', '#847066', '#a88c79', '#94766b']
const snow = '#f2f6fa'
const fruit = ['#f5ad4b', '#ef9658', '#ed7860']
const river = (lat: number) =>
  -18 + 19 * Math.sin((lat + 4) * 0.047) - lat * 0.32
const road = (lon: number) => 16 + 10 * Math.sin((lon - 5) * 2 * rad)
const delta = (a: number, b: number) => ((a - b + 540) % 360) - 180

export function createTerrain(): T.Group {
  const world = new T.Group()
  let seed = 7654321
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const mats = new Map<string, T.MeshStandardMaterial>()
  function material(color: string) {
    if (!mats.has(color))
      mats.set(color, new T.MeshStandardMaterial({ color, roughness: 0.9 }))
    return mats.get(color)!
  }
  function shape(
    parent: T.Object3D,
    geometry: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
  ) {
    const m = new T.Mesh(geometry, material(color))
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  function box(
    p: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    return shape(p, new T.BoxGeometry(w, h, d), c, x, y, z)
  }
  function oval(
    p: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const m = shape(p, new T.SphereGeometry(1, 10, 7), c, x, y, z)
    m.scale.set(w, h, d)
    return m
  }
  function cylinder(
    p: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    rt: number,
    rb: number,
    h: number,
    n = 9,
  ) {
    return shape(p, new T.CylinderGeometry(rt, rb, h, n), c, x, y, z)
  }
  function patch(lon: number, lat: number, scale = 1, turn = 0) {
    const n = new T.Vector3(
      Math.sin(lon * rad) * Math.cos(lat * rad),
      Math.sin(lat * rad),
      Math.cos(lon * rad) * Math.cos(lat * rad),
    )
    const east = new T.Vector3(Math.cos(lon * rad), 0, -Math.sin(lon * rad))
    const g = new T.Group()
    g.quaternion.setFromRotationMatrix(
      new T.Matrix4().makeBasis(east, n, east.clone().cross(n)),
    )
    g.position.copy(n).multiplyScalar(radius)
    g.scale.setScalar(scale)
    g.rotateY(turn)
    world.add(g)
    return g
  }

  // Paint paths, ice and snow on one continuous sphere.
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  const data = ctx.createImageData(canvas.width, canvas.height)
  const snowfield = [226, 237, 246],
    ice = [150, 195, 223],
    shallows = [185, 218, 236],
    bank = [214, 230, 242],
    path = [205, 191, 174]
  for (let y = 0; y < canvas.height; y++) {
    const lat = 90 - (y * 180) / canvas.height
    for (let x = 0; x < canvas.width; x++) {
      const lon = (x * 360) / canvas.width - 90
      const shore =
        Math.abs(delta(lon, river(lat))) * Math.max(0.21, Math.cos(lat * rad))
      const width = 4.7 + 1.1 * Math.sin(lat * 0.06)
      const lane = Math.abs(lat - road(lon))
      const branch =
        Math.abs(delta(lon, 13 + 7 * Math.sin(lat * 0.08))) < 3.1 &&
        lat > road(lon) &&
        lat < 49
      let rgb = snowfield
      if (lane < 3.4 || branch) rgb = path
      if (shore < width + 1.6) rgb = bank
      if (shore < width + 0.35) rgb = shallows
      if (shore < width - 0.7) rgb = ice
      const pitDot =
        Math.cos(lat * rad) *
          Math.cos(pit.lat) *
          Math.cos(lon * rad - pit.angle) +
        Math.sin(lat * rad) * Math.sin(pit.lat)
      const distanceToPlaza = Math.hypot(
        delta(lon, plaza.angle / rad) * Math.cos(plaza.lat),
        lat - plaza.lat / rad,
      )
      if (distanceToPlaza < 14) rgb = [207, 210, 219]
      if (pitDot > pitEdge) {
        const depth = Math.sqrt((pitDot - pitEdge) / (1 - pitEdge))
        rgb = [121 - 64 * depth, 138 - 71 * depth, 154 - 67 * depth]
      }
      const v =
        (random() - 0.5) * 6 +
        3 * Math.sin(lon * 0.1 + lat * 0.08) +
        2 * Math.cos(lat * 0.43 + lon * 0.24)
      const i = (y * canvas.width + x) * 4
      data.data[i] = rgb[0] + v
      data.data[i + 1] = rgb[1] + v
      data.data[i + 2] = rgb[2] + v
      data.data[i + 3] = 255
    }
  }
  ctx.putImageData(data, 0, 0)
  for (let i = 0; i < 23000; i++) {
    const x = random() * canvas.width,
      y = random() * canvas.height
    ctx.fillStyle =
      random() > 0.5 ? 'rgba(255,255,255,.64)' : 'rgba(120,156,190,.16)'
    ctx.beginPath()
    ctx.ellipse(x, y, 1 + random() * 2, 0.6 + random(), -0.35, 0, 2 * Math.PI)
    ctx.fill()
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = T.RepeatWrapping
  const globe = new T.SphereGeometry(radius, 192, 128)
  const vertices = globe.attributes.position
  const vertex = new T.Vector3()
  for (let i = 0; i < vertices.count; i++) {
    vertex.fromBufferAttribute(vertices, i).normalize()
    const depth = T.MathUtils.smoothstep(vertex.dot(pitDirection), pitEdge, 1)
    vertex.multiplyScalar(radius - 0.38 * depth)
    vertices.setXYZ(i, vertex.x, vertex.y, vertex.z)
  }
  globe.computeVertexNormals()
  const ground = new T.Mesh(
    globe,
    new T.MeshStandardMaterial({ map: tex, roughness: 0.95 }),
  )
  ground.receiveShadow = true

  function cottage(
    lon: number,
    lat: number,
    size: number,
    turn: number,
    roof: string,
  ) {
    const p = patch(lon, lat, size, turn)
    box(p, '#b9a486', 0, 0.07, 0, 1.03, 0.16, 0.81)
    box(p, '#f7dfae', 0, 0.43, 0, 0.94, 0.72, 0.74)
    const gable = new T.Shape()
    gable.moveTo(-0.47, 0.77)
    gable.lineTo(0.47, 0.77)
    gable.lineTo(0, 1.24)
    gable.closePath()
    shape(
      p,
      new T.ExtrudeGeometry(gable, { depth: 0.74, bevelEnabled: false }),
      '#f5dcaf',
      0,
      0,
      -0.37,
    )
    for (const side of [-1, 1]) {
      box(p, roof, 0.27 * side, 1.01, 0, 0.84, 0.13, 0.98).rotation.z =
        (-side * Math.PI) / 4
      box(p, snow, 0.25 * side, 1.11, 0, 0.76, 0.09, 0.99).rotation.z =
        (-side * Math.PI) / 4
      for (const z of [-0.32, -0.08, 0.15, 0.37])
        oval(p, snow, side * 0.53, 0.84, z, 0.075, 0.06, 0.12)
      box(p, '#957353', side * 0.44, 0.42, 0.38, 0.057, 0.72, 0.038)
    }
    box(p, '#ad805b', 0, 0.76, 0.385, 0.96, 0.056, 0.035)
    for (const x of [-0.31, 0.31]) {
      box(p, '#f6e6bf', x, 0.46, 0.396, 0.235, 0.255, 0.045)
      box(p, '#ffce7f', x, 0.47, 0.424, 0.19, 0.19, 0.018)
      box(p, '#aa7950', x, 0.47, 0.438, 0.018, 0.21, 0.022)
      box(p, '#aa7950', x, 0.47, 0.438, 0.21, 0.018, 0.022)
      box(p, '#b56f4f', x, 0.33, 0.44, 0.25, 0.045, 0.08)
    }
    box(p, '#98704c', 0, 0.3, 0.397, 0.215, 0.45, 0.046)
    shape(
      p,
      new T.TorusGeometry(0.068, 0.017, 8, 18),
      '#42684f',
      0,
      0.41,
      0.431,
    )
    oval(p, '#c54844', 0, 0.36, 0.447, 0.035, 0.018, 0.013)
    oval(p, '#dfbb69', 0.065, 0.29, 0.427, 0.019, 0.019, 0.012)
    oval(p, '#9e7852', 0, 0.92, 0.38, 0.085, 0.085, 0.024)
    oval(p, '#86a6a0', 0, 0.92, 0.406, 0.057, 0.057, 0.014)
    box(p, '#d6c5a5', 0, 0.07, 0.51, 0.36, 0.09, 0.22)
    box(p, '#b4896f', 0.29, 1.15, -0.17, 0.145, 0.52, 0.15)
    box(p, snow, 0.29, 1.43, -0.17, 0.19, 0.075, 0.19)
  }
  cottage(12, 46, 0.91, -0.14, '#c8754e')
  cottage(154, 35, 0.74, 0.24, '#7f9d9b')
  cottage(-119, -18, 0.72, -0.22, '#c38369')

  function tree(
    lon: number,
    lat: number,
    s: number,
    pine: boolean,
    festive = false,
  ) {
    const p = patch(lon, lat, s, festive ? 0 : random() * 6)
    cylinder(p, '#926b48', 0, 0.24, 0, 0.075, 0.107, 0.5)
    if (pine) {
      for (let j = 0; j < 3; j++) {
        cylinder(
          p,
          ['#456e54', '#56825a', '#75975d'][j],
          0,
          0.48 + j * 0.22,
          0,
          0.02,
          0.34 - j * 0.064,
          0.52,
          12,
        )
        cylinder(
          p,
          snow,
          0,
          0.577 + j * 0.22,
          0,
          0.014,
          (0.34 - j * 0.064) * 0.74,
          0.37,
          12,
        )
        if (festive) {
          for (let k = 0; k < 10; k++) {
            const angle = (k * Math.PI) / 5 + j * 0.35
            const r = (0.34 - j * 0.064) * 0.87
            oval(
              p,
              fruit[(k + j) % fruit.length],
              Math.sin(angle) * r,
              0.33 + j * 0.22,
              Math.cos(angle) * r,
              0.043,
              0.043,
              0.043,
            )
          }
        }
      }
      if (festive) {
        const star = new T.Shape()
        for (let i = 0; i < 10; i++) {
          const angle = Math.PI / 2 + (i * Math.PI) / 5
          const r = i % 2 === 0 ? 0.135 : 0.058
          const x = Math.cos(angle) * r,
            y = Math.sin(angle) * r
          if (i === 0) star.moveTo(x, y)
          else star.lineTo(x, y)
        }
        star.closePath()
        shape(
          p,
          new T.ExtrudeGeometry(star, { depth: 0.05, bevelEnabled: false }),
          '#e6ae45',
          0,
          1.26,
          -0.025,
        )
      }
    } else {
      const c = leaf[Math.floor(random() * leaf.length)]
      oval(p, c, 0, 0.78, 0, 0.32, 0.38, 0.3)
      oval(p, snow, 0, 1.02, 0, 0.23, 0.16, 0.22)
      for (let j = 0; j < 5; j++) {
        const a = (j * 2 * Math.PI) / 5
        oval(
          p,
          snow,
          Math.sin(a) * 0.23,
          0.81,
          Math.cos(a) * 0.21,
          0.18,
          0.12,
          0.17,
        )
        oval(
          p,
          c,
          Math.sin(a) * 0.19,
          0.57 + random() * 0.13,
          Math.cos(a) * 0.17,
          0.235,
          0.26,
          0.223,
        )
      }
      if (random() < 0.53) {
        const color = fruit[Math.floor(random() * 3)]
        for (let j = 0; j < 5; j++) {
          const a = (j * 2 * Math.PI) / 5
          oval(
            p,
            color,
            0.367 * Math.sin(a),
            0.61 + random() * 0.14,
            0.351 * Math.cos(a),
            0.058,
            0.061,
            0.058,
          )
        }
      }
    }
  }
  tree(35, 23, 1.28, true, true)
  const snowman = patch(14, 1, 1)
  oval(snowman, snow, 0, 0.19, 0, 0.23, 0.22, 0.22)
  oval(snowman, snow, 0, 0.49, 0, 0.17, 0.17, 0.17)
  cylinder(snowman, '#ac4847', 0, 0.365, 0, 0.145, 0.151, 0.045)
  box(snowman, '#ac4847', 0.09, 0.29, 0.148, 0.075, 0.15, 0.022).rotation.z =
    0.14
  for (const x of [-0.057, 0.057])
    oval(snowman, '#443b3a', x, 0.535, 0.152, 0.023, 0.025, 0.02)
  cylinder(snowman, '#e99553', 0, 0.49, 0.182, 0.004, 0.034, 0.12).rotation.x =
    Math.PI / 2
  for (const [x, z, color] of [
    [0.36, 0.12, '#aa494b'],
    [0.55, -0.07, '#587b68'],
  ] as const) {
    const gifts = patch(35, 23, 1)
    box(gifts, color, x, 0.105, z, 0.18, 0.21, 0.18)
    box(gifts, '#e6b96c', x, 0.115, z, 0.046, 0.22, 0.184)
    box(gifts, '#e6b96c', x, 0.115, z, 0.184, 0.22, 0.046)
  }
  const trees: { lon: number; lat: number }[] = []
  for (let i = 0; i < 360 && trees.length < 56; i++) {
    const lon = random() * 360 - 180,
      lat = Math.asin(random() * 2 - 1) / rad
    const cos = Math.max(0.2, Math.cos(lat * rad))
    if (
      Math.abs(delta(lon, river(lat))) * cos < 10 ||
      Math.abs(lat - road(lon)) < 9
    )
      continue
    if (
      [
        [12, 46],
        [35, 23],
        [14, 1],
        [plaza.angle / rad, plaza.lat / rad],
        [pit.angle / rad, pit.lat / rad],
        [154, 35],
        [-119, -18],
      ].some(([a, b]) => Math.hypot(delta(a, lon) * cos, b - lat) < 23)
    )
      continue
    if (
      trees.some((t) => Math.hypot(delta(t.lon, lon) * cos, t.lat - lat) < 15)
    )
      continue
    trees.push({ lon, lat })
    tree(lon, lat, 0.63 + random() * 0.42, random() < 0.32)
  }

  const bridgeLat = road(-9),
    bridge = patch(river(bridgeLat), bridgeLat, 1, -0.24)
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 0.087
    box(
      bridge,
      '#bd9266',
      x,
      0.055 + 0.06 * (1 - x * x * 4),
      0,
      0.083,
      0.054,
      0.28,
    )
  }
  for (const z of [-0.145, 0.145]) {
    for (const x of [-0.46, 0, 0.46])
      cylinder(bridge, '#966e4b', x, 0.14, z, 0.025, 0.03, 0.32)
    box(bridge, '#bf966a', 0, 0.255, z, 0.99, 0.035, 0.036)
    box(bridge, snow, 0, 0.278, z, 0.99, 0.018, 0.041)
  }
  for (let i = 0; i < 160; i++) {
    const lon = random() * 360 - 180,
      lat = Math.asin(random() * 2 - 1) / rad
    if (
      surfaceDirection(lon * rad, lat * rad).dot(pitDirection) >
        Math.cos(pit.width + 0.04) ||
      Math.hypot(delta(lon, plaza.angle / rad), lat - plaza.lat / rad) < 15 ||
      Math.abs(delta(lon, river(lat))) * Math.cos(lat * rad) < 7 ||
      Math.abs(lat - road(lon)) < 4
    )
      continue
    const p = patch(lon, lat, 0.55 + random() * 0.5, random() * 6)
    if (i % 5 === 0) {
      oval(p, '#9daba0', 0, 0.065, 0, 0.14, 0.11, 0.11)
      oval(p, '#b2baa7', 0.13, 0.03, 0.015, 0.07, 0.05, 0.06)
    } else {
      for (let j = 0; j < 3; j++) {
        const x = random() * 0.13,
          z = random() * 0.13
        oval(p, '#778c81', x, 0.035, z, 0.023, 0.059, 0.022)
        if (i % 3 !== 0)
          oval(
            p,
            ['#ffe5a0', '#fff2d0', '#e7abb1'][i % 3],
            x,
            0.092,
            z,
            0.037,
            0.023,
            0.037,
          )
      }
    }
  }
  // Batch stationary pieces by material, so foliage and shingles share draw calls.
  world.updateMatrixWorld(true)
  const batches = new Map<T.Material, T.BufferGeometry[]>()
  world.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const geom = (
      o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    ).applyMatrix4(o.matrixWorld)
    if (!batches.has(o.material)) batches.set(o.material, [])
    batches.get(o.material)!.push(geom)
    o.geometry.dispose()
  })
  world.clear()
  world.add(ground)
  for (const [mat, geometries] of batches) {
    const geometry = mergeGeometries(geometries)!
    const mesh = new T.Mesh(geometry, mat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    world.add(mesh)
    geometries.forEach((g) => g.dispose())
  }
  return world
}

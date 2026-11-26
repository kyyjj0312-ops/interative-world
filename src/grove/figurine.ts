import * as THREE from 'three'

function loadImage(url: string): Promise<HTMLImageElement | undefined> {
  if (!url) return Promise.resolve(undefined)
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('주민 이미지를 읽을 수 없습니다.'))
    image.src = url
  })
}

// Use foreground colors from two regions so hair/fur and clothing stay distinct.
function sampleColors(
  image: HTMLImageElement,
  top: number,
  bottom: number,
): string[] {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 48
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(image, 0, 0, 48, 48)
  const pixels = ctx.getImageData(0, 0, 48, 48).data
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>()
  for (let y = top; y < bottom; y++) {
    for (let x = 10; x < 38; x++) {
      const i = (y * 48 + x) * 4
      const [r, g, b, alpha] = pixels.subarray(i, i + 4)
      if (alpha < 180 || Math.min(r, g, b) > 243) continue
      const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)
      const bin = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
      bin.n++
      bin.r += r
      bin.g += g
      bin.b += b
      bins.set(key, bin)
    }
  }
  return [...bins.values()]
    .sort((a, b) => b.n - a.n)
    .map(
      ({ n, r, g, b }) =>
        'rgb(' + [r, g, b].map((v) => Math.round(v / n)).join(',') + ')',
    )
}

// Estimate ear height from how far the silhouette rises on either side of the crown.
function earHeight(reference: HTMLImageElement): number {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(reference, 0, 0, 64, 64)
  const pixels = ctx.getImageData(0, 0, 64, 64).data
  const firstRow = (left: number, right: number) => {
    for (let y = 1; y < 38; y++) {
      let visible = 0
      for (let x = left; x < right; x++) {
        const i = (y * 64 + x) * 4
        const contrast = Math.max(
          ...[0, 1, 2].map((c) => Math.abs(pixels[i + c] - pixels[c])),
        )
        if (pixels[i + 3] > 160 && (pixels[3] < 80 || contrast > 36)) visible++
      }
      if (visible >= 3) return y
    }
    return 38
  }
  const sides = (firstRow(8, 24) + firstRow(40, 56)) / 2
  return THREE.MathUtils.clamp(
    0.059 + (firstRow(25, 39) - sides) * 0.004,
    0.046,
    0.108,
  )
}

function softPortrait(image: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  // The camera preview already guides the face to its central square.
  const size = Math.min(image.width, image.height)
  ctx.drawImage(
    image,
    (image.width - size) / 2,
    (image.height - size) / 2,
    size,
    size,
    0,
    0,
    256,
    256,
  )
  ctx.globalCompositeOperation = 'destination-in'
  const mask = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  mask.addColorStop(0, '#fff')
  mask.addColorStop(0.7, '#fff')
  mask.addColorStop(1, 'transparent')
  ctx.fillStyle = mask
  ctx.fillRect(0, 0, 256, 256)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

// Project a portrait onto the forward-facing ellipsoid with upright planar UVs.
function facePatch(photo: HTMLImageElement) {
  const geometry = new THREE.PlaneGeometry(2, 2, 24, 22)
  const positions = geometry.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const u = positions.getX(i),
      v = positions.getY(i)
    const longitude = u * 1.08,
      latitude = v * 0.99
    positions.setXYZ(
      i,
      0.158 * Math.sin(longitude) * Math.cos(latitude),
      0.421 + 0.145 * Math.sin(latitude),
      0.022 + 0.139 * Math.cos(longitude) * Math.cos(latitude),
    )
  }
  geometry.computeVertexNormals()
  return new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      map: softPortrait(photo),
      roughness: 0.88,
      transparent: true,
      depthWrite: false,
    }),
  )
}

export async function createFigurine(
  character: string,
  face: string,
): Promise<THREE.Group> {
  const [reference, portrait] = await Promise.all([
    loadImage(character),
    loadImage(face),
  ])
  const headColors = reference ? sampleColors(reference, 5, 24) : []
  const clothes = reference ? sampleColors(reference, 25, 40) : []
  const fur = headColors[0] ?? '#ce965f'
  const cloth = clothes[0] ?? '#55857f'
  const trim = clothes.find((color) => color !== cloth) ?? '#efdcac'
  const group = new THREE.Group()
  const sphere = new THREE.SphereGeometry(1, 20, 16)
  const materials = new Map<string, THREE.MeshStandardMaterial>()
  function oval(
    name: string,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    let material = materials.get(color)
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color, roughness: 0.89 })
      materials.set(color, material)
    }
    const mesh = new THREE.Mesh(sphere, material)
    mesh.name = name
    mesh.scale.set(w, h, d)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  for (const side of [-1, 1]) {
    oval('boot', '#685245', side * 0.057, 0.036, 0.022, 0.049, 0.036, 0.062)
    oval('leg', fur, side * 0.054, 0.08, 0, 0.035, 0.061, 0.038)
    oval(
      'paw',
      fur,
      side * 0.113,
      0.19,
      0.012,
      0.034,
      0.066,
      0.034,
    ).rotation.z = side * 0.27
    oval('sleeve', cloth, side * 0.106, 0.238, 0.005, 0.042, 0.047, 0.043)
  }
  oval('coat', cloth, 0, 0.205, 0, 0.115, 0.133, 0.089)
  oval('collar', trim, 0, 0.298, 0.015, 0.078, 0.023, 0.069)
  for (const y of [0.23, 0.19])
    oval('button', '#e8c58c', 0, y, 0.089, 0.008, 0.008, 0.006)
  oval('head', fur, 0, 0.421, 0.017, 0.156, 0.143, 0.137)
  const earSize = reference ? earHeight(reference) : 0.084
  for (const side of [-1, 1]) {
    const ear = oval(
      'ear',
      fur,
      side * 0.111,
      0.54,
      0.003,
      0.057,
      earSize,
      0.041,
    )
    ear.rotation.z = -side * 0.45
    oval(
      'inner ear',
      '#e0b2a3',
      side * 0.118,
      0.552,
      0.033,
      0.032,
      earSize * 0.62,
      0.014,
    ).rotation.z = ear.rotation.z
  }
  if (portrait) {
    group.add(facePatch(portrait))
  } else {
    oval('muzzle', '#f1d4a7', 0, 0.387, 0.138, 0.077, 0.048, 0.037)
    oval('nose', '#473931', 0, 0.401, 0.174, 0.023, 0.016, 0.011)
    for (const side of [-1, 1]) {
      oval('eye', '#342e28', side * 0.059, 0.444, 0.141, 0.012, 0.018, 0.009)
      oval(
        'eye glint',
        '#fffae8',
        side * 0.059 - 0.003,
        0.45,
        0.149,
        0.004,
        0.004,
        0.003,
      )
    }
  }
  if (reference) {
    // Sew a swatch from the source character's outfit onto the coat.
    const swatch = document.createElement('canvas')
    swatch.width = swatch.height = 96
    const ctx = swatch.getContext('2d')!
    ctx.fillStyle = cloth
    ctx.fillRect(0, 0, 96, 96)
    ctx.drawImage(
      reference,
      reference.width * 0.33,
      reference.height * 0.55,
      reference.width * 0.34,
      reference.height * 0.25,
      0,
      0,
      96,
      96,
    )
    const map = new THREE.CanvasTexture(swatch)
    map.colorSpace = THREE.SRGBColorSpace
    const patch = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 12),
      new THREE.MeshStandardMaterial({ map, roughness: 0.92 }),
    )
    patch.position.set(0, 0.202, 0.078)
    patch.scale.set(0.073, 0.075, 0.025)
    patch.castShadow = true
    group.add(patch)
  }
  return group
}

import * as T from 'three'

export function createSnowfall() {
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 32
  const context = sprite.getContext('2d')!
  const edge = context.createRadialGradient(16, 16, 3, 16, 16, 16)
  edge.addColorStop(0, 'white')
  edge.addColorStop(0.6, 'rgba(255,255,255,0.9)')
  edge.addColorStop(1, 'rgba(255,255,255,0)')
  context.fillStyle = edge
  context.fillRect(0, 0, 32, 32)

  const count = 480
  const positions = new Float32Array(count * 3)
  const speeds = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    positions.set(
      [
        (Math.random() - 0.5) * 32,
        (Math.random() - 0.5) * 24,
        (Math.random() - 0.5) * 22,
      ],
      i * 3,
    )
    speeds[i] = 0.3 + Math.random() * 0.55
  }
  const geometry = new T.BufferGeometry()
  const attribute = new T.BufferAttribute(positions, 3).setUsage(
    T.DynamicDrawUsage,
  )
  geometry.setAttribute('position', attribute)
  const points = new T.Points(
    geometry,
    new T.PointsMaterial({
      color: 0xffffff,
      map: new T.CanvasTexture(sprite),
      size: 0.09,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  )
  points.frustumCulled = false

  return {
    points,
    update(time: number, dt: number) {
      for (let i = 0; i < count; i++) {
        const offset = i * 3
        positions[offset] += Math.sin(time * 0.0005 + i) * dt * 0.18
        positions[offset + 1] -= speeds[i] * dt
        if (positions[offset + 1] < -12) positions[offset + 1] += 24
      }
      attribute.needsUpdate = true
    },
  }
}

import type { Mouth, Point } from './vision.ts'

const random = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

type Face = {
  origin: Point; x: number; y: number; vx: number; vy: number; depth: number; approach: number;
  age: number; life: number; size: number; beat: number; seed: number; angle: number; sprite: HTMLCanvasElement;
}

function captureFace(video: HTMLVideoElement, outline: Point[]): HTMLCanvasElement | null {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !outline.length) return null
  const points = outline.map(({ x, y }) => ({ x: x * video.videoWidth, y: y * video.videoHeight }))
  const left = Math.max(0, Math.floor(Math.min(...points.map(point => point.x))))
  const top = Math.max(0, Math.floor(Math.min(...points.map(point => point.y))))
  const right = Math.min(video.videoWidth, Math.ceil(Math.max(...points.map(point => point.x))))
  const bottom = Math.min(video.videoHeight, Math.ceil(Math.max(...points.map(point => point.y))))
  const width = right - left, height = bottom - top
  if (width < 6 || height < 6) return null

  const scale = Math.min(1, 176 / Math.max(width, height))
  const sprite = document.createElement('canvas')
  sprite.width = Math.ceil(width * scale)
  sprite.height = Math.ceil(height * scale)
  const ctx = sprite.getContext('2d')!
  // Capture in camera pixels, with the same horizontal reflection as the live view.
  ctx.setTransform(-scale, 0, 0, scale, right * scale, -top * scale)
  ctx.beginPath()
  points.forEach(({ x, y }, index) => {
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.closePath()
  ctx.clip()
  ctx.drawImage(video, left, top, width, height, left, top, width, height)
  return sprite
}

// Same centered cover crop and horizontal reflection as the camera's CSS.
export function projectMouth(mouth: Mouth, video: HTMLVideoElement, width: number, height: number): Mouth | null {
  const fit = Math.max(width / video.videoWidth, height / video.videoHeight)
  const sourceW = video.videoWidth * fit, sourceH = video.videoHeight * fit
  if (!sourceW || !sourceH || !Number.isFinite(sourceW + sourceH)) return null
  const map = ({ x, y }: Point) => ({ x: (width - sourceW) / 2 + (1 - x) * sourceW, y: (height - sourceH) / 2 + y * sourceH })
  const center = map(mouth.center)
  if (center.x < 0 || center.x > width || center.y < 0 || center.y > height) return null
  return { ...mouth, center, width: mouth.width * sourceW, outline: mouth.outline.map(map) }
}

export function createArt(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const faces: Face[] = []
  let width = 1, height = 1, density = 1
  let budget = 0, emitting = false
  let painted = false

  function resize(w: number, h: number) {
    for (const face of faces) {
      face.origin.x *= w / width
      face.origin.y *= h / height
    }
    width = w; height = h
    density = Math.min(devicePixelRatio || 1, 1.75)
    canvas.width = Math.round(w * density); canvas.height = Math.round(h * density)
    painted = false
  }

  function spawn(mouth: Mouth, sprite: HTMLCanvasElement) {
    const angle = random(-Math.PI, Math.PI)
    const speed = Math.min(width, height) * random(.075, .29) * (.8 + mouth.openness * .35)
    faces.push({
      origin: { ...mouth.center }, x: 0, y: 0, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - speed * .17,
      depth: 0, approach: random(.13, .44), age: 0, life: random(1.5, 3.2),
      size: clamp(mouth.width / 160, .12, .37) * random(.55, 1.25),
      beat: random(5, 10), seed: random(0, 20), angle: random(-.65, .65), sprite,
    })
  }

  function draw(face: Face, x: number, y: number, scale: number, opacity: number) {
    if (opacity <= 0) return
    ctx.save()
    ctx.globalAlpha = opacity
    ctx.translate(x, y)
    const flutter = Math.sin(face.age * face.beat * Math.PI * 2 + face.seed)
    const bank = Math.sin(face.age * 4 + face.seed)
    ctx.rotate(face.angle + face.age * .27 + bank * .4)
    ctx.scale(scale * (.78 + Math.abs(flutter) * .22), scale)
    const height = 100, width = height * face.sprite.width / face.sprite.height
    ctx.drawImage(face.sprite, -width / 2, -height / 2, width, height)
    ctx.restore()
  }

  function step(mouth: Mouth | null, dt: number, video: HTMLVideoElement) {
    const open = mouth?.openness ?? 0
    if (emitting ? open < .17 : open >= .24) {
      emitting = !emitting
      budget = emitting ? 2 + open * 5 : 0
    }
    if (emitting && mouth) {
      budget += dt * (7 + open ** 1.5 * 44)
      if (budget >= 1) {
        const count = Math.min(Math.floor(budget), 95 - faces.length)
        budget %= 1
        // Sprites from a single emission share one frozen frame.
        const sprite = count > 0 ? captureFace(video, mouth.face) : null
        if (sprite) for (let i = 0; i < count; i++) spawn(mouth, sprite)
      }
    }
    if (!faces.length && !painted) return false
    ctx.setTransform(density, 0, 0, density, 0, 0)
    ctx.clearRect(0, 0, width, height)
    const aperture = mouth && new Path2D()
    if (mouth && aperture) {
      mouth.outline.forEach((point, i) => {
        if (i === 0) aperture.moveTo(point.x, point.y)
        else aperture.lineTo(point.x, point.y)
      })
      aperture.closePath()
    }
    for (let i = faces.length - 1; i >= 0; i--) {
      const face = faces[i]
      face.age += dt
      if (face.age >= face.life) { faces.splice(i, 1); continue }
      const sway = Math.sin(face.age * 8 + face.seed)
      const lift = Math.cos(face.age * 9 + face.seed)
      face.x += (face.vx + sway * 26) * dt
      face.y += (face.vy + lift * 23) * dt
      face.depth += face.approach * dt
      const perspective = 1 / Math.max(.19, 1 - face.depth)
      const x = face.origin.x + face.x * perspective
      const y = face.origin.y + face.y * perspective
      const scale = Math.min(1.52, face.size * perspective) * (.67 + .33 * Math.min(1, face.age / .18))
      const opacity = Math.min(1, (face.life - face.age) / .48)
      const emerged = clamp((face.age - .055) / .12, 0, 1)
      // The lip silhouette occludes the cutout for the first few frames of emergence.
      if (aperture && emerged < 1 && open > .12) {
        ctx.save()
        ctx.clip(aperture)
        draw(face, x, y, scale, opacity * (1 - emerged))
        ctx.restore()
      }
      draw(face, x, y, scale, opacity * emerged)
    }
    painted = faces.length > 0
    return painted
  }

  return { resize, step }
}

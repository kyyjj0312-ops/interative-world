import type { Mask, Point, View } from './model.ts'

const MAX_HEALTH = 12
type Region = { x: number; y: number; width: number; height: number; indices: Int32Array }
type Target = { bounds: View; health: number; hitAt: number }
type Item = { sprite: HTMLCanvasElement; location: Point | null }

function connectedRegion(mask: Mask, view: View, contact: Point): Region | null {
  const { width, height, pixels } = mask
  const x = width - 1 - Math.floor((contact.x - view.x) / view.width * width)
  const y = Math.floor((contact.y - view.y) / view.height * height)
  if (x < 0 || y < 0 || x >= width || y >= height || pixels[y * width + x] !== 1) return null
  const queue = new Int32Array(pixels.length)
  const visited = new Uint8Array(pixels.length)
  let cursor = 0, count = 0
  let left = x, top = y, right = x, bottom = y
  const visit = (i: number) => {
    if (visited[i] || pixels[i] !== 1) return
    visited[i] = 1
    queue[count++] = i
  }
  visit(y * width + x)
  while (cursor < count) {
    const i = queue[cursor++], c = i % width, r = Math.floor(i / width)
    left = Math.min(left, c); right = Math.max(right, c)
    top = Math.min(top, r); bottom = Math.max(bottom, r)
    if (c > 0) visit(i - 1)
    if (c < width - 1) visit(i + 1)
    if (r > 0) visit(i - width)
    if (r < height - 1) visit(i + width)
  }
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1, indices: queue.subarray(0, count) }
}

function capture(video: HTMLVideoElement, region: Region, mask: Mask) {
  const sprite = document.createElement('canvas')
  sprite.width = region.width; sprite.height = region.height
  const ctx = sprite.getContext('2d')!
  const scaleX = video.videoWidth / mask.width, scaleY = video.videoHeight / mask.height
  ctx.translate(sprite.width, 0)
  ctx.scale(-1, 1)
  ctx.drawImage(video, region.x * scaleX, region.y * scaleY, region.width * scaleX, region.height * scaleY,
    0, 0, sprite.width, sprite.height)
  const image = ctx.getImageData(0, 0, sprite.width, sprite.height)
  const opaque = new Uint8Array(sprite.width * sprite.height)
  for (const index of region.indices) {
    const x = index % mask.width - region.x, y = Math.floor(index / mask.width) - region.y
    opaque[y * sprite.width + sprite.width - 1 - x] = 1
  }
  for (let i = 0; i < opaque.length; i++) if (!opaque[i]) image.data[i * 4 + 3] = 0
  ctx.putImageData(image, 0, 0)
  return sprite
}

function sameTarget(a: View, b: View) {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return w > 0 && h > 0 && w * h >= .35 * Math.max(a.width * a.height, b.width * b.height)
}

export class Collection {
  private targets: Target[] = []
  private items: Item[] = []
  private selected: Item | null = null
  private sample = document.createElement('canvas')
  private erase = document.createElement('canvas')
  private plate: Uint8ClampedArray | null = null
  private cachedMask: Mask | null = null
  private row: HTMLElement
  private notify: (text: string) => void

  constructor(row: HTMLElement, notify: (text: string) => void) {
    this.row = row
    this.notify = notify
  }

  get placing() { return this.selected !== null }

  hit(mask: Mask, view: View, contact: Point, video: HTMLVideoElement, now: number) {
    const region = connectedRegion(mask, view, contact)
    if (!region) return null
    const bounds = { x: region.x / mask.width, y: region.y / mask.height, width: region.width / mask.width, height: region.height / mask.height }
    const matched = this.targets.find(target => sameTarget(target.bounds, bounds))
    if (matched?.health === 0) return { health: 0, collected: false }
    const target = matched ?? { bounds, health: MAX_HEALTH, hitAt: now }
    if (!matched) this.targets.push(target)
    target.bounds = bounds
    target.hitAt = now
    target.health--
    if (target.health === 0) {
      this.items.push({ sprite: capture(video, region, mask), location: null })
      this.renderSlots()
    }
    return { health: target.health, collected: target.health === 0 }
  }

  private renderSlots() {
    this.row.replaceChildren()
    for (const [index, item] of this.items.entries()) {
      const button = document.createElement('button')
      button.type = 'button'
      button.title = `수집 개체 ${index + 1} 배치`
      button.setAttribute('aria-label', button.title)
      button.setAttribute('aria-pressed', String(item === this.selected))
      const preview = item.sprite.cloneNode() as HTMLCanvasElement
      preview.getContext('2d')!.drawImage(item.sprite, 0, 0)
      button.append(preview)
      button.addEventListener('click', () => {
        this.selected = this.selected === item ? null : item
        this.row.querySelectorAll('button').forEach((slot, i) => slot.setAttribute('aria-pressed', String(this.items[i] === this.selected)))
        this.notify(this.selected ? '배치할 곳을 눌러주세요 · Esc 취소' : '배치를 취소했어요')
      })
      this.row.append(button)
    }
  }

  place(location: Point, width: number, height: number) {
    if (!this.selected) return false
    this.selected.location = { x: location.x / width, y: location.y / height }
    this.cancel()
    this.notify('수집한 개체를 배치했어요')
    return true
  }

  cancel() {
    this.selected = null
    this.row.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false')
  }

  resetTargets() { this.targets = []; this.plate = null; this.cachedMask = null }

  hideCollected(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, mask: Mask, view: View) {
    const { width, height, pixels } = mask
    const hidden = this.targets.filter(target => target.health === 0)
    if (this.cachedMask !== mask) {
      this.cachedMask = mask
      if (!this.plate || this.sample.width !== width || this.sample.height !== height) {
        this.sample.width = this.erase.width = width
        this.sample.height = this.erase.height = height
        this.plate = new Uint8ClampedArray(pixels.length * 4)
      }
      const sample = this.sample.getContext('2d', { willReadFrequently: true })!
      sample.drawImage(video, 0, 0, width, height)
      const frame = sample.getImageData(0, 0, width, height)
      const plate = this.plate
      for (let i = 0; i < pixels.length; i++) {
        if (pixels[i]) continue
        const offset = i * 4
        plate[offset] = frame.data[offset]
        plate[offset + 1] = frame.data[offset + 1]
        plate[offset + 2] = frame.data[offset + 2]
        plate[offset + 3] = 255
      }
      if (hidden.length) {
        const eraser = this.erase.getContext('2d')!
        const output = eraser.createImageData(width, height)
        const erasePixels = new Uint8Array(pixels.length)
        for (const target of hidden) {
          const { x, y, width: w, height: h } = target.bounds
          // Search around the last center, then follow the matching silhouette.
          for (const [dx, dy] of [[0, 0], [0, -.18], [-.18, 0], [.18, 0], [0, .18]]) {
            const region = connectedRegion(mask, view, {
              x: view.x + (1 - x - w * (.5 + dx)) * view.width,
              y: view.y + (y + h * (.5 + dy)) * view.height,
            })
            if (!region) continue
            const next = { x: region.x / width, y: region.y / height, width: region.width / width, height: region.height / height }
            if (!sameTarget(target.bounds, next)) continue
            target.bounds = next
            for (const index of region.indices) erasePixels[index] = 1
            break
          }
        }
        for (let row = 0; row < height; row++) {
          const start = row * width
          for (let x = 0; x < width;) {
            if (!erasePixels[start + x]) { x++; continue }
            const left = x
            while (x < width && erasePixels[start + x]) x++
            const right = x
            const a = (start + Math.max(0, left - 1)) * 4
            const b = (start + Math.min(width - 1, right)) * 4
            for (let col = left; col < right; col++) {
              const i = (start + col) * 4
              const blend = (col - left + 1) / (right - left + 1)
              for (let c = 0; c < 3; c++) {
                output.data[i + c] = plate[i + 3] ? plate[i + c]
                  : frame.data[a + c] * (1 - blend) + frame.data[b + c] * blend
              }
              output.data[i + 3] = 255
            }
          }
        }
        eraser.putImageData(output, 0, 0)
      }
    }
    if (!hidden.length) return
    ctx.save()
    ctx.translate(view.x + view.width, view.y)
    ctx.scale(-1, 1)
    ctx.drawImage(this.erase, 0, 0, view.width, view.height)
    ctx.restore()
  }

  draw(ctx: CanvasRenderingContext2D, width: number, height: number, view: View | null, now: number) {
    ctx.save()
    ctx.imageSmoothingEnabled = false
    for (const { sprite, location } of this.items) {
      if (!location) continue
      const scale = Math.min(150, width * .3) / Math.max(sprite.width, sprite.height)
      const x = location.x * width, y = location.y * height
      ctx.drawImage(sprite, x - sprite.width * scale / 2, y - sprite.height * scale / 2, sprite.width * scale, sprite.height * scale)
    }
    if (view) for (const { bounds, health, hitAt } of this.targets) {
      if (health === 0 || now - hitAt > 4000) continue
      const x = Math.max(44, Math.min(width - 44, view.x + (1 - bounds.x - bounds.width / 2) * view.width))
      const y = Math.max(130, view.y + bounds.y * view.height - 12)
      ctx.fillStyle = '#191d32'; ctx.fillRect(x - 38, y, 76, 11)
      ctx.strokeStyle = '#ffe3be'; ctx.lineWidth = 1; ctx.strokeRect(x - 38, y, 76, 11)
      ctx.fillStyle = '#ee7e74'; ctx.fillRect(x - 35, y + 3, 70 * health / MAX_HEALTH, 5)
      ctx.fillStyle = '#fff5dd'; ctx.textAlign = 'center'; ctx.font = 'bold 10px monospace'
      ctx.fillText(`${health} / ${MAX_HEALTH}`, x, y - 4)
    }
    ctx.restore()
  }
}

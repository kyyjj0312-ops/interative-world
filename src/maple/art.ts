import type { Mask, Point, Skill } from './model.ts'

export type Attack = { source: Point; target: Point; angle: number; at: number; followUp: boolean; skill: Skill; byHand: boolean; hit: boolean; contactMask?: Mask; damage: number; sparks: number[] }

function polygon(ctx: CanvasRenderingContext2D, color: string, points: number[]) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  ctx.fill()
}

export function paintScenery(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const w = canvas.width = 400, h = canvas.height = 230
  const sky = ['#131a36', '#192445', '#213153', '#293c61', '#354b70', '#425c7d', '#506979']
  sky.forEach((color, i) => {
    ctx.fillStyle = color
    ctx.fillRect(0, i * 24, w, 24)
  })
  for (let i = 0; i < 93; i++) {
    const x = (i * 91 + i * i * 17) % w, y = (i * 13 + i * i * 3) % 113
    ctx.fillStyle = i % 8 === 0 ? '#e8b999' : i % 3 === 0 ? '#95abc5' : '#526385'
    ctx.fillRect(x, y, i % 12 === 0 ? 2 : 1, 1)
  }
  const moon = ctx.createRadialGradient(294, 60, 5, 294, 60, 65)
  moon.addColorStop(0, '#edab7a38'); moon.addColorStop(1, '#edab7a00')
  ctx.fillStyle = moon; ctx.fillRect(225, 0, 140, 130)
  polygon(ctx, '#eaa979', [284,32,306,32,306,36,313,36,313,43,319,43,319,73,313,73,313,81,305,81,305,86,284,86,284,81,276,81,276,73,270,73,270,44,276,44,276,37,284,37])
  ctx.fillStyle = '#f8c293'; ctx.fillRect(281, 43, 31, 5); ctx.fillRect(275, 56, 43, 4)
  ctx.fillStyle = '#d68d73'; ctx.fillRect(274, 68, 43, 4); ctx.fillRect(283, 77, 24, 3)
  polygon(ctx, '#344564', [0,162,54,110,80,130,133,78,177,139,207,111,237,149,282,100,328,146,371,101,400,126,400,230,0,230])
  polygon(ctx, '#48587c', [104,110,133,78,164,120,148,113,136,115,126,100])
  polygon(ctx, '#48587c', [253,133,282,100,307,126,289,122,278,116])
  polygon(ctx, '#283a57', [0,151,29,140,59,165,98,133,139,160,173,152,218,176,273,133,299,171,344,148,374,164,400,148,400,230,0,230])
  for (let row = 0; row < 3; row++) for (let i = 0; i < 25; i++) {
    const x = ((i * 79 + i * i * 7 + row * 37) % 410) - 5
    const y = 166 + row * 16 + (i * 73 % 16)
    const tall = 10 + (i * 23 % 25) + row * 9
    const color = ['#25374a', '#1e3040', '#192a38'][row]
    polygon(ctx, color, [x,y-tall,x+3,y-tall+7,x+6,y-tall+7,x+6,y-tall+12,x+9,y-tall+12,x+9,y-5,x+13,y-5,x+13,y+6,x-13,y+6,x-13,y-5,x-9,y-5,x-9,y-tall+12,x-6,y-tall+12,x-6,y-tall+7,x-3,y-tall+7])
    ctx.fillStyle = color; ctx.fillRect(x - 13, y + 5, 26, h - y)
  }
  ctx.fillStyle = '#243d45'; ctx.fillRect(0, 203, w, 3)
  ctx.fillStyle = '#14252f'; ctx.fillRect(0, 207, w, 23)
  for (let i = 0; i < 105; i++) {
    const x = (41 * i + i * i * 37) % w, y = 199 + (i * 7 % 30)
    ctx.fillStyle = i % 4 === 0 ? '#4f6c59' : '#2a4146'
    ctx.fillRect(x, y, 1 + i % 4, 1)
  }
}

export function drawSlash(ctx: CanvasRenderingContext2D, attack: Attack, now: number, scale: number) {
  if (attack.skill.english === 'MAGIC CLAW') {
    const time = (now - attack.at - 42) / 225
    if (time < 0 || time >= 1) return
    ctx.save()
    ctx.translate(attack.target.x, attack.target.y)
    ctx.rotate(attack.followUp ? -.32 : .28)
    ctx.scale(scale, scale)
    ctx.globalAlpha = (1 - time) ** .8
    for (const claw of [-1, 0, 1]) {
      ctx.save()
      ctx.translate(claw * 14, claw * 4)
      ctx.scale(1, .52 + .48 * Math.min(1, time * 5))
      polygon(ctx, attack.skill.color, [18,-32,9,-8,-4,13,-24,30,-10,7,0,-14])
      polygon(ctx, attack.skill.light, [15,-27,5,-6,-5,12,-19,25,-8,6,1,-12])
      ctx.restore()
    }
    ctx.restore()
    return
  }
  const t = (now - attack.at - 55) / 360
  if (t < 0 || t >= 1) return
  const { source, target, skill, angle } = attack
  const progress = Math.min(1, t * 3)
  const fade = Math.pow(1 - t, 1.55)
  const radius = 74 * scale
  ctx.save()
  ctx.globalAlpha = fade
  const curve = (color: string, width: number, start: number, end: number) => {
    ctx.strokeStyle = color; ctx.lineWidth = width
    ctx.beginPath(); ctx.ellipse(source.x, source.y, radius, radius * .65, angle, start, end); ctx.stroke()
  }
  const start = -skill.spread * .61, end = start + skill.spread * progress
  curve(skill.color, 11 * scale, start, end)
  curve(skill.light, 4 * scale, start + .08, end)
  curve('#fff9df', 1.5 * scale, start + .12, end)
  const dx = target.x - source.x, dy = target.y - source.y
  for (let i = 0; i < attack.sparks.length; i++) {
    const n = attack.sparks[i], step = (i / attack.sparks.length + progress) % 1
    const perp = (n - .5) * (20 + t * 30)
    const x = Math.round(source.x + dx * step - Math.sin(angle) * perp)
    const y = Math.round(source.y + dy * step + Math.cos(angle) * perp)
    ctx.fillStyle = i % 4 === 0 ? '#fff6d9' : skill.color
    ctx.fillRect(x, y, (i % 3 + 1) * scale, (i % 2 + 1) * scale)
  }
  ctx.restore()
}

export function drawImpact(ctx: CanvasRenderingContext2D, attack: Attack, now: number, width: number, reduced: boolean) {
  const age = now - attack.at - 93
  if (age < 0 || age > 830) return
  const t = Math.min(1, age / 440)
  const x = attack.target.x, y = attack.target.y
  if (t < 1) {
    ctx.save()
    ctx.translate(x, y)
    ctx.globalAlpha = (1 - t) ** 1.7
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6)
      const reach = 20 + t * 28 + attack.sparks[i] * 24
      polygon(ctx, i % 3 ? attack.skill.light : attack.skill.color, [3,-2,reach,-1,reach-6,2,11,4,3,3])
    }
    ctx.fillStyle = '#fff6df'; ctx.fillRect(-6,-6,12,12)
    ctx.restore()
  }
  if (!attack.hit) return
  const rise = reduced ? Math.min(20, age * .075) : 56 * (1 - Math.exp(-age / 155)) + Math.max(0, age - 180) * .038
  const font = Math.min(50, Math.max(31, width * .056))
  const scale = reduced ? 1 : 1 + .22 * Math.exp(-age / 105) * Math.sin(age / 29)
  ctx.save()
  ctx.globalAlpha = 1 - Math.max(0, (age - 510) / 320)
  const stagger = attack.followUp ? font * .9 : 0
  ctx.translate(Math.max(font * 1.2, Math.min(width - font * 1.2, x + stagger)), Math.max(font + 40, y - 17 - rise - stagger))
  ctx.scale(scale, scale)
  ctx.font = `${font}px "Archivo Black", monospace`
  ctx.textAlign = 'center'
  ctx.lineJoin = 'round'
  const gradient = ctx.createLinearGradient(0, -font * .7, 0, 0)
  gradient.addColorStop(0, '#fff3c7'); gradient.addColorStop(.41, attack.skill.light)
  gradient.addColorStop(.46, attack.skill.color); gradient.addColorStop(1, attack.skill.color)
  const damage = String(attack.damage)
  ctx.lineWidth = 8; ctx.strokeStyle = '#15192d'; ctx.strokeText(damage, 0, 2)
  ctx.lineWidth = 3; ctx.strokeStyle = '#fff1d7'; ctx.strokeText(damage, 0, 0)
  ctx.fillStyle = gradient; ctx.fillText(damage, 0, 0)
  ctx.restore()
}

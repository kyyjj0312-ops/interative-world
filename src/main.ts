const room = new URL(window.location.href).searchParams.get('room')

// Keep each import in its own loader so Vite preserves its CSS preload list.
// A conditional import chain can be folded into one preload with only the last
// branch's stylesheet by the build optimizer.
const rooms: Record<string, () => Promise<unknown>> = {
  'paper-pressure': () => import('./paper-pressure/main.js'),
  'little-grove': () => import('./grove/main.ts'),
  'bubble-wrap': () => import('./bubble/main.ts'),
  mochi: () => import('./mochi/main.tsx'),
  'clay-penguin': () => import('./penguin/main.ts'),
  'water-touch': () => import('./water/main.ts'),
  watertouch: () => import('./water/main.ts'),
  'rubber-human': () => import('./rubber/main.ts'),
  maplestory: () => import('./maple/main.ts'),
  'robot-arm': () => import('./robot/main.ts'),
  'moth-attack': () => import('./moth/main.ts'),
  'humanoid-dance': () => import('./dance/main.ts'),
}

const canonicalUrl = new URL('https://kyyjj0312-ops.github.io/interative-world/')
if (room && Object.hasOwn(rooms, room)) {
  canonicalUrl.searchParams.set('room', room === 'watertouch' ? 'water-touch' : room)
}
const canonicalLink = document.createElement('link')
canonicalLink.rel = 'canonical'
canonicalLink.href = canonicalUrl.href
document.head.append(canonicalLink)

const loadRoom = room && Object.hasOwn(rooms, room) ? rooms[room] : () => import('./workshop.ts')
void loadRoom()

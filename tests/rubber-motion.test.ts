import test from 'node:test'
import assert from 'node:assert/strict'
import { RubberMotion, flowPoint, insidePolygon } from '../src/rubber/model.ts'

test('the selected texture point follows its handle exactly; distant texture stays still', () => {
  const anchor = { x: 100, y: 100 }, offset = { x: 500, y: -150 }
  const grabbed = flowPoint(anchor, anchor, offset, 100)
  assert.ok(Math.hypot(grabbed.x - 600, grabbed.y + 50) < 1e-8)
  const distant = flowPoint({ x: -900, y: 800 }, anchor, offset, 100)
  assert.ok(Math.hypot(distant.x + 900, distant.y - 800) < .001)
})

test('the flow stays smooth and does not turn inside out even at maximum pull', () => {
  const anchor = { x: 0, y: 0 }, offset = { x: 540, y: 240 }, radius = 100, epsilon = .01
  for (let y = -250; y <= 300; y += 25) for (let x = -250; x <= 650; x += 25) {
    const p = flowPoint({ x, y }, anchor, offset, radius)
    const dx = flowPoint({ x: x + epsilon, y }, anchor, offset, radius)
    const dy = flowPoint({ x, y: y + epsilon }, anchor, offset, radius)
    const determinant = ((dx.x - p.x) * (dy.y - p.y) - (dy.x - p.x) * (dx.y - p.y)) / (epsilon * epsilon)
    assert.ok(Number.isFinite(determinant) && determinant > 0, `fold at ${x}, ${y}`)
    const source = flowPoint(p, anchor, offset, radius, true)
    assert.ok(Math.hypot(source.x - x, source.y - y) < .1, `inverse at ${x}, ${y}`)
  }
})

test('release overshoots elastically and settles back to its rest position', () => {
  const motion = new RubberMotion(), base = () => ({ x: 0, y: 0 })
  motion.begin(0, { x: .5, y: .5 }, { x: 300, y: -100 })
  for (let i = 0; i < 60; i++) motion.tick(1 / 60, base, 600)
  assert.ok(Math.abs(motion.handles[0].offset.x - 300) < .1)
  motion.release(0)
  let bounced = false
  for (let i = 0; i < 180; i++) {
    motion.tick(1 / 60, base, 600)
    bounced ||= motion.handles[0].offset.x < -1
  }
  assert.equal(bounced, true)
  assert.equal(motion.active, false)
  assert.equal(motion.stretch, 0)
})

test('the spring behaves consistently on 24, 30, 60 and 120 Hz screens', () => {
  const results = [24, 30, 60, 120].map(rate => {
    const motion = new RubberMotion()
    motion.begin(0, { x: .5, y: .5 }, { x: 300, y: 80 })
    for (let i = 0; i < rate / 2; i++) motion.tick(1 / rate, () => ({ x: 0, y: 0 }), 600)
    motion.release()
    for (let i = 0; i < rate / 2; i++) motion.tick(1 / rate, () => ({ x: 0, y: 0 }), 600)
    return motion.handles[0].offset.x
  })
  assert.ok(Math.max(...results) - Math.min(...results) < .05)
})

test('independent hands release independently and reset removes every deformation', () => {
  const motion = new RubberMotion()
  assert.equal(motion.begin(0, { x: .2, y: .5 }, { x: 100, y: 0 }), true)
  assert.equal(motion.begin(0, { x: .2, y: .5 }, { x: 100, y: 0 }), false)
  assert.equal(motion.begin(1, { x: .8, y: .5 }, { x: 500, y: 0 }), true)
  motion.release(0)
  assert.equal(motion.heldCount, 1)
  assert.equal(motion.handles[1].held, true)
  motion.reset()
  assert.equal(motion.active, false)
  assert.equal(motion.heldCount, 0)
})

test('only points inside the face silhouette are eligible for a grab', () => {
  const face = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 3 }, { x: 0, y: 3 }]
  assert.equal(insidePolygon({ x: 1, y: 1 }, face), true)
  assert.equal(insidePolygon({ x: 3, y: 1 }, face), false)
})

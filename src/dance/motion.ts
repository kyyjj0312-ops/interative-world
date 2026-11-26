import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Pose } from './vision.ts'

export const sides = ['left', 'right'] as const
type Side = typeof sides[number]
type Limb = 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle'
export type Joint = 'pelvis' | 'chest' | 'neck' | `${Side}-${Limb}`
export type RestPose = Record<Joint, Quaternion>

const down = new Vector3(0, -1, 0)
const up = new Vector3(0, 1, 0)
const forward = new Vector3(0, 0, 1)
const identity = new Quaternion()

export const connections = [
  [7, 2], [2, 0], [0, 5], [5, 8], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [27, 31], [24, 26], [26, 28], [28, 32],
]

export function visible(pose: Pose, index: number) {
  const p = pose.image[index]
  return !!p && p.visibility >= .48 && p.x >= -.01 && p.x <= 1.01 && p.y >= -.01 && p.y <= 1.01
}

function basis(horizontal: Vector3, vertical: Vector3, keepVertical = false) {
  const x = horizontal.clone().normalize()
  const y = vertical.clone().normalize()
  const z = x.clone().cross(y)
  if (z.lengthSq() < .015) return null
  z.normalize()
  if (keepVertical) x.crossVectors(y, z).normalize()
  else y.crossVectors(z, x).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
}

function midpoint(a: Vector3, b: Vector3) { return a.clone().lerp(b, .5) }

export function solvePose(pose: Pose | null, rest: RestPose) {
  const targets: Partial<RestPose> = {}
  let coverage: 'idle' | 'upper' | 'full' = 'idle'
  let offset = 0
  let ground = false
  if (!pose) return { targets, coverage, offset, ground }

  // Pose image coordinates grow right/down and toward the camera as depth decreases.
  // Negating X once matches the horizontally flipped camera preview.
  const world = pose.world.map(p => new Vector3(-p.x, -p.y, -p.z))
  const usable = (...indices: number[]) => indices.every(i => visible(pose, i) &&
    world[i]?.toArray().every(Number.isFinite))
  const across = (left: number, right: number) => world[right].clone().sub(world[left])
  const shoulders = usable(11, 12)
  const hips = usable(23, 24)
  const upper = usable(0) || [11, 12, 13, 14, 15, 16].some(index => usable(index))
  const feet = [23, 25, 27, 24, 26, 28].every(index => usable(index))
  coverage = upper ? (feet && shoulders ? 'full' : 'upper') : 'idle'
  if (coverage === 'idle') return { targets, coverage, offset, ground }
  ground = feet
  const center = hips ? [23, 24] : shoulders ? [11, 12] : null
  if (center) offset = (1 - pose.image[center[0]].x - pose.image[center[1]].x) * .72

  const pelvis = hips ? basis(across(23, 24), up) ?? identity : identity
  if (hips) targets.pelvis = pelvis
  const spine = shoulders && hips
    ? midpoint(world[11], world[12]).sub(midpoint(world[23], world[24]))
    : up
  const chest = shoulders ? basis(across(11, 12), spine, hips) ?? pelvis : pelvis
  if (shoulders) targets.chest = pelvis.clone().invert().multiply(chest)

  const face = usable(2, 5, 9, 10)
    ? basis(across(2, 5), midpoint(world[2], world[5]).sub(midpoint(world[9], world[10])))
    : usable(0, 7, 8) ? basis(across(7, 8), world[0].clone().sub(midpoint(world[7], world[8])).cross(across(7, 8))) : null
  if (face) targets.neck = chest.clone().invert().multiply(face)

  // Aim each segment in its parent's coordinates. This preserves limb lengths and keeps
  // joints attached to the correct shoulder/hip as the torso twists.
  function aim(name: Joint, parent: Quaternion, axis: Vector3, direction: Vector3 | null) {
    const local = rest[name]
    if (!direction || direction.lengthSq() < .000025) return parent.clone().multiply(local)
    const inverse = parent.clone().invert()
    const desired = direction.normalize().applyQuaternion(inverse)
    const bind = axis.clone().applyQuaternion(local)
    const rotation = new Quaternion().setFromUnitVectors(bind, desired).multiply(local)
    targets[name] = rotation
    return parent.clone().multiply(rotation)
  }
  const segment = (a: number, b: number) => usable(a, b) ? world[b].clone().sub(world[a]) : null
  sides.forEach((side, i) => {
    const arm = aim(`${side}-shoulder`, chest, down, segment(11 + i, 13 + i))
    const forearm = aim(`${side}-elbow`, arm, down, segment(13 + i, 15 + i))
    const hand = usable(15 + i, 17 + i, 19 + i)
      ? midpoint(world[17 + i], world[19 + i]).sub(world[15 + i]) : null
    aim(`${side}-wrist`, forearm, down, hand)
    const thigh = aim(`${side}-hip`, pelvis, down, segment(23 + i, 25 + i))
    const shin = aim(`${side}-knee`, thigh, down, segment(25 + i, 27 + i))
    aim(`${side}-ankle`, shin, forward, segment(29 + i, 31 + i))
  })

  return { targets, coverage, offset, ground }
}

import * as T from 'three'
import { sides, type Joint, type RestPose } from './motion.ts'

export function createRig() {
  const root = new T.Group()
  const joints = {} as Record<Joint, T.Group>
  const metal = (color: number, metalness: number, roughness: number) =>
    new T.MeshStandardMaterial({ color, metalness, roughness })
  const ceramic = metal(0xe5e9eb, .09, .55)
  const panel = metal(0x79828b, .55, .38)
  const alloy = metal(0x2b3036, .6, .42)
  const rubber = metal(0x121417, .22, .61)
  const machinedMetal = metal(0x656f78, .61, .32)
  const visor = metal(0x0b1017, .24, .17)
  const glow = new T.MeshBasicMaterial({ color: 0x8bbbc9 })
  const eye = new T.MeshBasicMaterial({ color: 0xa3e2f2 })
  const sphere = new T.SphereGeometry(1, 32, 24)
  const cylinder = new T.CylinderGeometry(1, 1, 1, 20)
  const box = new T.BoxGeometry(1, 1, 1)

  function mesh(parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number,
    w = 1, h = 1, d = 1) {
    const part = new T.Mesh(geometry, material)
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    parent.add(part)
    return part
  }

  function group(parent: T.Object3D, name: Joint, x: number, y: number, z = 0) {
    const node = new T.Group()
    node.name = name
    node.position.set(x, y, z)
    parent.add(node)
    joints[name] = node
    return node
  }

  // Armor panels use beveled profiles with a distinct silhouette around the actuators.
  function armor(parent: T.Object3D, outline: [number, number][], depth: number,
    material: T.Material, x = 0, y = 0, z = 0, bevel = .022) {
    const shape = new T.Shape(outline.map(([px, py]) => new T.Vector2(px, py)))
    const geometry = new T.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 1,
    })
    geometry.translate(0, 0, -depth / 2)
    return mesh(parent, geometry, material, x, y, z)
  }

  function actuator(parent: T.Object3D, radius: number, width: number) {
    mesh(parent, sphere, rubber, 0, 0, 0, radius, radius, radius)
    mesh(parent, cylinder, alloy, 0, 0, 0, radius * .94, width, radius * .94).rotation.z = Math.PI / 2
    for (const side of [-1, 1]) {
      mesh(parent, cylinder, panel, side * width * .51, 0, 0, radius * .79, .030, radius * .79).rotation.z = Math.PI / 2
      mesh(parent, cylinder, rubber, side * width * .58, 0, 0, radius * .58, .014, radius * .58).rotation.z = Math.PI / 2
      mesh(parent, cylinder, machinedMetal, side * width * .62, 0, 0, radius * .23, .011, radius * .23).rotation.z = Math.PI / 2
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * (i + .5) / 2
        mesh(parent, sphere, ceramic, side * width * .566, Math.sin(a) * radius * .68,
          Math.cos(a) * radius * .68, .009, .007, .007)
      }
    }
  }

  // Smooth axial sections form the molded shells around the separate drive train.
  function shell(parent: T.Group, profile: [number, number][], width: number, depth: number, z = 0, material = ceramic) {
    const curve = new T.SplineCurve(profile.map(([y, radius]) => new T.Vector2(radius, y)))
    const points = curve.getPoints(36)
    points.forEach(p => { p.x = Math.max(0, p.x) })
    return mesh(parent, new T.LatheGeometry(points, 36), material, 0, 0, z, width, 1, depth)
  }

  function link(parent: T.Group, length: number, width: number, depth: number) {
    const center = -length * .5
    mesh(parent, box, alloy, 0, center, 0, width * .65, length * .9, depth * .69)
    for (const side of [-1, 1]) {
      mesh(parent, cylinder, machinedMetal, side * width * .32, center, -depth * .33, .015, length * .77, .015)
    }
    shell(parent, [[-length * .85, 0], [-length * .81, .6], [-length * .67, .84], [-length * .31, 1],
      [-length * .19, .83], [-length * .15, 0]], width * .5, depth * .39, depth * .16)
  }

  const pelvis = group(root, 'pelvis', 0, 0)
  mesh(pelvis, box, rubber, 0, 0, -.025, .42, .20, .25)
  shell(pelvis, [[-.13, 0], [-.11, .64], [-.038, 1], [.09, .93], [.12, 0]], .245, .125, .065)
  mesh(pelvis, cylinder, machinedMetal, 0, .14, 0, .12, .047, .105)

  const chest = group(pelvis, 'chest', 0, .19)
  mesh(chest, cylinder, rubber, 0, .129, 0, .106, .34, .105)
  for (const y of [.038, .091, .144, .197]) mesh(chest, cylinder, alloy, 0, y, 0, .119, .024, .113)
  shell(chest, [[.19, 0], [.215, .46], [.35, .71], [.49, .97], [.59, 1], [.67, .7], [.695, 0]], .329, .16)
  armor(chest, [[-.139, .59], [.139, .59], [.12, .35], [-.12, .35]], .061, alloy, 0, 0, -.146, .027)
  for (let i = 0; i < 5; i++) mesh(chest, box, panel, 0, .395 + i * .032, -.203, .16, .011, .014)
  mesh(chest, box, glow, -.12, .541, .153, .052, .010, .009)
  mesh(chest, cylinder, alloy, 0, .72, 0, .064, .124, .064)

  const neck = group(chest, 'neck', 0, .746)
  shell(neck, [[.037, 0], [.071, .61], [.127, .91], [.207, 1], [.272, .79], [.296, 0]], .122, .114, -.011)
  armor(neck, [[-.085, .25], [.085, .25], [.107, .216], [.093, .126], [.057, .10],
    [-.057, .10], [-.093, .126], [-.107, .216]], .073, visor, 0, 0, .083, .021)
  mesh(neck, cylinder, machinedMetal, .024, .188, .14, .024, .012, .024).rotation.x = Math.PI / 2
  mesh(neck, cylinder, visor, .024, .188, .149, .015, .011, .015).rotation.x = Math.PI / 2
  mesh(neck, sphere, eye, -.047, .168, .14, .005, .005, .003)

  const soles: T.Object3D[] = []
  sides.forEach((side, i) => {
    const sign = i === 0 ? -1 : 1
    const upperArm = .60, forearm = .53, thigh = .77, shin = .72
    const shoulder = group(chest, `${side}-shoulder`, sign * .405, .57)
    shoulder.rotation.z = sign * .12
    actuator(shoulder, .122, .226)
    mesh(shoulder, sphere, ceramic, 0, .072, -.024, .108, .055, .092)
    link(shoulder, upperArm, .178, .172)
    const elbow = group(shoulder, `${side}-elbow`, 0, -upperArm)
    elbow.rotation.x = -.16
    actuator(elbow, .086, .174)
    link(elbow, forearm, .171, .159)
    const wrist = group(elbow, `${side}-wrist`, 0, -forearm)
    actuator(wrist, .060, .135)
    armor(wrist, [[-.065, -.026], [.065, -.026], [.06, -.115], [-.061, -.121]],
      .079, alloy, 0, 0, .008, .012)
    armor(wrist, [[-.057, -.04], [.056, -.04], [.051, -.098], [-.05, -.105]],
      .012, ceramic, 0, 0, .05, .008)
    for (const [index, x] of [-.045, -.015, .015, .045].entries()) {
      const fingerLength = [.065, .091, .099, .080][sign === 1 ? index : 3 - index]
      for (let segment = 0; segment < 3; segment++) {
        const y = -.123 - fingerLength * segment / 3
        const z = .012 + segment * .009
        mesh(wrist, sphere, machinedMetal, x, y, z, .010, .009, .010)
        mesh(wrist, box, rubber, x, y - fingerLength / 6, z, .016, fingerLength / 3, .019).rotation.x = -.25
      }
    }
    mesh(wrist, box, alloy, -sign * .067, -.080, .036, .023, .059, .028).rotation.z = -sign * .45
    mesh(wrist, sphere, machinedMetal, -sign * .075, -.107, .040, .012, .011, .013)
    mesh(wrist, box, rubber, -sign * .075, -.128, .045, .019, .034, .021)

    const hip = group(pelvis, `${side}-hip`, sign * .209, -.106)
    hip.rotation.z = sign * .052
    actuator(hip, .126, .257)
    link(hip, thigh, .229, .221)
    const knee = group(hip, `${side}-knee`, 0, -thigh)
    actuator(knee, .119, .253)
    mesh(knee, sphere, rubber, 0, 0, .071, .093, .088, .068)
    link(knee, shin, .196, .182)
    const ankle = group(knee, `${side}-ankle`, 0, -shin)
    actuator(ankle, .081, .201)
    armor(ankle, [[-.117, .022], [.117, .022], [.14, -.048], [.14, -.111], [-.14, -.111], [-.14, -.048]],
      .344, alloy, 0, -.005, .096, .018)
    mesh(ankle, box, rubber, 0, -.107, .101, .274, .040, .392)
    mesh(ankle, sphere, ceramic, 0, -.057, .168, .124, .039, .124)
    mesh(ankle, box, machinedMetal, 0, -.046, .270, .139, .024, .020)
    for (const z of [-.085, .297]) {
      const sole = new T.Object3D()
      sole.position.set(0, -.127, z)
      ankle.add(sole)
      soles.push(sole)
    }
  })

  const rest = {} as RestPose
  for (const name of Object.keys(joints) as Joint[]) rest[name] = joints[name].quaternion.clone()
  const point = new T.Vector3()
  function floor() {
    root.updateMatrixWorld(true)
    return Math.min(...soles.map(sole => sole.getWorldPosition(point).y)) - root.position.y
  }
  const baseHeight = -floor() + .018
  root.position.y = baseHeight
  return { root, joints, rest, floor, baseHeight }
}

import * as T from 'three'
import type { Phase } from './model.ts'
type Label = { text: string; point: T.Vector3 }

export function makeDrafting(scene: T.Scene, parts: T.Object3D[]) {
  const fine = new T.LineBasicMaterial({ color: '#c5e6eb', transparent: true, opacity: .73, depthTest: false, depthWrite: false })
  const cyan = new T.LineBasicMaterial({ color: '#7ed7df', transparent: true, opacity: .82, depthTest: false, depthWrite: false })
  const guide = new T.LineDashedMaterial({ color: '#7ecbd6', dashSize: .085, gapSize: .062, transparent: true, opacity: .56, depthTest: false, depthWrite: false })
  const edgeMat = new T.LineBasicMaterial({ color: '#b1e1ea', transparent: true, opacity: .26, depthWrite: false })
  const wireMat = new T.LineBasicMaterial({ color: '#8fdce6', transparent: true, opacity: .63, depthWrite: false })
  const fill = new T.MeshBasicMaterial({ color: '#1f4750', transparent: true, opacity: .81, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
  const meshes: { mesh: T.Mesh; material: T.Material | T.Material[]; edges: T.LineSegments; wire: T.LineSegments }[] = []
  for (const part of parts) {
    const components: T.Mesh[] = []
    part.traverse(object => { if (object instanceof T.Mesh) components.push(object) })
    for (const mesh of components) {
      const edges = new T.LineSegments(new T.EdgesGeometry(mesh.geometry, 27), edgeMat)
      const wire = new T.LineSegments(new T.WireframeGeometry(mesh.geometry), wireMat)
      wire.visible = false
      mesh.add(edges, wire)
      meshes.push({ mesh, material: mesh.material, edges, wire })
    }
  }
  let enabled = false
  function wireframe(value: boolean) {
    if (value === enabled) return
    enabled = value
    for (const { mesh, material, edges, wire } of meshes) {
      mesh.material = value ? fill : material
      edges.visible = !value
      wire.visible = value
    }
  }
  function line(capacity: number, material: T.LineBasicMaterial, segments = false) {
    const geometry = new T.BufferGeometry()
    const positions = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('position', positions)
    const object = segments ? new T.LineSegments(geometry, material) : new T.Line(geometry, material)
    object.frustumCulled = false
    object.renderOrder = 8
    scene.add(object)
    // Scale dashed marks by intervening world distance, not the line's sample count.
    const distances = new T.BufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage)
    if (material instanceof T.LineDashedMaterial) geometry.setAttribute('lineDistance', distances)
    return (points: T.Vector3[]) => {
      geometry.setDrawRange(0,points.length)
      let distance = 0
      for (let i = 0; i < points.length; i++) {
        positions.setXYZ(i,points[i].x,points[i].y,points[i].z)
        if (material instanceof T.LineDashedMaterial) {
          if (i) distance += points[i].distanceTo(points[i-1])
          distances.setX(i,distance)
        }
      }
      positions.needsUpdate = true
      if (material instanceof T.LineDashedMaterial) distances.needsUpdate = true
    }
  }
  const measure = line(46,fine,true), axes = line(30,cyan,true), project = line(8,guide)
  const yawArc = line(33,cyan), shoulderArc = line(33,cyan), elbowArc = line(33,cyan)
  const rangeArc = line(65,guide), trajectory = line(220,cyan)
  const path: T.Vector3[] = []
  let carrying = false
  let labels: Record<string, Label> = {}
  const previousTip = new T.Vector3(Infinity, Infinity, Infinity)
  let previousPhase: Phase | undefined
  const up = new T.Vector3(0,1,0)
  const forward = new T.Vector3(0,0,1)
  const arc = (center: T.Vector3, start: T.Vector3, normal: T.Vector3, angle: number, radius: number, samples = 32) =>
    Array.from({ length: samples + 1 }, (_,i) => start.clone().applyAxisAngle(normal,angle * i / samples).multiplyScalar(radius).add(center))
  const angle = (radians: number) => `${(radians * 180 / Math.PI).toFixed(1)}°`

  function update(base: T.Vector3, a: T.Vector3, b: T.Vector3, c: T.Vector3, tip: T.Vector3, bearing: number, controlX: number, phase: Phase) {
    if (previousPhase === phase && previousTip.equals(tip)) return
    previousTip.copy(tip)
    previousPhase = phase
    const radial = forward.clone().applyAxisAngle(up,bearing)
    const cross = up.clone().cross(radial)
    const arm = b.clone().sub(a).normalize(), fore = c.clone().sub(b).normalize()
    const pitch = Math.atan2(arm.y,arm.dot(radial))
    const flex = Math.acos(T.MathUtils.clamp(arm.dot(fore), -1, 1))
    const bendAxis = arm.clone().cross(fore).normalize()
    const j1 = arc(base.clone().setY(.66),forward,up,bearing,.96)
    const j2 = arc(a,radial,cross,-pitch,.74)
    const j3 = arc(b,arm,bendAxis,flex,.52)
    yawArc(j1); shoulderArc(j2); elbowArc(j3)
    const strokes: T.Vector3[] = []
    const dim = (start: T.Vector3, end: T.Vector3, offset: T.Vector3) => {
      const p = start.clone().add(offset), q = end.clone().add(offset)
      const crossTick = end.clone().sub(start).normalize().add(offset.clone().normalize()).multiplyScalar(.065)
      strokes.push(start,p,end,q,p,q, p.clone().sub(crossTick),p.clone().add(crossTick),q.clone().sub(crossTick),q.clone().add(crossTick))
      return p.clone().lerp(q,.5)
    }
    const l1 = dim(a,b,cross.clone().multiplyScalar(-.58))
    const l2 = dim(b,c,cross.clone().multiplyScalar(.59))
    const floor = new T.Vector3(tip.x,.055,tip.z)
    const origin = new T.Vector3(base.x,.055,base.z)
    const radius = Math.hypot(controlX,tip.z - base.z)
    const sector = Math.atan2(controlX,tip.z - base.z)
    // The projected control envelope uses the actual lateral input limit.
    const boundary = arc(base.clone().setY(-.632),forward.clone().applyAxisAngle(up,-sector),up,sector * 2,radius,64)
    rangeArc(boundary)
    project([origin,floor,tip])
    strokes.push(base.clone().setY(.27),base.clone().setY(1.24))
    for (const p of [a,b]) strokes.push(p.clone().addScaledVector(cross,-.58),p.clone().addScaledVector(cross,.58))
    for (const [pivot, points] of [[base.clone().setY(.66), j1], [a, j2], [b, j3]] as const) {
      for (const end of [points[0], points[points.length - 1]]) strokes.push(pivot.clone().lerp(end,.57),end)
    }
    measure(strokes)
    const arrows: T.Vector3[] = []
    for (const direction of [new T.Vector3(1,0,0),up,forward]) {
      const end = tip.clone().addScaledVector(direction,.63)
      const head = end.clone().addScaledVector(direction,-.12)
      const side = Math.abs(direction.y) > .5 ? new T.Vector3(.049,0,0) : new T.Vector3(0,.049,0)
      arrows.push(tip,end,end,head.clone().add(side),end,head.clone().sub(side))
    }
    axes(arrows)
    if (phase === 'holding') {
      if (!carrying) path.length = 0
      if (!path.length || tip.distanceTo(path[path.length - 1]) > .055) {
        if (path.length === 220) path.shift()
        path.push(tip.clone())
        trajectory(path)
      }
    }
    carrying = phase === 'holding'
    labels = {
      J1: { text: `J1  ${angle(bearing)}`, point: j1[19] },
      J2: { text: `J2  ${angle(pitch)}`, point: j2[17] },
      J3: { text: `J3  ${angle(flex)}`, point: j3[18] },
      L1: { text: `L1  ${a.distanceTo(b).toFixed(2)}`, point: l1 },
      L2: { text: `L2  ${b.distanceTo(c).toFixed(2)}`, point: l2 },
      X: { text: 'X', point: tip.clone().add(new T.Vector3(.67,0,0)) },
      Y: { text: 'Y', point: tip.clone().add(new T.Vector3(0,.67,0)) },
      Z: { text: 'Z', point: tip.clone().add(new T.Vector3(0,0,.67)) },
      TCP: { text: `TCP  ${[tip.x,tip.y,tip.z].map(value => value.toFixed(2)).join(' / ')}`, point: tip },
      R: { text: `R LIMIT  ${radius.toFixed(2)}`, point: boundary[49] },
    }
  }
  function clear() {
    path.length = 0
    carrying = false
    previousPhase = undefined
    trajectory(path)
  }
  function dispose() {
    for (const { mesh, material } of meshes) mesh.material = material
    fill.dispose()
  }
  return { update, wireframe, labels: () => labels, clear, dispose }
}

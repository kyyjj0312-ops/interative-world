import * as T from 'three'

const actions = ['웃기', '춤추기', '울기', '주저앉기'] as const
type Action = (typeof actions)[number] | '도망치기'

export function createReactions() {
  const effects = new T.Group()
  const tears = [-0.07, 0.07].map((x) => {
    const drop = new T.Mesh(
      new T.SphereGeometry(0.018, 10, 8),
      new T.MeshBasicMaterial({ color: '#75c9f4' }),
    )
    drop.position.set(x, 0.42, 0.168)
    drop.scale.y = 1.5
    effects.add(drop)
    return drop
  })
  const smile = new T.Mesh(
    new T.TorusGeometry(0.031, 0.005, 8, 22, Math.PI),
    new T.MeshBasicMaterial({ color: '#683b3c' }),
  )
  smile.position.set(0, 0.377, 0.184)
  smile.rotation.z = Math.PI
  effects.add(smile)

  let action: Action = '웃기',
    started = 0,
    count = 0,
    direction = 1,
    escapeAngle = 0
  let activeModel: T.Group | undefined

  return {
    next(model: T.Group, time: number, first: boolean) {
      if (first) {
        count = 0
        activeModel = model
        model.add(effects)
      }
      action = actions[count++ % actions.length]
      started = time
      return action
    },
    flee(angle: number, side: number, time: number) {
      action = '도망치기'
      started = time
      direction = side
      escapeAngle = angle
    },
    clear() {
      effects.removeFromParent()
      if (activeModel) {
        activeModel.position.y = 0
        activeModel.scale.setScalar(1)
        activeModel.rotation.x = 0
      }
      activeModel = undefined
    },
    update(model: T.Group, time: number, reduced: boolean) {
      const elapsed = Math.max(0, (time - started) / 1000)
      const wave = reduced ? 0 : Math.sin(elapsed * 15)
      model.position.y = 0
      model.scale.setScalar(1)
      model.rotation.set(0, 0, 0)
      smile.visible = action === '웃기'
      tears.forEach((drop, index) => {
        drop.visible = action === '울기'
        drop.position.y =
          0.43 - (reduced ? 0.07 : (elapsed * 0.43 + index * 0.064) % 0.14)
      })
      if (action === '웃기' && elapsed < 1.25) {
        model.rotation.z = wave * 0.09
        model.position.y = Math.abs(wave) * 0.035
      } else if (action === '춤추기') {
        model.rotation.z = wave * 0.23
        model.rotation.y = reduced ? 0.3 : Math.sin(elapsed * 7.5) * 0.62
        model.position.y = Math.abs(wave) * 0.095
      } else if (action === '울기') {
        model.rotation.x = 0.12
        model.rotation.z = wave * 0.045
      } else if (action === '주저앉기') {
        const sit = reduced ? 1 : T.MathUtils.smoothstep(elapsed, 0, 0.36)
        model.scale.y = 1 - sit * 0.19
        model.rotation.x = -0.13 * sit
        for (const limb of model.children) {
          if (limb.name === 'boot' || limb.name === 'leg')
            limb.position.z += 0.105 * sit
        }
      } else if (action === '도망치기') {
        model.rotation.y = (direction * Math.PI) / 2
        model.rotation.z = -direction * 0.15
        model.position.y = Math.abs(wave) * 0.05
        return {
          angle:
            escapeAngle +
            direction * 0.42 * T.MathUtils.smoothstep(elapsed, 0, 0.73),
          done: elapsed >= 0.73,
        }
      }
    },
  }
}

import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem.js'
import '@babylonjs/core/Particles/particleSystemComponent.js'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { Color4 } from '@babylonjs/core/Maths/math.color.js'
import { point } from './people.js'

// Smoke from the chimneys. One particle system for all houses: each puff starts at a random
// burning chimney. Hearths burn at meal times and in the evening, in cold seasons all day.
export function chimneySmoke(scene, manager, library, climate, fast) {
  // Ein Blockhausdorf lädt den Fachwerkschornstein nicht.
  const chimney = library.get('Chimney') ?? []
  const top = Math.max(0, ...chimney.map((m) => m.getBoundingInfo().boundingBox.maximum.y))
  const flues = manager.homes.map((h) => {
    const k = h.id % 3
    // Same flue position as the Chimney, KateChimney or Dymnik part in blueprint().
    const p =
      h.style === 'kate'
        ? point(h, 5.35, 7.425, h.id % 10 < 3 ? 4.66 : 4.52)
        : point(h, [2.19, 7.88, 3.57][k], 3.47, 7.448 + 0.26 * k + top - 0.05)
    return { home: h, at: new Vector3(p.x, p.h, -p.n), luck: fract(Math.sin(h.id * 91.37 + 7.1) * 4375.85) }
  })
  const puff = new DynamicTexture('Rauchwolke', 64, scene, true)
  const g = puff.getContext()
  for (let i = 0; i < 9; i++) {
    const x = 32 + 9 * Math.cos(i * 2.4),
      y = 32 + 9 * Math.sin(i * 2.4),
      r = g.createRadialGradient(x, y, 1, x, y, 15 + (i % 3) * 4)
    r.addColorStop(0, 'rgba(255,255,255,.34)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 64, 64)
  }
  puff.update()
  puff.hasAlpha = true
  const smoke = new ParticleSystem('Herdrauch', fast ? 360 : 900, scene)
  smoke.particleTexture = puff
  smoke.blendMode = ParticleSystem.BLENDMODE_STANDARD
  smoke.emitter = Vector3.Zero()
  smoke.minLifeTime = 5
  smoke.maxLifeTime = 9.5
  smoke.minEmitPower = 0.45
  smoke.maxEmitPower = 0.85
  smoke.direction1 = new Vector3(-0.12, 1, -0.12)
  smoke.direction2 = new Vector3(0.12, 1, 0.12)
  smoke.gravity = new Vector3(0.22, 0.03, 0.1)
  smoke.minAngularSpeed = -0.35
  smoke.maxAngularSpeed = 0.35
  smoke.minInitialRotation = 0
  smoke.maxInitialRotation = 6.283
  smoke.addSizeGradient(0, 0.45, 0.7)
  smoke.addSizeGradient(1, 3, 4.2)
  smoke.addColorGradient(0, new Color4(0.36, 0.34, 0.32, 0))
  smoke.addColorGradient(0.07, new Color4(0.44, 0.42, 0.4, 0.5))
  smoke.addColorGradient(0.6, new Color4(0.58, 0.57, 0.56, 0.3))
  smoke.addColorGradient(1, new Color4(0.6, 0.6, 0.6, 0))
  let burning = []
  smoke.startPositionFunction = (world, position) => {
    const f = burning[(Math.random() * burning.length) | 0]
    if (f) position.set(f.at.x + (Math.random() - 0.5) * 0.25, f.at.y, f.at.z + (Math.random() - 0.5) * 0.25)
  }
  smoke.emitRate = 0
  // Warm up on the first update, so the village already smokes when the player arrives.
  smoke.preWarmCycles = 110
  smoke.preWarmStepOffset = 10
  let next = -1,
    started = false
  return {
    smoke,
    flues,
    // force: after a jump in time, choose the hearths anew and warm the smoke up again.
    update(seconds, minute, x, n, night, force = false) {
      const light = 0.22 + 0.78 * (1 - night)
      smoke.textureMask.set(light, light, light, 1)
      if (force && started) {
        smoke.stop()
        smoke.reset()
        started = false
      }
      if (seconds < next && !force) return
      next = seconds + 2.5
      const meal =
        (minute > 330 && minute < 520) || (minute > 660 && minute < 790) || (minute > 1020 && minute < 1290)
      const share = Math.min(1, climate.state.rauch * (meal ? 1.25 : 0.45))
      const reach = fast ? 90 : 150
      burning = flues.filter(
        (f) => !f.home.noSmoke && climate.state.level <= 0 && f.luck < share && Math.hypot(f.at.x - x, -f.at.z - n) < reach,
      )
      smoke.emitRate = burning.length * (fast ? 2.2 : 3.6)
      if (!started) {
        started = true
        smoke.start()
      }
    },
  }
}
const fract = (v) => v - Math.floor(v)

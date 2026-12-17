import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem.js'
import '@babylonjs/core/Particles/particleSystemComponent.js'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js'
import { Vector3 as V } from '@babylonjs/core/Maths/math.vector.js'
import { Color4 as C } from '@babylonjs/core/Maths/math.color.js'
// Textures are masks drawn once per scene, including the streaks and flying embers.
export function effects(scene, sound) {
  const masks = new Map()
  function particles(name, at, limit, shape = 'fog') {
    if (!masks.has(shape)) {
      const mask = new DynamicTexture(shape, 64, scene, true),
        ctx = mask.getContext()
      const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32)
      g.addColorStop(0, 'white')
      g.addColorStop(0.42, '#ffffffaa')
      g.addColorStop(1, '#ffffff00')
      ctx.fillStyle = g
      if (shape === 'rain') ctx.fillRect(30, 0, 4, 64)
      else if (shape === 'chip') ctx.fillRect(24, 7, 17, 50)
      else ctx.fillRect(0, 0, 64, 64)
      mask.update()
      mask.hasAlpha = true
      masks.set(shape, mask)
    }
    const p = new ParticleSystem(name, limit, scene)
    p.particleTexture = masks.get(shape)
    p.emitter = at
    p.minLifeTime = 0.28
    p.maxLifeTime = 0.78
    p.updateSpeed = 0.015
    p.minEmitBox = new V(-0.16, 0, -0.16)
    p.maxEmitBox = new V(0.16, 0.18, 0.16)
    p.minSize = 0.13
    p.maxSize = 0.54
    p.direction1 = new V(-1, 0.8, -1)
    p.direction2 = new V(1, 2.1, 1)
    p.blendMode = ParticleSystem.BLENDMODE_STANDARD
    return p
  }
  function burst(pos, rock, water = false) {
    for (const chip of [true, false]) {
      const p = particles(water ? 'Gischt' : 'Bruch', pos.clone(), 32, chip ? 'chip' : 'fog')
      p.color1 = p.color2 = water
        ? new C(0.53, 0.81, 1, 0.75)
        : rock
          ? new C(0.63, 0.59, 0.49, 0.59)
          : new C(0.63, 0.385, 0.17, 0.55)
      if (chip) {
        p.minSize = 0.034
        p.maxSize = 0.14
        p.maxEmitPower = 2.6
        p.gravity = new V(0, -10, 0)
        p.maxAngularSpeed = 8
      }
      p.colorDead = new C(0.3, 0.3, 0.2, 0)
      p.emitRate = 0
      p.manualEmitCount = 28
      p.start()
      setTimeout(() => p.dispose(false), 1700)
    }
  }
  function audio(kind, delay = 0) {
    const c = sound.context
    if (!c || sound.muted) return
    const thunder = kind === 'thunder',
      stone = kind === 'stone'
    const t = c.currentTime + delay,
      duration = thunder ? 3.8 : stone ? 0.59 : 0.31
    const source = c.createBufferSource(),
      g = c.createGain(),
      filter = c.createBiquadFilter()
    const b = c.createBuffer(1, Math.floor(c.sampleRate * duration), c.sampleRate),
      x = b.getChannelData(0)
    for (let i = 0; i < x.length; i++)
      x[i] = (Math.random() * 2 - 1) * (thunder ? 0.65 + 0.32 * Math.sin(i * 0.00041) : 1)
    source.buffer = b
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(thunder ? 243 : stone ? 1550 : 866, t)
    filter.frequency.exponentialRampToValueAtTime(thunder ? 68 : 128, t + duration)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(thunder ? 0.8 : 0.21, t + (thunder ? 0.076 : 0.008))
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    source.connect(filter).connect(g).connect(c.destination)
    source.start(t)
    source.stop(t + duration)
  }
  return { particles, burst, audio }
}

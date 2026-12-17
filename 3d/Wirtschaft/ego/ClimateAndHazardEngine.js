import { Vector3 as V } from '@babylonjs/core/Maths/math.vector.js'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js'
import { CreateLines } from '@babylonjs/core/Meshes/Builders/linesBuilder.js'
import { PointLight } from '@babylonjs/core/Lights/pointLight.js'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js'
import { forecast, spec } from '../Hazards.ts'
import { weather, PRESETS } from './witterung.js'
import { distance } from './DestructionEngine.js'
import { VillageResponse } from './VillageResponse.js'
const { min, max, random, hypot } = Math

function river(scene) {
  const sheet = CreateGround('Bach und Aue', { width: 390, height: 390 }, scene)
  sheet.isPickable = false
  const material = new ShaderMaterial(
    'Schmelzwasser',
    scene,
    {
      vertexSource: `precision highp float; attribute vec3 position; uniform mat4 worldViewProjection,world;
 varying vec3 p;void main(){p=(world*vec4(position,1.)).xyz;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `precision highp float;varying vec3 p;uniform float clockTime,ice,night,bank,width;
 void main(){
 float lateral=abs(p.x-bank-2.7*sin(-p.z*.085));
 if(lateral>width) discard;
 float t=clockTime*(1.-ice);
 float wave=sin(p.x*11.+p.z*3.+t*1.7+sin(7.*p.z+t))+sin(p.z*21.-t*3.+sin(p.x*13.));
 float shine=pow(max(0.,wave*.5),5.);
 vec3 col=mix(vec3(.092,.235,.256),vec3(.61,.74,.79),ice)+vec3(.31,.38,.42)*shine;
 gl_FragColor=vec4(col*(1.-.75*night),mix(.69,.97,ice));}`,
    },
    {
      attributes: ['position'],
      uniforms: ['worldViewProjection', 'world', 'clockTime', 'ice', 'night', 'bank', 'width'],
      needAlphaBlending: true,
    },
  )
  sheet.material = material
  material.backFaceCulling = false
  return (d, w) => {
    sheet.position.set(d.move.pos.x, w.level, d.move.pos.z)
    material
      .setFloat('clockTime', w.sekunden)
      .setFloat('ice', +w.frozen)
      .setFloat('night', w.nacht)
      .setFloat('bank', d.land.bed(0))
      .setFloat('width', 3.3 + max(0, w.level + 0.27) * 3400)
  }
}
function downfall(d, snow) {
  const p = d.fx.particles(
    snow ? 'Schneefall' : 'Platzregen',
    new V(),
    d.fast ? 610 : 1750,
    snow ? 'fog' : 'rain',
  )
  p.minEmitBox = new V(-12, 0, -12)
  p.maxEmitBox = new V(12, 1, 12)
  p.minSize = snow ? 0.045 : 0.19
  p.maxSize = snow ? 0.115 : 0.47
  p.minLifeTime = p.maxLifeTime = snow ? 6 : 1.55
  p.color1 = p.color2 = new Color4(0.79, 0.88, 1, snow ? 0.89 : 0.53)
  p.colorDead = new Color4(0.58, 0.68, 0.78, 0)
  p.emitRate = 0
  p.start()
  return p
}
export class ClimateAndHazardEngine {
  constructor(d) {
    this.d = d
    this.chance = Math.random
    this.people = new VillageResponse(d)
    this.river = river(d.scene)
    this.rain = downfall(d, false)
    this.snow = downfall(d, true)
    this.flames = new Map()
    this.duration = 0
    this.nextStrike = 0
    this.fireTime = 0
    this.spread = 0
    this.light = new PointLight('Wetterleuchten', new V(), d.scene)
    this.light.renderPriority = 4
    this.light.diffuse = new Color3(0.67, 0.78, 1)
    this.light.intensity = 0
    this.light.range = 65
    this.light.setEnabled(false)
  }
  weather(dt, day) {
    const d = this.d,
      w = d.climate.state,
      { state } = d.read(),
      mode = state.hazards.mode
    if (this.date !== day || mode !== this.mode) {
      this.mode = mode
      this.date = day
      const base = weather(day, d.forced, d.style.climate).state
      const c = (this.conditions = forecast(day, state.site.x, state.site.z, mode))
      const season = { winter: 'winter', thaw: 'frühling', harvest: 'herbst', sun: 'sommer' }[mode]
      if (season) Object.assign(base, PRESETS[season])
      if (mode === 'auto' && d.forced.jahreszeit) c.winter = d.forced.jahreszeit === 'winter'
      if (c.winter) {
        c.rain = 0
        c.storm = c.flood = false
      }
      const { nacht, stunde, sekunden } = w
      Object.assign(w, base, {
        nacht,
        stunde,
        sekunden,
        wind: c.wind,
        storm: +c.storm,
        frozen: c.winter,
        flash: 0,
      })
      this.reported = state.hazards.flooded
      w.level = this.reported ? 0.35 : -0.49
      if (c.winter) w.schnee = max(0.78, w.schnee)
      this.duration = 0
      this.nextStrike = 4 + random() * 5
      d.dirty = true
    }
    const c = this.conditions
    this.duration += dt
    w.flash = max(0, w.flash - dt * 3.1)
    this.light.intensity = w.flash * 1450
    if (!w.flash) {
      this.light.setEnabled(false)
      this.bolt?.dispose()
      this.bolt = null
    }
    if (c.rain) {
      w.nässe = min(1, w.nässe + c.rain * dt * 0.113)
      w.trübung = max(w.trübung, 0.45 + c.rain * 0.55)
    }
    const prev = w.level
    if (!c.winter) {
      const goal = c.flood ? 0.38 : c.storm ? 0.22 : c.rain ? -0.24 : -0.49
      w.level += max(-dt * 0.085, min(goal - w.level, dt * (c.flood ? 0.098 : 0.016)))
    }
    if (w.level > 0.08 && !this.reported) {
      this.reported = true
      d.post({ op: 'flood' })
      d.message('Hochwasser · Ernteverluste und Umleitungen')
    }
    if (Math.floor(prev * 10) !== Math.floor(w.level * 10)) d.dirty = true
    this.river(d, w)
    for (const p of [this.rain, this.snow]) {
      const snow = p === this.snow
      p.emitter.copyFrom(d.move.pos).y += 9
      p.emitRate = (d.fast ? 0.45 : 1) * (snow ? (w.frozen ? 230 : 0) : 1150 * c.rain)
      p.direction1.set(-0.6 + c.wind * 2, snow ? -2.4 : -13, -0.7)
      p.direction2.set(c.wind * 4, snow ? -2 : -10, 0.7)
    }
    if (c.storm && this.duration >= this.nextStrike) {
      this.nextStrike = this.duration + 21 + random() * 28
      this.lightning()
    }
  }
  lightning(target) {
    const d = this.d,
      pos = d.move.pos
    let best = -Infinity
    if (!target)
      for (const p of d.parts.values()) {
        if (p.hidden || !/Roof|Prop_Fir|Grain/.test(p.kind)) continue
        const range = hypot(pos.x - p.x, pos.z + p.n)
        if (range > 65) continue
        const score = (p.height ?? p.h) + random() * 9 - range * 0.2
        if (score > best) {
          best = score
          target = p
        }
      }
    if (!target) return
    const point = d.center(target)
    if (target.thin) point.y += target.height * 0.38
    const points = [point]
    for (let i = 1; i <= 27; i++)
      points.push(point.add(new V(i * 0.34 + random() * 2 - 1, i * 1.86, random() * 2.5 - 1)))
    this.bolt?.dispose()
    this.bolt = CreateLines('Blitzschlag', { points }, d.scene)
    this.bolt.color = new Color3(1.7, 1.9, 2.4)
    this.bolt.isPickable = false
    this.light.position.copyFrom(point).y += 3
    this.light.setEnabled(true)
    this.light.intensity = 1700
    d.climate.state.flash = 1
    d.fx.audio('thunder', 0.32 + V.Distance(point, pos) / 343)
    d.strike(target, this.chance() < 0.22 ? 180 : 9, false, true, point)
    d.message('Blitzschlag · ' + (target.hidden ? 'Trümmer am Einschlagort' : 'Brandgefahr'))
  }
  kindle(source) {
    const d = this.d
    let near = 3.54,
      choice
    for (const p of d.parts.values()) {
      if (p.hidden || p.taken || p.key === source.key || d.damage.get(p.key)?.fire) continue
      const dist = distance(source, p)
      if (dist > near || p.h < d.climate.state.level || !spec(p.kind).fuel) continue
      near = dist
      choice = p
    }
    if (choice) d.strike(choice, 0, !!source.player, true)
  }
  flame(part) {
    const d = this.d,
      at = d.center(part)
    const fire = d.fx.particles('Funken', at, 96),
      smoke = d.fx.particles('Brandrauch', at, 48)
    fire.addColorGradient(0, new Color4(1, 0.84, 0.21, 0.97))
    fire.addColorGradient(0.45, new Color4(1, 0.245, 0.042, 0.86))
    fire.addColorGradient(1, new Color4(0.32, 0.058, 0.01, 0))
    fire.minSize = 0.19
    fire.maxSize = 0.68
    fire.emitRate = 93
    smoke.emitRate = 13
    smoke.minSize = 0.39
    smoke.maxSize = 1.38
    smoke.minLifeTime = 1.1
    smoke.maxLifeTime = 3.5
    smoke.color1 = smoke.color2 = new Color4(0.14, 0.125, 0.11, 0.44)
    smoke.colorDead = new Color4(0.28, 0.29, 0.26, 0)
    fire.start()
    smoke.start()
    const light = new PointLight('Brandherd', at, d.scene)
    light.renderPriority = 2
    light.diffuse = new Color3(1, 0.34, 0.052)
    light.range = 6
    return {
      at,
      fire,
      smoke,
      light,
      dispose() {
        fire.dispose(false)
        smoke.dispose(false)
        light.dispose()
      },
    }
  }
  extinguish(record) {
    if (!record?.fire) return
    const d = this.d
    d.updateDamage({ ...record, fire: false })
    const part = d.parts.get(record.key)
    if (part) d.fx.burst(d.center(part), false, true)
  }
  water() {
    const d = this.d,
      pos = d.move.pos
    if (!this.full) {
      const well = d.well.hidden
        ? Math.abs(d.land.bed(-pos.z) - pos.x) < 2.6
        : hypot(pos.x - d.well.x, pos.z + d.well.n) < 3.15
      if (!well)
        return d.message('Eimer am ' + (d.well.hidden ? 'Bach' : 'Brunnen am Marktplatz') + ' füllen')
      this.full = true
      return d.message('Eimer voll · Nahe am Brand N zum Löschen')
    }
    const nearest = this.active?.find(
      (f) => f.fire && d.parts.has(f.key) && V.Distance(pos, d.center(d.parts.get(f.key))) < 5.4,
    )
    if (!nearest) return d.message('Näher an den Brand herantreten.')
    this.full = false
    this.extinguish(nearest)
    d.message('Brand gelöscht')
  }
  tick(dt, t) {
    const d = this.d,
      w = d.climate.state
    if (this.date !== this.hearthDay && t > 1080) {
      this.hearthDay = this.date
      if (random() < (w.frozen ? 0.085 : 0.024)) {
        const source = [...d.parts.values()].find(
          (p) => /Hearth|Petschka|Chimney/.test(p.kind) && !p.hidden,
        )
        if (source) this.kindle(source)
      }
    }
    const fires = (this.active = [...d.damage.values()].filter(
      (f) => f.fire && d.parts.has(f.key) && !d.parts.get(f.key).hidden,
    ))
    this.fireTime += dt
    this.spread += dt
    const live = new Set()
    for (const f of fires) {
      const p = d.parts.get(f.key)
      if (w.level > f.h + 0.12) {
        this.extinguish(f)
        continue
      }
      if (this.fireTime >= 1) {
        d.strike(p, this.fireTime * spec(f.kind).fuel * (this.conditions.rain ? 1.8 : 3.75))
        if (!f.fire) continue
      }
      if (
        this.spread >= 4 &&
        fires.length < 10 &&
        this.chance() < 0.58 * spec(f.kind).fuel * (1 - 0.63 * this.conditions.rain)
      )
        this.kindle(f)
      if (live.size >= 6 || hypot(f.x - d.move.pos.x, f.n + d.move.pos.z) > 43) continue
      live.add(f.key)
      if (!this.flames.has(f.key)) this.flames.set(f.key, this.flame(p))
      const v = this.flames.get(f.key)
      v.light.intensity = 13 + random() * 8
      v.smoke.direction1.x = w.wind * 2 - 1
      v.smoke.direction2.x = 1 + w.wind * 2
      if (f.key.startsWith('transport/')) v.at.copyFrom(d.center(p))
    }
    for (const [key, fx] of this.flames)
      if (!live.has(key)) {
        fx.dispose()
        this.flames.delete(key)
      }
    if (this.fireTime >= 1) this.fireTime = 0
    if (this.spread >= 4) this.spread = 0
    this.people.update(dt, fires, (f) => this.extinguish(f))
  }
}

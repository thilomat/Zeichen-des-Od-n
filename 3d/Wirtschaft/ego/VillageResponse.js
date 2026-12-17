import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { prop, distance } from './DestructionEngine.js'
import { spec } from '../Hazards.ts'
const { min, max, hypot } = Math
function walk(a, b, step, radius = 0.15) {
  const gap = distance(a, b)
  if (gap <= radius + 1e-5) return true
  a.yaw = Math.atan2(a.x - b.x, b.n - a.n)
  const portion = min(step, gap - radius) / gap
  for (const k of ['x', 'n', 'h']) a[k] += (b[k] - a[k]) * portion
  return gap <= radius + step
}
// Timetables are evaluated from the clock. Temporary assignments own a separate position
// so a schedule refresh cannot teleport a responder back to work on every frame.
export class VillageResponse {
  constructor(d) {
    this.d = d
    this.tasks = new Map()
    this.now = 0
    this.nextFine = 0
    this.nextRepair = 0
    this.wool = new StandardMaterial('Walkloden', d.scene)
    this.wool.diffuseColor = new Color3(0.27, 0.18, 0.097)
    this.wool.specularColor.setAll(0.042)
  }
  dress() {
    const d = this.d
    for (const v of d.cast.visuals) {
      if (v.free) continue
      const p = v.person
      const wrap = d.climate.state.frozen && !['Sleep', 'Sit'].includes(p.clip)
      if (wrap && !v.hood) {
        const y = p.child ? 1.09 : 1.55
        const hood = (v.hood = CreateSphere(
          'Wollkapuze',
          { segments: 8, diameterX: 0.35, diameterY: 0.413, diameterZ: 0.345 },
          d.scene,
        ))
        hood.scaling.setAll(p.child ? 0.83 : 1)
        hood.parent = v.root
        hood.position.set(0, y + 0.105, -0.077)
        const scarf = CreateTorus(
          'Wollkragen',
          { diameter: 0.345, thickness: 0.096, tessellation: 17 },
          d.scene,
        )
        scarf.parent = hood
        scarf.position.set(0, -0.186, 0.066)
        hood.material = scarf.material = this.wool
        hood.isPickable = scarf.isPickable = false
      }
      v.hood?.setEnabled(wrap)
      if (p.bucket && !v.bucket) {
        const bucket = prop(d, 'Prop_Water_Bucket', 'Eimerkette', 0.39, -0.06, 0.53, v.root)
        v.bucket = bucket.root
        for (const m of bucket.meshes) m.breakable = null
      }
      v.bucket?.setEnabled(!!p.bucket)
    }
  }
  update(dt, fires, quench) {
    const d = this.d,
      { state, hero } = d.read(),
      w = d.climate.state,
      near = d.people.near
    this.now += dt
    const used = new Set()
    const task = (p, id) => {
      used.add(p)
      const prev = this.tasks.get(p)
      if (prev?.id === id) return prev
      const { x, n, h, yaw } = prev ?? p
      const a = { id, x, n, h, yaw, work: 0 }
      this.tasks.set(p, a)
      return a
    }
    const act = (p, a, activity, clip = 'Run_Play') =>
      Object.assign(p, { x: a.x, n: a.n, h: a.h, yaw: a.yaw, activity, clip })
    const closest = (target, allow) =>
      near.reduce(
        (best, p) =>
          !used.has(p) && !p.child && allow(p) && (!best || distance(p, target) < distance(best, target))
            ? p
            : best,
        null,
      )
    for (const p of near) {
      p.bucket = false
      if (
        state.hazards.blocked.includes(p.id) ||
        ((w.frozen || w.level > 0.08) && ['field', 'orchard', 'bee', 'wine', 'herb'].includes(p.job))
      ) {
        if (p.clip === 'Work') {
          p.activity = 'Arbeit ruht'
          p.clip = 'Idle'
        }
      }
    }
    if (w.level > 0.08) {
      for (const p of near) {
        const a = task(p, 'evacuate')
        if (!a.route) {
          const path = p.path.out
          let start = 0
          for (let i = 1; i < path.length; i++)
            if (distance(a, path[i]) < distance(a, path[start])) start = i
          a.route = path.slice(0, start + 1).reverse()
          if (p.home.style === 'kate') {
            const nest = p.home.people.find((q) => q.child)?.path?.out[0]
            a.route = nest ? [nest] : [{ x: p.home.x, n: p.home.z, h: 2 }]
          } else if (p.home.damaged && p.home.noStair) a.route = [{ x: d.well.x, n: d.well.n, h: 1.2 }]
        }
        if (a.route.length && walk(a, a.route[0], dt * 3.25)) {
          const found = a.route.shift()
          if (!a.route.length) a.h = found.h
        }
        act(
          p,
          a,
          a.route.length ? 'Flieht vor Hochwasser' : 'Wartet auf sinkende Pegel',
          a.route.length ? 'Run_Play' : 'Idle',
        )
      }
    } else {
      const player = { x: d.move.pos.x, n: -d.move.pos.z, h: d.move.pos.y }
      if (state.hazards.fine > 0) {
        const guard = closest(player, (p) => ['watch', 'patrol', 'merc'].includes(p.job))
        if (guard) {
          const a = task(guard, 'fine'),
            stop = walk(a, player, dt * 3.6, 1.76)
          act(guard, a, 'Halt! Sachbeschädigung!', stop ? 'Idle' : 'Run_Play')
          if (stop && hero.money > 0 && this.nextFine <= this.now) {
            this.nextFine = this.now + 2
            d.post({ op: 'fine', amount: min(hero.money, state.hazards.fine) })
          }
        }
      }
      for (const fire of fires.slice(0, 3)) {
        if (!fire.fire) continue
        const well = d.well.hidden ? { x: d.land.bed(fire.n), n: fire.n, h: 0 } : d.well
        const p =
          near.find((p) => this.tasks.get(p)?.id === fire.key && !used.has(p)) ??
          closest(well, (p) => !p.child)
        if (!p) break
        const a = task(p, fire.key),
          goal = a.full ? { ...fire, h: 0 } : well
        const stop = walk(a, goal, dt * 3.65, 1.55)
        act(p, a, a.full ? 'Löscht den Brand' : 'Holt Löschwasser', stop ? 'Work' : 'Run_Play')
        p.bucket = true
        if (stop && (a.work += dt) > 0.65) {
          if (a.full) quench(fire)
          else {
            a.full = true
            a.work = 0
          }
        }
      }
      const broken = [...d.damage.values()].find(
        (r) => r.hp === 0 && d.parts.has(r.key) && !['Grain', 'Prop_Fir'].includes(r.kind),
      )
      if (broken && !fires.length && this.now >= this.nextRepair) {
        const profession = spec(broken.kind).stone ? 'mason' : 'join'
        const p =
          closest(broken, (p) => p.job === profession) ??
          closest(broken, (p) => ['wood', 'smith', 'day'].includes(p.job))
        if (p) {
          const a = task(p, 'rebuild/' + broken.key),
            stop = walk(a, { ...broken, h: 0 }, dt * 2, 1.4)
          act(p, a, 'Wiederaufbau', stop ? 'Work' : 'Walk')
          if (stop && (a.work += dt) > 5) {
            d.post({ op: 'repair', key: broken.key, artisan: p.id })
            this.nextRepair = this.now + 12
          }
        }
      }
    }
    for (const [p, a] of this.tasks)
      if (!used.has(p)) {
        if (!near.includes(p) || walk(a, p, dt * 2.7, 0.32)) this.tasks.delete(p)
        else act(p, a, 'Auf dem Rückweg', 'Walk')
      }
  }
}

import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js'
import '@babylonjs/core/Physics/physicsEngineComponent.js'
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate.js'
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js'
import { Vector3 as V, Quaternion } from '@babylonjs/core/Maths/math.vector.js'
import { Ray } from '@babylonjs/core/Culling/ray.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { havok } from '../Havok.ts'
import { spec } from '../Hazards.ts'
import { unsupported } from './structure.js'
import { effects } from './HazardEffects.js'

const { min, max, sin, cos, hypot } = Math
export const position = (p) => new V(p.x, p.h, -p.n)
export const distance = (a, b) => hypot(a.x - b.x, a.n - b.n, a.h - b.h)
export function prop(cfg, kind, key, x, n, h = 0, parent = null) {
  const root = new TransformNode(key, cfg.scene)
  root.position.set(x, h, -n)
  root.parent = parent
  const obj = { key, kind, x, n, h, root, meshes: [] }
  for (const src of cfg.kit.get(kind)) {
    const m = src.createInstance(kind + '/' + key)
    m.parent = root
    m.isVisible = true
    m.isPickable = false
    m.breakable = obj
    obj.meshes.push(m)
    if (!parent) cfg.light.shadow.addShadowCaster(m, false)
  }
  return obj
}
export class DestructionEngine {
  static async create(cfg) {
    const plugin = new HavokPlugin(true, await havok())
    if (!cfg.scene.enablePhysics(new V(0, -9.81, 0), plugin)) throw Error('Havok konnte nicht starten')
    cfg.scene.getPhysicsEngine().setSubTimeStep(1000 / 60)
    return new DestructionEngine(cfg)
  }
  constructor(cfg) {
    Object.assign(this, cfg)
    const { hazards } = cfg.read().state
    this.damage = new Map(hazards.damage.map((d) => [d.key, { ...d }]))
    this.queue = []
    this.pending = false
    this.parts = new Map()
    this.debris = []
    this.solids = new Map()
    this.fx = effects(this.scene, this.sound)
    this.well = prop(cfg, 'Prop_Village_Well', 'well', -5.8, 1.14, cfg.land.relief(-5.8, 1.14))
    this.well.box = CreateBox('Brunnenrand', { width: 1.88, height: 1.25, depth: 1.88 }, this.scene)
    this.well.box.parent = this.well.root
    this.well.box.position.y = 0.57
    this.well.box.isVisible = false
    this.well.box.checkCollisions = true
    this.bucket = prop(cfg, 'Prop_Water_Bucket', 'bucket', -4.39, 0.45, -0.04)
    this.axe = prop(cfg, 'Prop_Axe', 'axe', 0.33, 0.58, -0.32, cfg.camera)
    this.axe.root.setEnabled(false)
    this.cool = 0
    this.hitstop = 0
    this.dirty = true
  }
  // The worker alone books money, material and harvest losses. Changes are batched per microtask.
  post(event) {
    this.queue.push(event)
    if (!this.pending) queueMicrotask(() => this.flush())
  }
  async flush() {
    if (this.pending) return this.inFlight
    if (!this.queue.length) return
    this.pending = true
    const events = this.queue.splice(0)
    this.inFlight = this.transact('disaster', { events })
      .then(({ receipt, state }) => {
        for (const event of events) {
          if (event.op === 'repair') {
            const paid = receipt?.events.some((e) => e.op === 'repair' && e.key === event.key)
            if (paid) {
              this.damage.delete(event.key)
              this.dirty = true
              this.message('Wiederaufbau abgeschlossen · Lohn und Baustoffe verbucht')
            } else this.message('Wiederaufbau wartet auf Baustoffe oder Geld.')
          }
          if (event.op === 'fine' && receipt?.price)
            this.message('Bußgeld bezahlt · −' + receipt.price + ' K')
        }
        if (state?.hazards.flooded) for (const d of this.damage.values()) if (d.h < 0.39) d.fire = false
      })
      .catch((e) => {
        this.queue.unshift(...events)
        this.message(e.message)
        this.retry = true
      })
      .finally(() => {
        this.pending = false
        if (!this.retry && this.queue.length) this.flush()
      })
    return this.inFlight
  }
  async drain() {
    do {
      this.retry = false
      await this.flush()
      if (this.retry) throw Error('Schadensbuchung ausstehend')
    } while (this.pending || this.queue.length)
  }
  sync(force = false) {
    const stamp = this.blocks.epoch + '/' + this.land.epoch
    if (!force && !this.dirty && stamp === this.stamp) return
    this.stamp = stamp
    this.dirty = false
    const groups = new Map()
    this.parts.clear()
    for (const block of this.blocks.blocks.values()) {
      const h = block.home
      if (!h) continue
      if (!groups.has(h)) groups.set(h, unsupported(h, this.damage))
      const gone = groups.get(h)
      for (const p of block.pieces) {
        this.parts.set(p.key, p)
        const hide = gone.has(p.index)
        if (hide && p.hidden === false && this.damage.get(p.key)?.hp !== 0 && this.debris.length < 34)
          this.shatter(p)
        this.visible(p, hide)
      }
      for (const b of block.walls) if (b.ownerIndex !== undefined) b.setEnabled(!gone.has(b.ownerIndex))
    }
    for (const p of [this.well, this.bucket, ...this.land.fixtures.values()]) {
      this.parts.set(p.key, p)
      this.visible(p, this.damage.get(p.key)?.hp === 0)
    }
    this.land.refreshFixtures()
    this.light.invalidate()
  }
  visible(p, hide) {
    if (p.thin) {
      p.hide(
        hide ||
          (p.kind === 'Grain' && (this.climate.state.frozen || this.climate.state.level > p.h + 0.17)),
      )
      return
    }
    if (p.hidden === hide) return
    p.hidden = hide
    p.root.setEnabled(!hide && (!p.taken || !!p.lid))
    if (p.box) p.box.setEnabled(!hide && !p.taken)
  }
  freightState() {
    for (const p of this.transport || []) this.parts.delete(p.key)
    this.transport = []
    for (const v of this.freight.pool)
      if (v.visible) {
        for (const obj of v.parts) {
          if (obj.kind !== v.vehicle && obj.kind !== 'Crate') continue
          const a = obj.root.getAbsolutePosition()
          obj.x = a.x
          obj.h = a.y
          obj.n = -a.z
          obj.key = 'transport/' + v.driver.id + '/' + (obj.kind === 'Crate' ? 'cargo' : 'body')
          const wreck = this.damage.get(obj.key)?.hp === 0
          obj.root.setEnabled(!wreck)
          obj.hidden = wreck
          if (obj.kind !== 'Crate') {
            v.box.setEnabled(!wreck)
            v.wreck = wreck
          }
          this.transport.push(obj)
          this.parts.set(obj.key, obj)
        }
      }
  }
  descriptor(p) {
    const owner =
      p.kind === 'Loom'
        ? p.home.people.find((a) => a.job === 'weave')
        : p.kind === 'MarketStall'
          ? p.home.people.find((a) => a.trade)
          : p.plot
            ? this.people.people.find((a) => a.plotId === p.plot.id) ||
              this.people.people.find((a) => a.job === p.plot.job)
            : null
    return {
      key: p.key,
      kind: p.kind,
      x: p.x,
      n: p.n,
      h: p.h,
      home: p.home?.id,
      hp: spec(p.kind).hp,
      fire: false,
      worker: owner?.id,
      job: owner?.job,
    }
  }
  updateDamage(d) {
    this.damage.set(d.key, d)
    this.post({ op: 'change', value: { ...d } })
    if (d.hp === 0) this.dirty = true
  }
  strike(p, power, player = false, ignite = false, point = null) {
    if (!p || p.hidden || p.taken) return false
    const a = spec(p.kind)
    if (ignite && !a.fuel) {
      if (player) this.message('Dieses Material brennt nicht.')
      return false
    }
    const d = this.damage.get(p.key) ?? this.descriptor(p)
    if (p.key.startsWith('transport/')) Object.assign(d, { x: p.x, n: p.n, h: p.h })
    if (d.hp <= 0) return false
    d.hp = max(0, d.hp - power)
    d.fire = d.hp > 0 && (ignite || d.fire)
    d.player = !!(d.player || player)
    this.updateDamage(d)
    if (d.hp === 0) {
      this.shatter(p)
      this.sync()
      if (p.key === 'well') this.message('Brunnen zerstört · Wasser muss vom Bach geholt werden')
      else if (player) this.message('Zerstört · Die Wache ist alarmiert')
    } else if (player)
      this.message(
        ignite
          ? 'Brand ausgelöst · Die Wache ist alarmiert'
          : 'Struktur · ' + Math.ceil(d.hp) + ' / ' + a.hp,
      )
    if (player || d.hp === 0) {
      this.fx.burst(point ?? this.center(p), a.stone)
      this.fx.audio(a.stone ? 'stone' : 'wood')
    }
    return true
  }
  center(p) {
    if (p.thin) return position(p).addInPlaceFromFloats(0, p.height * 0.54, 0)
    const node = p.root
    if (!node || node.isDisposed()) return position(p)
    const { min: lo, max: hi } = node.getHierarchyBoundingVectors(true)
    return lo.add(hi).scale(0.5)
  }
  ray(length = 3.24) {
    const m = this.move,
      d = new V(sin(m.yaw) * cos(m.pitch), sin(m.pitch), -cos(m.yaw) * cos(m.pitch))
    const ray = new Ray(m.pos.add(new V(0, this.actions.duck ? 1.08 : 1.6, 0)), d, length)
    const hit = this.scene.pickWithRay(
      ray,
      (m) =>
        m.isEnabled() &&
        ((m.breakable && m.breakable !== this.axe && m.isVisible) || m.metadata?.target?.person),
      false,
    )
    let best = hit?.hit ? hit.distance : length,
      obj = hit?.pickedMesh?.breakable,
      point = hit?.pickedPoint
    for (const p of this.land.fixtures.values()) {
      if (p.hidden || hypot(p.x - m.pos.x, p.n + m.pos.z) > length + 2) continue
      const c = position(p),
        r = p.radius
      if (p.kind === 'Hedge') c.addInPlaceFromFloats(cos(p.yaw), 0, -sin(p.yaw))
      const dx = p.kind === 'Hedge' ? Math.abs(cos(p.yaw)) + 0.1 : r,
        dz = p.kind === 'Hedge' ? Math.abs(sin(p.yaw)) + 0.1 : r
      const low = c.subtract(new V(dx, 0, dz)),
        high = c.add(new V(dx, p.height, dz))
      if (!ray.intersectsBoxMinMax(low, high)) continue
      const t = max(0, V.Dot(c.add(new V(0, 0.6, 0)).subtract(ray.origin), d))
      if (t < best) {
        best = t
        obj = p
        point = ray.origin.add(d.scale(t))
      }
    }
    return { obj, point }
  }
  attack(fire = false, force = false) {
    if (
      this.cool > 0 ||
      this.actions.busy ||
      this.actions.job ||
      this.actions.mounted ||
      this.actions.down ||
      this.actions.climbing
    )
      return true
    if (!force && !fire && this.actions.canFace(2.5)) return false
    const { obj, point } = this.ray(fire ? 4.6 : 3)
    if (!obj) {
      if (fire || force) this.message('Eine Wand, Einrichtung oder Pflanze anvisieren.')
      return fire || force
    }
    if (!fire) {
      this.cool = 0.43
      this.hitstop = 0.066
      this.axe.root.setEnabled(true)
    }
    this.strike(obj, fire ? 0 : 26, true, fire, point)
    return true
  }
  // Havok has its own nearby static contacts; streaming geometry belongs to the old walker.
  contacts(center) {
    for (const m of this.scene.meshes) {
      const terrain = m.name.startsWith('Trift ')
      if (
        (!terrain && (!m.checkCollisions || m.metadata?.slope)) ||
        !m.isEnabled() ||
        this.solids.has(m)
      )
        continue
      const box = m.getBoundingInfo().boundingBox
      if (!box.intersectsSphere({ centerWorld: center, radiusWorld: 10 })) continue
      if (terrain) {
        this.solids.set(
          m,
          new PhysicsAggregate(m, PhysicsShapeType.MESH, { mass: 0, friction: 0.83 }, this.scene),
        )
      } else {
        const staticNode = new TransformNode('Kontakt', this.scene)
        staticNode.position.copyFrom(box.centerWorld)
        const aggregate = new PhysicsAggregate(
          staticNode,
          PhysicsShapeType.BOX,
          { mass: 0, extents: box.extendSizeWorld.scale(2), center: V.Zero() },
          this.scene,
        )
        this.solids.set(m, {
          dispose() {
            aggregate.dispose()
            staticNode.dispose()
          },
        })
      }
    }
  }
  shatter(p) {
    const shards = this.kit.fractures.get(p.kind)
    if (!shards?.length || this.debris.length >= 48) return
    const center = position(p)
    this.contacts(center)
    const rot = Quaternion.RotationYawPitchRoll(p.root?.rotation.y ?? p.yaw ?? 0, 0, 0)
    const size = p.scale ?? 1
    for (const shard of shards) {
      if (this.debris.length >= 48) break
      const root = new TransformNode(p.kind + ' · Bruch', this.scene)
      root.rotationQuaternion = rot.clone()
      const offset = new V()
      shard.offset.scale(size).rotateByQuaternionToRef(rot, offset)
      root.position.copyFrom(center.add(offset))
      let low = new V(1e6, 1e6, 1e6),
        high = low.negate()
      for (const src of shard.sources) {
        const piece = src.createInstance('Splitter')
        piece.parent = root
        piece.isVisible = true
        piece.isPickable = false
        piece.scaling.setAll(size)
        const box = src.getBoundingInfo().boundingBox
        low.minimizeInPlace(box.minimum)
        high.maximizeInPlace(box.maximum)
      }
      const extents = high
        .subtract(low)
        .scale(size * 0.79)
        .maximizeInPlaceFromFloats(0.036, 0.036, 0.036)
      const mass = min(
        24,
        max(0.45, extents.x * extents.y * extents.z * (spec(p.kind).stone ? 250 : 85)),
      )
      const agg = new PhysicsAggregate(
        root,
        PhysicsShapeType.BOX,
        { mass, extents, center: V.Zero(), friction: 0.7, restitution: 0.15 },
        this.scene,
      )
      const v = offset.normalize().scale(1.7)
      v.y += 2.1 + Math.random()
      agg.body.applyImpulse(v.scale(mass), root.position.add(new V(0.04, 0.023, 0.06)))
      this.debris.push({ root, agg, life: 3.4 + Math.random() })
    }
  }
  tick(dt) {
    this.cool = max(0, this.cool - dt)
    this.hitstop = max(0, this.hitstop - dt)
    if (this.cool > 0) this.axe.root.rotation.x = 0.8 - 2.18 * sin((Math.PI * this.cool) / 0.43)
    else this.axe.root.setEnabled(false)
    this.sync()
    this.freightState()
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const f = this.debris[i]
      if ((f.life -= dt) <= 0) {
        f.agg.dispose()
        f.root.dispose()
        this.debris.splice(i, 1)
      }
    }
    for (const [m, agg] of this.solids)
      if (!this.debris.length || m.isDisposed() || !m.isEnabled()) {
        agg.dispose()
        this.solids.delete(m)
      }
  }
}

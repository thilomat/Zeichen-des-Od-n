import { ActorRig, model } from './ActorRig.ts'
import { W20Overlay } from './W20Overlay.ts'
import { DSARulesEngine, heroDefaults, clamp, d, roll, talents, pain } from '../DSARulesEngine.ts'
import type { Check } from '../DSARulesEngine.ts'
import type { Scene } from '@babylonjs/core/scene.js'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js'
import { Ray } from '@babylonjs/core/Culling/ray.js'
import { Vector3 as V } from '@babylonjs/core/Maths/math.vector.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { PointLight } from '@babylonjs/core/Lights/pointLight.js'
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js'
type Guard = { x: number; n: number; h: number; name: string; job: string; yaw: number; clip: string }
type Movement = {
  pos: V
  body: Mesh
  yaw: number
  pitch: number
  keys: Set<string>
  jump(duration: number): boolean
  aim(): void
  stop(): void
  roofAt(x: number, n: number): number
  step(dt: number, onStep: () => void, factor: number, roll: boolean): void
}
type Setup = {
  scene: Scene
  camera: FreeCamera
  move: Movement
  shadow: ShadowGenerator
  relief: (x: number, n: number) => number
  finish: (m: PBRMaterial) => void
  weather: { nässe: number; schnee: number }
  roadOpen: () => boolean
  reward: () => void
  guards: () => Guard[]
  message: (s: string) => void
  save: () => void
  rules: DSARulesEngine
}
type Motion = { name: string; duration: number; left: number; upper: boolean; after?: () => void }
const { sin, cos, hypot, max, min, PI } = Math
const center = new V(0, 1.3, 0)
const guardJobs = new Set(['watch', 'patrol', 'merc'])
const cool = ['#fe7215', '#ab9bff', '#49e9a1', '#7edbff']
function impact(scene: Scene, from: V, to: V, index: number, strength: number) {
  const mat = new StandardMaterial('Astrallicht', scene)
  mat.disableLighting = true
  mat.emissiveColor = Color3.FromHexString(cool[index])
  const light = new PointLight('Astralkraft', from.clone(), scene)
  light.diffuse = mat.emissiveColor
  light.range = 3 + strength * 0.4
  const sparks = Array.from({ length: 11 + 4 * strength }, (_, i) => {
    const m = CreateSphere('Funke', { diameter: i === 0 ? 0.125 : 0.057, segments: 3 }, scene)
    m.material = mat
    m.isPickable = false
    return m
  })
  let t = 0
  const observer = scene.onBeforeRenderObservable.add(() => {
    t += min(0.1, scene.getEngine().getDeltaTime() / 1000)
    V.LerpToRef(from, to, min(1, t * 2), light.position)
    light.intensity = (1 - t) * (10 + strength * 3)
    sparks.forEach((s, i) => {
      const a = t * 7 + i * 2.39,
        r = i ? (0.13 + strength * 0.035) * sin(t * PI) * (0.6 + (i % 3) * 0.36) : 0
      s.position
        .copyFrom(light.position)
        .addInPlaceFromFloats(r * cos(a), r * sin(a) + t * t * (i % 4) * 0.37, r * sin(2 * a))
      s.scaling.setAll(max(0, (1 - t) * (1 + strength * 0.14)))
    })
    if (t >= 1) {
      observer.remove()
      sparks.forEach((s) => s.dispose())
      light.dispose()
      mat.dispose()
    }
  })
}
export class DSAActionController {
  config: Setup
  rules: DSARulesEngine
  hero: ActorRig
  horse: ActorRig
  trainer: ActorRig
  outlaw: ActorRig
  road = false
  warned = false
  pursuit = false
  get rival() {
    return this.road ? this.outlaw : this.trainer
  }
  foe = new DSARulesEngine()
  tray?: W20Overlay
  last?: Check
  seen = 0
  mounted = false
  third = false
  busy = false
  combo = 0
  blocking = 0
  bout = 0
  riposte = 0
  down = 0
  recovery = 0
  foeHit = 0
  haste = 0
  jumpTime = 0
  job?: Motion
  climbing?: { to: V; from: V; phase: number }
  private sensor = 0
  private regen = 0
  private coldTime = 0
  private lastSave = 0
  private travel = 0
  private slip = 0
  private leapFailed = false
  private activeView = false
  private recent = ''
  static async create(setup: Setup) {
    const [human, horse] = await Promise.all(
      ['Char_Humanoid_Rig.glb', 'Mount_Horse.glb'].map((n) => model(setup.scene, n)),
    )
    return new DSAActionController(setup, human, horse)
  }
  constructor(
    cfg: Setup,
    human: Awaited<ReturnType<typeof model>>,
    mount: Awaited<ReturnType<typeof model>>,
  ) {
    this.config = cfg
    this.rules = cfg.rules
    const { scene, shadow, relief } = cfg
    this.hero = new ActorRig(scene, human, shadow, 'Held')
    this.horse = new ActorRig(scene, mount, shadow, 'Falk', true)
    this.trainer = new ActorRig(scene, human, shadow, 'Waffenmeister')
    this.outlaw = new ActorRig(scene, human, shadow, 'Wegelagerer')
    this.outlaw.root.position.set(0.66, relief(0.66, 36), -36)
    this.outlaw.root.setEnabled(!cfg.roadOpen())
    // Keep the material inputs from Blender and use the same procedural cloth as the villagers.
    for (const [actor, tint] of [
      [this.hero, '#335c67'],
      [this.trainer, '#92733d'],
      [this.outlaw, '#87342c'],
    ] as const) {
      for (const mesh of actor.meshes) {
        if (!(mesh.material instanceof PBRMaterial)) continue
        const fabric = mesh.material.clone(mesh.material.name + ' · ' + actor.root.name)
        cfg.finish(fabric)
        if (fabric.name.includes('Tunic')) fabric.albedoColor = Color3.FromHexString(tint)
        mesh.material = fabric
      }
    }
    this.horse.root.position.set(-2.39, relief(-2.39, 1.71), -1.71)
    this.horse.root.rotation.y = 1.09
    this.rival.root.position.set(-3.85, relief(-3.85, -2.16), 2.16)
    this.rival.root.rotation.y = 1.39
    this.foe.hero.RS = 1
    for (const [kind, rig, w, h, l] of [
      ['Pferd', this.horse, 1, 2.1, 2.7],
      ['Fechtplatz', this.trainer, 0.67, 1.84, 0.63],
      ['Wegelagerer', this.outlaw, 0.67, 1.84, 0.63],
    ] as const) {
      const b = CreateBox(kind, { width: w, height: h, depth: l }, scene)
      b.parent = rig.root
      b.position.y = h / 2
      b.isVisible = false
      b.metadata = { ray: true, target: { kind, meshes: rig.meshes, root: rig.root } }
    }
  }
  async persuade() {
    if (!this.road || this.recovery || this.config.roadOpen() || this.pursuit || this.testing) return
    const result = await this.test('Überreden', 2)
    if (result.success) {
      this.config.reward()
      this.outlaw.root.setEnabled(false)
      this.say('Der Wegelagerer lässt dich passieren · +8 AP')
    } else {
      this.pursuit = true
      this.say('Der Wegelagerer greift an!')
    }
  }
  private roadEncounter(dt: number) {
    const pos = this.m.pos
    const active = pos.z < -19 && (!this.config.roadOpen() || (this.road && this.recovery > 0))
    if (active !== this.road) {
      this.road = active
      this.foe = new DSARulesEngine(this.rules.edition)
      this.foe.hero.RS = 1
      this.bout = this.riposte = this.recovery = this.foeHit = 0
      this.pursuit = false
    }
    if (!this.road) {
      const open = this.config.roadOpen()
      if (this.outlaw.root.isEnabled() === open) this.outlaw.root.setEnabled(!open)
      return
    }
    if (this.recovery) return
    const delta = this.focus,
      dist = delta.length()
    if (dist < 8 && !this.warned) {
      this.warned = true
      this.say('Wegelagerer · Absteigen und mit E überreden oder kämpfen')
    }
    if (this.bout > 0) this.pursuit = true
    if (!this.pursuit || this.down || dist > 13 || this.mounted) return
    const body = this.outlaw.root.position
    this.bout = 3
    if (dist > 1.48 && this.foeHit <= 0) {
      const v = delta.normalizeToNew().scale(min(dt * 2.6, dist - 1.42))
      body.x = clamp(body.x - v.x, -1.45, 1.45)
      body.z = clamp(body.z - v.z, -48, -24)
      body.y = this.config.relief(body.x, -body.z)
    }
    if (this.near && this.riposte <= 0) this.riposte = 1.6
  }
  get m() {
    return this.config.move
  }
  get h() {
    return this.rules.hero
  }
  get forward() {
    return new V(sin(this.m.yaw), 0, -cos(this.m.yaw))
  }
  touchSneak = false
  get duck() {
    return (
      !this.mounted &&
      (this.touchSneak || this.m.keys.has('ControlLeft') || this.m.keys.has('ControlRight'))
    )
  }
  get wet() {
    return this.config.weather.nässe
  }
  get focus() {
    return this.rival.root.position.subtract(this.m.pos)
  }
  get near() {
    return this.focus.length() < 2.4
  }
  get testing() {
    return !!this.tray?.active
  }
  motion(name: string, time: number, upper = false, after?: () => void) {
    this.job = { name, duration: time, left: time, upper, after }
  }
  say(s: string) {
    this.config.message(s)
  }
  async test(name: string, extra = 0) {
    if (this.testing) throw Error('Es läuft bereits eine Probe.')
    const penalty = this.rules.modifier(name, this.wet) + extra
    const tray = (this.tray ??= new W20Overlay())
    if (!this.mounted && name !== 'Taschendiebstahl') this.m.stop()
    const check = await tray.play(
      name + ' · ' + talents[name][0].join('/') + ' · ' + (penalty > 0 ? '−' + penalty : '±0'),
      (dice) => this.rules.probe(name, dice, penalty),
    )
    this.last = check
    if (check.botch) this.motion('Slip_Stumble', 0.91)
    this.say(name + ' · ' + check.dice.join(' / ') + ' · ' + check.label)
    return check
  }
  toggleRide() {
    if (this.jumpTime || this.job || this.down) return
    if (!this.mounted && V.Distance(this.horse.root.position, this.m.pos) > 2.94) return
    this.mounted = !this.mounted
    this.hero.root.parent = this.mounted ? this.horse.socket('Saddle') : null
    this.m.body.ellipsoid.set(
      this.mounted ? 0.53 : 0.252,
      this.mounted ? 1.31 : 0.816,
      this.mounted ? 0.53 : 0.252,
    )
    this.m.body.ellipsoidOffset.y = this.m.body.ellipsoid.y
    if (this.mounted) {
      this.hero.root.position.setAll(0)
      this.hero.root.rotation.setAll(0)
      this.m.pos.copyFrom(this.horse.root.position)
      this.say('Falk · Umschalt galoppiert · Leertaste springt · I Satteltaschen · E absteigen')
    } else {
      this.m.body.computeWorldMatrix(true)
      this.m.body.moveWithCollisions(new V(1.19 * cos(this.m.yaw), 0, 1.19 * sin(this.m.yaw)))
      this.say('Abgestiegen')
    }
  }
  private hitFoe(tp: number, unarmed: boolean) {
    if (this.recovery > 0) return
    this.foe.edition = this.rules.edition
    const lost = this.foe.hurt(tp, unarmed)
    this.foeHit = 0.48
    this.bout = 7
    if (this.foe.disabled) {
      this.recovery = 8
      this.bout = 0
      this.riposte = 0
      const ko = unarmed || this.foe.hero.LeP > 0
      this.slip = ko ? 1 : 2
      if (this.road) {
        this.config.reward()
        this.say((ko ? 'Wegelagerer K. o.' : 'Wegelagerer besiegt') + ' · +8 AP')
        return
      }
      this.say(ko ? 'Übung beendet · K. o.' : 'Übung beendet · tödlicher Treffer')
    } else {
      this.riposte = 1.44
      this.say(
        (unarmed ? 'Raufen' : 'Treffer') +
          ' · ' +
          tp +
          ' TP · ' +
          lost +
          ' nach RS · Parade vorbereiten!',
      )
    }
  }
  canFace(range: number) {
    const v = this.focus
    if (
      !this.rival.root.isEnabled() ||
      v.length() > range ||
      V.Dot(this.forward, v.normalizeToNew()) < 0.38
    )
      return false
    return !this.config.scene.pickWithRay(
      new Ray(this.m.pos.add(center), v.normalizeToNew(), v.length()),
      (m) => m.isEnabled() && m.checkCollisions,
    )?.hit
  }
  attack(shift = false, block = false) {
    if (
      this.job ||
      this.mounted ||
      this.climbing ||
      this.down ||
      this.busy ||
      this.testing ||
      this.jumpTime
    )
      return
    if (block) {
      this.motion('Parry_Block', 0.62, true)
      this.blocking = 0.68
      return
    }
    const unarmed = !this.h.weapon
    this.combo = (this.combo + 1) % (unarmed ? 3 : 2)
    const clip = unarmed
      ? ['Brawl_Kick', 'Brawl_Punch_Right', 'Brawl_Punch_Left'][this.combo]
      : this.combo
        ? 'Sword_Slash_01'
        : 'Sword_Slash_02'
    this.motion(clip, clip === 'Brawl_Kick' ? 0.82 : unarmed ? 0.52 : 0.7, clip !== 'Brawl_Kick')
    if (this.rules.classic) this.h.AuP = max(0, this.h.AuP - (shift ? 3 : 1))
    const penalty = shift ? this.h.difficulty : 0
    const dist = this.focus.length(),
      dk = dist < 1.17 ? 'H' : 'N'
    if (!this.canFace(unarmed ? 1.64 : 2.47) || this.recovery) {
      this.say(
        this.road
          ? 'Näher herantreten und Gegner anvisieren'
          : 'Übungsgegner am westlichen Rand des Markts anvisieren',
      )
      return
    }
    const wrong = this.rules.classic && (unarmed ? dk !== 'H' : dk !== 'N')
    const attack = this.rules.contest(this.rules.combat.at - penalty - (wrong ? 4 : 0))
    this.bout = 7
    this.riposte = 1.32
    if (attack.botch) {
      this.motion('Slip_Stumble', 0.91)
      this.say('AT-Patzer · gestolpert')
      return
    }
    const defense = this.rules.contest(7 - (this.h.feat === 'Finte' ? penalty : 0))
    if (!attack.success || (!attack.critical && defense.success)) {
      this.say(
        'AT ' +
          attack.die +
          (attack.success ? ' · pariert' : ' · verfehlt') +
          (wrong ? ' · ungünstige Distanz ' + dk : ''),
      )
      return
    }
    this.hitFoe(
      (d(6) + (unarmed ? 2 : 4) + (this.h.feat === 'Wuchtschlag' ? penalty : 0)) *
        (attack.critical ? 2 : 1),
      unarmed,
    )
  }
  async grapple() {
    if (!this.canFace(1.5) || this.recovery) {
      this.say('Zum Ringen bis auf 1,5 m an den Waffenmeister herantreten.')
      return
    }
    const check = await this.test('Ringen')
    if (!check.success) return
    this.motion('Grapple_Clinch', 0.86, false, () => {
      if (!this.canFace(1.75)) return
      this.motion('Grapple_Takedown', 0.96)
      this.hitFoe(8 + check.quality, true)
      this.foeHit = 1.23
    })
  }
  async jump() {
    if (this.jumpTime) return
    if (!this.mounted) {
      if (this.m.jump(0.81)) {
        this.jumpTime = 0.81
        this.motion('Jump', 0.81)
      }
      return
    }
    const check = await this.test('Reiten')
    if ((check.success || check.botch) && this.m.jump(1)) {
      this.leapFailed = check.botch
      this.jumpTime = 1
    }
  }
  async climb() {
    const { scene } = this.config,
      from = this.m.pos.clone(),
      dir = this.forward
    const wall = scene.pickWithRay(
      new Ray(from.add(new V(0, 0.92, 0)), dir, 1.65),
      (m) => m.isEnabled() && m.checkCollisions && !m.metadata?.target,
    )
    if (!wall?.hit || !wall.pickedPoint) {
      this.say('Zum Klettern dicht vor die Außenwand treten.')
      return
    }
    const top = wall.pickedPoint.add(dir.scale(0.87))
    top.y = from.y + 10
    const roof = scene.pickWithRay(
      new Ray(top, V.Down(), 10),
      (m) => m.isEnabled() && m.isVisible && /^(Roof|KateRoof)/.test(m.name),
    )
    const y = this.m.roofAt(top.x, -top.z)
    if (!roof?.hit || !y || y <= from.y + 0.5 || this.m.roofAt(from.x, -from.z)) {
      this.say('Keine erreichbare Dachkante.')
      return
    }
    top.y = max(y, roof.pickedPoint!.y) + 0.025
    const first = await this.test('Klettern')
    if (!first.success) return
    this.climbing = { from, to: top, phase: 0 }
    this.m.stop()
  }
  private ascent(dt: number) {
    const c = this.climbing!
    const old = c.phase
    c.phase = min(1, c.phase + dt / (1 + c.to.y * 0.45))
    const v = c.phase
    this.m.pos.copyFrom(V.Lerp(c.from, c.to, clamp((v - 0.7) * 3.34, 0, 1)))
    this.m.pos.y = c.from.y + (c.to.y - c.from.y) * v
    for (const edge of [0.38, 0.74])
      if (old < edge && v >= edge) {
        const r = this.rules.probe('Klettern', roll(), this.rules.modifier('Klettern', this.wet))
        this.last = r
        if (!r.success) {
          this.climbing = undefined
          if (r.botch) {
            this.motion('Slip_Stumble', 0.92)
            this.rules.hurt(Math.ceil(2 * this.m.pos.y))
            this.say('Kletterpatzer · Absturz')
          } else {
            this.m.pos.copyFrom(c.from)
            this.say('Griff verloren · wieder abgestiegen')
          }
          return
        }
      }
    if (v === 1) {
      this.climbing = undefined
      this.say('Dachkante erreicht')
    }
  }
  async cast() {
    const name = this.h.spell,
      cost = talents[name][4]!
    if (this.h.AsP < cost) {
      this.say('Zu wenig Astralenergie')
      return
    }
    const offensive = ['Ignifaxius', 'Fulminictus'].includes(name)
    if (offensive && (!this.canFace(13) || this.recovery)) {
      this.say('Den Waffenmeister am westlichen Marktrand anvisieren.')
      return
    }
    this.motion('Cast_Prep', 0.96, true)
    this.hero.play(0.12, 'Idle', 'Cast_Prep', 1, true)
    const check = await this.test(name)
    this.h.AsP -= check.success ? cost : Math.ceil(cost / 2)
    if (!check.success) {
      if (!check.botch) this.job = undefined
      return
    }
    const q = check.quality
    this.motion('Cast_Release', 0.69, true)
    const from = this.m.pos.add(center).add(this.forward.scale(0.51))
    impact(
      this.config.scene,
      from,
      offensive ? this.rival.root.position.add(center) : this.m.pos.add(center),
      ['Ignifaxius', 'Fulminictus', 'Balsam', 'Axxeleratus'].indexOf(name),
      q,
    )
    if (offensive) this.hitFoe(d(6) + q + (name === 'Ignifaxius' ? 5 : 4), false)
    if (name === 'Balsam') this.h.LeP = min(34, this.h.LeP + 5 + q)
    if (name === 'Axxeleratus') this.haste = 8 + q * 3
    this.config.save()
  }
  async key(code: string) {
    if (this.busy || this.down || this.testing || this.job || this.climbing || this.jumpTime) return
    if (code === 'KeyV') {
      this.third = !this.third
      return
    }
    if (code === 'KeyH' && !this.mounted) {
      this.h.weapon = !this.h.weapon
      this.say(this.h.weapon ? 'Schwert gezogen' : 'Waffenlos')
      this.config.save()
      return
    }
    if (this.mounted && !['Space', 'KeyJ'].includes(code)) return
    this.busy = true
    try {
      if (code === 'KeyK') await this.climb()
      if (code === 'KeyG') await this.grapple()
      if (code === 'KeyF') await this.cast()
      if (code === 'KeyJ' || (code === 'Space' && this.mounted)) await this.jump()
      else if (code === 'Space') {
        this.motion('Dodge_Roll', 0.81)
        if (this.rules.classic) this.h.AuP = max(0, this.h.AuP - 3)
      }
    } finally {
      this.busy = false
    }
  }
  private detect(dt: number) {
    this.seen = max(0, this.seen - dt)
    this.sensor -= dt
    if (!this.duck || this.sensor > 0) return
    this.sensor = 2.2
    for (const g of this.config.guards()) {
      if (!guardJobs.has(g.job) || g.clip === 'Sleep') continue
      const v = this.m.pos.subtract(new V(g.x, g.h, -g.n)),
        r = v.length()
      if (!r || r > 13) continue
      const facing = V.Dot(new V(-sin(g.yaw), 0, -cos(g.yaw)), v.normalizeToNew())
      const audible = r < (this.travel > 0.1 ? 1.7 + this.h.BE * 1.38 : 1) * (facing < 0 ? 0.65 : 1)
      const visible =
        facing > 0.61 &&
        !this.config.scene.pickWithRay(
          new Ray(this.m.pos.add(center), v.normalizeToNew().negate(), r),
          (m) => m.isEnabled() && m.checkCollisions,
        )?.hit
      if (!audible && !visible) continue
      const hide = this.rules.probe('Verbergen', roll(), this.rules.modifier('Verbergen', this.wet))
      const search = new DSARulesEngine(this.rules.edition).probe(
        'Sinnesschärfe',
        roll(),
        audible ? 0 : 1,
      )
      if (hide.botch || (search.success && search.quality >= hide.quality)) {
        this.seen = 5
        this.say(g.name + ' bemerkt dich · ' + (audible ? 'Geräusch' : 'Sichtkontakt'))
        if (hide.botch) this.motion('Slip_Stumble', 0.91)
      }
      break
    }
  }
  private combat(dt: number) {
    const h = this.h
    this.roadEncounter(dt)
    this.blocking -= dt
    this.bout = max(0, this.bout - dt)
    this.foeHit -= dt
    if (this.recovery > 0) {
      this.recovery = max(0, this.recovery - dt)
      if (this.recovery <= 0) {
        if (this.road) this.outlaw.root.setEnabled(false)
        this.foe = new DSARulesEngine(this.rules.edition)
        this.foe.hero.RS = 1
      }
    }
    if (this.riposte > 0 && (this.riposte -= dt) <= 0 && this.near && !this.recovery) {
      const pa = this.rules.contest(this.rules.combat.pa)
      if (this.job?.name === 'Dodge_Roll' || (this.blocking > 0 && pa.success))
        this.say('Gegenangriff abgewehrt')
      else if (this.rules.contest(13).success) {
        const damage = this.rules.hurt(d(6) + 5, !h.weapon)
        this.motion('Hit_Reaction', 0.47)
        this.say('Gegenangriff · ' + damage + ' Schaden')
      }
    }
    if (!this.down && this.rules.disabled) {
      this.climbing = undefined
      this.down = 4
      this.bout = 0
      this.riposte = 0
      this.motion(h.LeP === 0 ? 'Death_Ragdoll' : 'Knockout_Fall', 1.25)
      this.pursuit = false
      this.say('Außer Gefecht · du wirst versorgt.')
    }
    if (this.down > 0 && (this.down = max(0, this.down - dt)) === 0) {
      h.LeP = max(10, h.LeP)
      h.AuP = max(12, h.AuP)
      h.cold = min(2, h.cold)
      h.stun = min(2, h.stun)
    }
  }
  update(dt: number, step: () => void, canMove: boolean) {
    const { camera, scene, weather } = this.config
    const m = this.m,
      h = this.h,
      rig = this.hero,
      horse = this.horse
    const before = m.pos.clone(),
      run = m.keys.has('ShiftLeft') || m.keys.has('ShiftRight')
    const road = Math.abs(m.pos.x) < 2.05 || Math.abs(m.pos.z) < 2.05
    if (dt) {
      const radius = this.mounted ? 1.31 : this.duck ? 0.556 : 0.816
      this.m.body.ellipsoid.y = this.m.body.ellipsoidOffset.y = radius
      this.combat(dt)
      if (this.job && (this.job.left -= dt) <= 0) {
        const prev = this.job
        this.job = undefined
        prev.after?.()
      }
      if (this.climbing) this.ascent(dt)
      else if (
        canMove &&
        !this.down &&
        (!this.job || this.job.upper || ['Jump', 'Dodge_Roll'].includes(this.job.name))
      ) {
        const speed = this.mounted
          ? run
            ? road
              ? 2.75
              : 1.76
            : road
              ? 2.14
              : 1.36
          : this.duck
            ? 0.45
            : this.job?.name === 'Dodge_Roll'
              ? 1.66
              : this.haste
                ? 1.54
                : 1
        m.step(dt, step, speed, this.job?.name === 'Dodge_Roll')
      }
      this.travel = hypot(before.x - m.pos.x, before.z - m.pos.z) / dt
      this.detect(dt)
      this.regen += dt
      this.haste = max(0, this.haste - dt)
      if (this.regen > 2.5) {
        this.regen = 0
        if (this.rules.classic && this.travel > 3 && !this.mounted) h.AuP = max(0, h.AuP - 1)
        else if (!this.bout) h.AuP = min(32, h.AuP + 1)
        if (!this.bout) h.AsP = min(32, h.AsP + 1)
      }
      if (!this.rules.classic && (this.coldTime += dt) > 45) {
        this.coldTime = 0
        h.cold = clamp(h.cold + (weather.schnee > 0.6 && !m.roofAt(m.pos.x, -m.pos.z) ? 1 : -1), 0, 4)
      }
      if ((this.lastSave += dt) > 4) {
        this.config.save()
        this.lastSave = 0
      }
      if (this.jumpTime > 0 && (this.jumpTime = max(0, this.jumpTime - dt)) === 0 && this.leapFailed) {
        this.leapFailed = false
        this.job = undefined
        this.toggleRide()
        this.rules.hurt(8)
        this.motion('Slip_Stumble', 0.9)
        this.say('Reitpatzer · abgeworfen')
      }
    }
    const moving = this.travel > 0.18
    const action = this.job
    const full = action && !action.upper ? action.name : ''
    const base =
      full ||
      (this.down
        ? 'Knockout_Fall'
        : this.climbing
          ? this.climbing.phase > 0.7
            ? 'Climb_Ledge_Vault'
            : 'Climb_Wall'
          : this.mounted
            ? moving
              ? 'Ride_Gallop'
              : 'Ride_Idle'
            : this.duck
              ? moving
                ? 'Crouch_Sneak'
                : 'Crouch_Idle'
              : moving
                ? run
                  ? 'Sprint'
                  : this.travel > 2.6
                    ? 'Run'
                    : 'Walk'
                : this.bout
                  ? h.weapon
                    ? 'Combat_Idle'
                    : 'Brawl_Idle'
                  : this.rules.classic && h.AuP <= 8
                    ? 'Exhausted_Pant'
                    : 'Idle')
    horse.play(
      dt,
      this.mounted
        ? this.jumpTime
          ? 'Horse_Jump'
          : !moving
            ? 'Horse_Idle'
            : run
              ? 'Horse_Gallop'
              : this.travel > 4.5
                ? 'Horse_Trot'
                : 'Horse_Walk'
        : 'Horse_Idle',
    )
    const body = this.mounted ? horse : rig
    body.root.position.copyFrom(m.pos)
    body.root.rotation.y = PI - m.yaw
    const armed = !this.mounted && h.weapon && !this.climbing && !action?.name.startsWith('Cast')
    if (rig.sword!.isEnabled(false) !== armed) rig.sword!.setEnabled(armed)
    rig.play(dt, base, action?.name || base, 1, !!action)
    this.rival.root.rotation.y = Math.atan2(-this.focus.x, -this.focus.z)
    const rival =
      this.recovery > 0
        ? this.slip === 1
          ? 'Knockout_Fall'
          : 'Death_Ragdoll'
        : this.foeHit > 0
          ? this.foeHit > 0.54
            ? 'Knockout_Fall'
            : 'Hit_Reaction'
          : this.riposte > 0 && this.riposte < 0.55
            ? 'Sword_Slash_01'
            : this.road && this.pursuit && !this.near
              ? 'Run'
              : this.bout
                ? 'Combat_Idle'
                : 'Idle'
    const prone = this.recovery > 0
    this.rival.play(dt, rival, rival, prone && this.recovery < 7.08 ? 0 : 1)
    if (this.down > 0 && this.down < 3.12) rig.play(dt, 'Knockout_Fall', 'Knockout_Fall', 0)
    m.aim()
    const third =
      this.third ||
      this.mounted ||
      !!action ||
      !!this.climbing ||
      this.bout > 0 ||
      this.down > 0 ||
      this.duck
    if (third !== this.activeView) {
      this.activeView = third
      document.body.classList.toggle('follow', third)
    }
    camera.position.y += this.mounted ? 1.01 : this.duck ? -0.5 : 0
    if (third) {
      const back = camera
        .getForwardRay()
        .direction.negate()
        .scale(this.mounted ? 4.7 : 3.26)
      // Shoulder offset keeps the sightline and the saddle free of the player silhouette.
      back.y += this.mounted ? 0.94 : 0.48
      const lateral = this.mounted ? 0.82 : 0.61
      back.x += cos(m.yaw) * lateral
      back.z += sin(m.yaw) * lateral
      const length = back.length(),
        dir = back.normalize()
      const hit = scene.pickWithRay(
        new Ray(camera.position.clone(), dir, length),
        (m) => m.isEnabled() && m.checkCollisions,
      )
      const distance = hit?.hit ? max(0, hit.distance - 0.22) : length
      camera.position.addInPlace(dir.scale(distance))
      rig.root.setEnabled(distance > 0.56)
      const gaze = new V(sin(m.yaw) * cos(m.pitch), sin(m.pitch) - 0.115, -cos(m.yaw) * cos(m.pitch))
      camera.setTarget(camera.position.add(gaze))
      camera.getViewMatrix(true)
    } else rig.root.setEnabled(false)
    const status =
      'DSA ' +
      this.rules.edition +
      '   ·   ' +
      h.LeP +
      ' LeP   ' +
      (this.rules.classic ? h.AuP + ' AuP' : 'Schmerz ' + pain(h.LeP)) +
      '   ' +
      h.AsP +
      ' AsP' +
      (this.mounted
        ? '   ·   Falk'
        : this.duck
          ? this.seen
            ? '   ·   Entdeckt'
            : '   ·   Verborgen'
          : this.bout
            ? '   ·   Gegner ' +
              this.foe.hero.LeP +
              ' LeP' +
              (this.rules.classic ? ' ' + this.foe.hero.AuP + ' AuP' : '')
            : '')
    if (status !== this.recent) {
      document.getElementById('vitals')!.textContent = status
      this.recent = status
    }
  }
}

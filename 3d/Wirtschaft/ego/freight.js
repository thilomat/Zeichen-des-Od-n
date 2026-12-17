import { TransformNode } from './kit.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { GOODS } from '../AventuriaWorldData.ts'
// The worker has settled the delivery on the day boundary. The last leg only visualizes
// those actual delivered quantities. No animation callback can add them to stock twice.
export function arrivals(scene, lib, shine, relief) {
  const pool = []
  function attach(kind, parent) {
    return lib.get(kind).map((src) => {
      const m = src.clone('Fracht · ' + src.name, null, true)
      m.isVisible = true
      m.isPickable = false
      m.parent = parent
      shine.shadow.addShadowCaster(m, false)
      return m
    })
  }
  function create() {
    const root = new TransformNode('Handelskarren', scene),
      cargo = new TransformNode('Ladung', scene)
    const body = new TransformNode('Fahrgestell', scene),
      sled = new TransformNode('Kufen', scene)
    body.parent = sled.parent = root
    const chassis = attach('Wagon', body),
      runners = attach('Prop_Winter_Sled', sled),
      crates = attach('Crate', cargo)
    const wheels = chassis.filter((m) => m.name.includes('_Wheel'))
    const b = CreateBox('Frachtbrief', { width: 1.9, height: 1.56, depth: 2.5 }, scene)
    b.isVisible = false
    b.isPickable = true
    b.checkCollisions = true
    b.parent = root
    b.position.y = 0.79
    // Travelling porters are attached to a consignment, not counted as tax-paying residents.
    const driver = { home: { id: 0, z: 1000 }, name: 'Fuhrknecht', child: false, h: 0, delivery: true }
    const v = { root, cargo, wheels, kind: 'Fracht', meshes: [...chassis, ...crates], box: b, driver }
    v.parts = [
      { kind: 'Wagon', root: body, meshes: chassis },
      { kind: 'Prop_Winter_Sled', root: sled, meshes: runners },
      { kind: 'Crate', root: cargo, meshes: crates },
    ]
    for (const obj of v.parts) for (const m of obj.meshes) m.breakable = obj
    b.metadata = { ray: true, target: v }
    pool.push(v)
    return v
  }
  function run(snapshot, t, x, n, weather = {}) {
    let used = 0
    const list = snapshot.deliveries
    for (let i = 0; i < list.length; i++) {
      const arrival = 575 + (i * 540) / Math.max(1, list.length)
      const delta = t - arrival
      if (delta < -34 || delta > 38) continue

      const north = delta < 0 ? 1.38 * delta : Math.max(0, delta - 11) * 1.62
      const detour = weather.level > 0
      const lane = (i % 2 ? 1 : -1) * (detour ? 2.45 + 0.32 * Math.sin(north * 0.24) : 0.91)
      const ground = (x, n) => Math.max(relief(x, n), detour ? weather.level - 0.16 : -Infinity)
      if (Math.hypot(x - lane, n - north) > 55) continue
      const v = pool[used++] || create(),
        q = list[i]
      v.visible = true
      v.vehicle = weather.frozen ? 'Prop_Winter_Sled' : 'Wagon'
      for (const obj of v.parts) obj.root.setEnabled(obj.kind === v.vehicle)
      v.root.setEnabled(true)
      v.cargo.setEnabled(true)
      v.root.position.set(lane, ground(lane, north), -north)
      for (const m of v.wheels) {
        m.rotationQuaternion = null
        m.rotation.x = -north / 0.494
      }
      const f = Math.max(0, Math.min(1, delta / 6))
      const tx = lane + Math.sign(lane) * 1.47 * f
      v.cargo.position.set(
        tx,
        ground(tx, north * (1 - f)) +
          (weather.frozen ? 0.45 : 0.692) * (1 - f) +
          Math.sin(f * Math.PI) * 1.01,
        -north * (1 - f),
      )
      const lift = Math.max(0, Math.min(1, delta / 3, (11 - delta) / 3))
      v.driver.x = lane + Math.sign(lane) * 1.48 * lift
      v.driver.n = north + 2.01 - 1.42 * lift
      v.driver.h = detour ? Math.max(0.01, weather.level - 0.16) : 0
      v.driver.id = 'cargo/' + q.id
      v.driver.yaw = lift > 0 ? Math.PI : 0
      v.driver.clip = delta >= 0 && delta < 11 ? 'Work' : 'Walk'
      v.driver.activity = 'Fracht ausladen'
      v.driver.consignment = v
      v.box.computeWorldMatrix(true)
      for (const part of v.parts) part.root.computeWorldMatrix(true)
      v.title = GOODS[q.good][0] + ' · ' + q.units + ' ' + GOODS[q.good][1]
      v.note =
        (delta < 0 ? 'Einfahrt · ' : delta < 6 ? 'Wird entladen · ' : 'Entladen · ') +
        v.title +
        ' · Frachtbrief ' +
        q.id
    }
    for (let i = used; i < pool.length; i++) {
      pool[i].visible = false
      pool[i].root.setEnabled(false)
      pool[i].cargo.setEnabled(false)
    }
  }
  return { run, pool }
}

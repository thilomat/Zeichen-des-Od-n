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
    const chassis = attach('Wagon', root),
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
    b.metadata = { ray: true, target: v }
    pool.push(v)
    return v
  }
  function run(snapshot, t, x, n) {
    let used = 0
    const list = snapshot.deliveries
    for (let i = 0; i < list.length; i++) {
      const arrival = 575 + (i * 540) / Math.max(1, list.length)
      const delta = t - arrival
      if (delta < -34 || delta > 38) continue

      const north = delta < 0 ? 1.38 * delta : Math.max(0, delta - 11) * 1.62
      const lane = i % 2 ? 0.91 : -0.91
      if (Math.hypot(x - lane, n - north) > 55) continue
      const v = pool[used++] || create(),
        q = list[i]
      v.root.setEnabled(true)
      v.cargo.setEnabled(true)
      v.root.position.set(lane, relief(lane, north), -north)
      for (const m of v.wheels) {
        m.rotationQuaternion = null
        m.rotation.x = -north / 0.494
      }
      const f = Math.max(0, Math.min(1, delta / 6))
      const tx = lane + Math.sign(lane) * 1.47 * f
      v.cargo.position.set(
        tx,
        relief(tx, north * (1 - f)) + 0.692 * (1 - f) + Math.sin(f * Math.PI) * 1.01,
        -north * (1 - f),
      )
      const lift = Math.max(0, Math.min(1, delta / 3, (11 - delta) / 3))
      v.driver.x = lane + Math.sign(lane) * 1.48 * lift
      v.driver.n = north + 2.01 - 1.42 * lift
      v.driver.id = 'cargo/' + q.id
      v.driver.yaw = lift > 0 ? Math.PI : 0
      v.driver.clip = delta >= 0 && delta < 11 ? 'Work' : 'Walk'
      v.driver.activity = 'Fracht ausladen'
      v.driver.consignment = v
      v.box.computeWorldMatrix(true)
      v.title = GOODS[q.good][0] + ' · ' + q.units + ' ' + GOODS[q.good][1]
      v.note =
        (delta < 0 ? 'Einfahrt · ' : delta < 6 ? 'Wird entladen · ' : 'Entladen · ') +
        v.title +
        ' · Frachtbrief ' +
        q.id
    }
    for (let i = used; i < pool.length; i++) {
      pool[i].root.setEnabled(false)
      pool[i].cargo.setEnabled(false)
    }
  }
  return { run, pool }
}

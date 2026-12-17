import { strict as assert } from 'node:assert'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { AventuriaMacroSimulator as Simulator } from './AventuriaMacroSimulator.ts'
import { jobs } from './AventuriaWorldData.ts'
import { calendar } from './ego/witterung.js'
import { spec, forecast } from './Hazards.ts'
const folder = existsSync('./assets/modules/Char_Adult.glb') ? './assets/modules/' : '../assets/modules/'
let shards = 0,
  kinds = 0
for (const file of readdirSync(folder)) {
  if (!file.endsWith('.glb') || /^(Distant|Char_|Mount_|Prop_Axe)/.test(file)) continue
  const bytes = readFileSync(folder + file)
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  const parts = doc.nodes.filter((n) => n.name?.includes('_Fractured_'))
  assert.ok(parts.length >= 5 && parts.length <= 12, file)
  assert.ok(
    doc.nodes.some((n) => n.mesh !== undefined && !n.extras?.shard),
    file,
  )
  for (const node of parts) {
    assert.match(node.name, /_Fractured_\d\d$/)
    assert.ok(node.extras.initiallyHidden)
    assert.deepEqual(node.scale, [0, 0, 0])
    assert.equal(node.extras.anchor.filter(Number.isFinite).length, 3)
    assert.ok(
      doc.meshes[node.mesh].primitives.some((p) =>
        /Core|Glass_Break/.test(doc.materials[p.material].name),
      ),
      node.name,
    )
  }
  shards += parts.length
  kinds++
}
assert.ok(kinds >= 74)
for (let day = 1; day <= 730; day++) {
  const c = forecast(day, 100, 100)
  assert.equal(c.winter, calendar(day).jahreszeit === 'winter')
  assert.equal(c.harvest, calendar(day).monat === 'Travia')
}
assert.equal(spec('StoneWall').fuel, 0)
assert.ok(spec('StoneWall').hp > spec('Loom').hp && spec('Loom').hp > spec('Potion').hp)
const sim = new Simulator({ offset: 1 }).tick(6)
const id = 'tannhag',
  active = () => sim.activate(id),
  send = (...events) => sim.incident(id, events)
const start = active(),
  weaver = start.residents.find((p) => p.job === 'weave'),
  artisan = start.residents.find((p) => p.job === 'join')
const damage = {
  key: '3:194',
  kind: 'Loom',
  hp: 0,
  x: 9.64,
  n: -4.44,
  h: 0,
  player: true,
  fire: false,
  job: weaver.job,
  worker: weaver.id,
}
assert.ok(send({ op: 'change', value: damage }))
assert.deepEqual(active().hazards.blocked, [weaver.id])
assert.ok(!active().residents.find((p) => p.id === weaver.id).onShift)
assert.equal(active().hazards.fine, 52)
assert.ok(send({ op: 'fine', amount: 52 }))
assert.ok(!send({ op: 'fine', amount: 52 }))
sim.tick()
const shifts = (job) => sim.get(id).shifts[jobs.findIndex((j) => j.id === job)]
assert.equal(shifts('weave'), 0)
const repair = { op: 'repair', key: damage.key, artisan: artisan.id }
assert.ok(!send({ ...repair, artisan: weaver.id }))
const cash = () => active().residents.find((p) => p.id === artisan.id).wallet
const before = active(),
  wallet = cash()
assert.ok(send(repair))
assert.ok(!send(repair))
assert.equal(cash(), wallet + 18)
assert.equal(active().treasury, before.treasury - 18)
assert.equal(active().stock.timber, before.stock.timber - 1.5)
assert.equal(active().hazards.blocked.length, 0)
send({ op: 'weather', mode: 'harvest' })
sim.tick()
assert.ok(shifts('field') > 0)
const grain = active().stock.wheat
send({ op: 'weather', mode: 'winter' })
sim.tick(2)
assert.equal(shifts('field'), 0)
assert.ok(active().stock.wheat < grain)
const prices = active().prices
send({ op: 'weather', mode: 'sun' })
assert.ok(prices.wheat >= active().prices.wheat)
send({ op: 'weather', mode: 'flood' }, { op: 'flood' })
const lost = active().hazards.lost
assert.ok(lost > 0 && sim.get(id).detour)
send({ op: 'flood' })
sim.tick()
assert.equal(lost, active().hazards.lost)
send({ op: 'weather', mode: 'sun' })
assert.ok(!sim.get(id).detour)
assert.ok(!send({ op: 'change', value: { ...damage, kind: 'StoneWall', fire: true, hp: 3 } }))
const copy = Simulator.restore(JSON.parse(JSON.stringify(sim.checkpoint())))
assert.deepEqual(active(), copy.activate(id))
for (const world of [sim, copy]) {
  const a = world.audit()
  assert.ok(
    a.cashError === 0 && !a.negative && !a.unmatchedOrders && a.maxError < 1e-8,
    JSON.stringify(a),
  )
}
console.log(
  'OK ·',
  kinds,
  'Module,',
  shards,
  'Bruchstücke, Kalender, Arbeitsausfall, Lohn, Ernte, Hochwasser, Replay',
)

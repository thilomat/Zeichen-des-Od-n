import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { AventuriaMacroSimulator as World } from './AventuriaMacroSimulator.ts'
import { Households, relative, point } from './ego/people.js'
import { blueprint } from './ego/kit.js'
const files = readdirSync('assets/modules').filter((n) => n.endsWith('.glb')),
  sockets = {}
for (const name of files) {
  const bytes = readFileSync('assets/modules/' + name)
  assert.equal(bytes.readUInt32LE(0), 0x46546c67)
  const g = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  assert(!g.images?.length && !g.textures?.length && g.buffers.every((b) => !b.uri))
  for (const node of g.nodes)
    if (node.name.startsWith('SOCKET_')) sockets[name.slice(0, -4)] = node.translation
  if (name.startsWith('Char_')) {
    assert(g.skins.length)
    assert.deepEqual(g.animations.map((a) => a.name).sort(), [
      'Idle',
      'Run_Play',
      'Sit',
      'Sleep',
      'Walk',
      'Work',
    ])
  }
  if (name === 'Stair.glb') assert(g.nodes.some((n) => n.name.includes('_Collision_')))
  if (name === 'Chest.glb') assert(g.nodes.some((n) => n.name.includes('_Lid_')))
  if (name === 'Wagon.glb')
    assert(new Set(g.nodes.map((n) => n.name.match(/Wheel\d+/)?.[0]).filter(Boolean)).size === 4)
}
console.log(files.length, 'Module · Anker', sockets)
const w = new World().tick(6)
const t = w.activate('tannhag'),
  v = new Households(t, sockets)
assert.equal(v.people.filter((p) => p.job === 'weave').length, 1)
assert(t.deliveries.length > 0 && t.deliveries.every((c) => c.to === 'tannhag' && c.due === w.day))
for (const snapshot of [t, w.activate('lowangen'), w.activate('land-1'), w.activate('land-9')]) {
  const reg = new Households(snapshot, sockets),
    ids = new Set()
  assert.equal(reg.seats.size, snapshot.site.population)
  assert.equal(reg.beds.size, snapshot.site.population)
  assert.equal(reg.homes.length, Math.ceil(snapshot.site.population / 2))
  for (const h of reg.homes) {
    assert(h.people[0] && !h.people[0].child)
    assert(!ids.has(h.x + ',' + h.z))
    ids.add(h.x + ',' + h.z)
    const plan = blueprint(h)
    const parts = (k) => plan.parts.filter((a) => a.kind === k)
    assert.equal(parts('Stair').length, 1)
    assert.equal(parts('DoorLeaf').length, 3)
    assert.equal(parts('DiningChair').length, h.people.length)
    assert(plan.parts.every((o) => files.includes(o.kind + '.glb')))
    for (const person of h.people) {
      for (const slot of [person.seat, person.bed]) {
        const matches = plan.parts.filter((o) => o.anchor === slot.id)
        assert.equal(matches.length, 1)
        const part = matches[0]
        assert.deepEqual(point(h, slot.x, slot.n, slot.h), { x: part.x, n: part.n, h: part.h })
        assert.equal(part.kind, slot.kind)
      }
      assert(person.friends.every((p) => p.home !== person.home && p.friends.includes(person)))
    }
  }
  console.log(snapshot.site.name, ids.size, 'Häuser', reg.beds.size, 'Betten')
}
let stair = new Set(),
  down = new Set()
for (let m = 0; m < 1440; m += 0.25) {
  v.advance(m, 0.25)
  for (const p of v.people) {
    assert(Number.isFinite(p.x + p.n + p.h))
    if (p.clip === 'Walk' && p.h > 0 && p.h < 3.2) {
      const l = relative(p.home, p.x, p.n)
      assert(Math.abs(l.x - 9) < 1e-5 && Math.abs((l.n - 2) * 0.8 - p.h) < 1e-5)
      ;(m < 1080 ? down : stair).add(p.id)
    }
    if (m === 600 && p.plotId) assert.equal(p.x, p.workplace.x)
    if (m === 1150 || m === 1370) {
      const slot = m === 1150 ? p.seat : p.bed
      assert.equal(p.clip, m === 1150 ? 'Sit' : 'Sleep')
      assert.deepEqual([p.x, p.n, p.h], [slot.loc.x, slot.loc.n, slot.loc.h])
    }
  }
}
assert(v.tags > 0)
assert.equal(stair.size, 30)
assert.equal(down.size, 30)
const m = t.residents[2],
  id = 'tannhag'
assert(!w.loot(id, t.residents[1].id, 'chest'))
assert(!w.loot('lowangen', m.id, 'chest'))
assert(w.loot(id, m.id, 'chest'))
const amount = w.ledger.at(-1).price
assert(!w.loot(id, m.id, 'chest'))
const after = w.activate(id)
assert.equal(after.households, t.households - amount)
for (const [i, p] of after.residents.entries())
  assert.equal(p.wallet, t.residents[i].wallet - (p.id === m.id ? amount : 0))
assert(w.loot(id, m.id, 'purse'))
assert(w.buy(id, 'bread'))
assert(w.sell(id, 'bread'))
assert.equal(w.activate(id).stock.bread, t.stock.bread)
for (let d = 0; d < 12; d++) {
  w.tick()
  const s = w.activate(id)
  assert(s.residents.every((p) => p.wallet >= 0 && Number.isSafeInteger(p.wallet)))
  assert.equal(
    s.residents.reduce((n, p) => n + p.wallet, 0),
    s.households,
  )
}
const other = World.restore(structuredClone(w.checkpoint()))
assert.deepEqual(w.activate(id), other.activate(id))
assert(!other.loot(id, m.id, 'purse'))
const audit = other.audit()
assert(!audit.cashError && !audit.negative && !audit.unmatchedOrders && audit.maxError < 1e-8)
console.log(
  'OK · Treppen',
  down.size,
  stair.size,
  'Fängerwechsel',
  v.tags,
  'Beute',
  amount,
  'K · Bilanz',
  audit,
)

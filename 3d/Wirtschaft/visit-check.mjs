import assert from 'node:assert/strict'
import { existsSync,readFileSync, readdirSync } from 'node:fs'
import { AventuriaMacroSimulator as World } from './AventuriaMacroSimulator.ts'
import { Households, relative, point } from './ego/people.js'
import { blueprint, STYLE_MODULES, modulesFor } from './ego/kit.js'
const path=existsSync('assets/modules/Char_Adult.glb')?'assets/modules/':'../assets/modules/'
const files = readdirSync(path).filter((n) => n.endsWith('.glb')),
  sockets = {}
for (const name of files) {
  const bytes = readFileSync(path + name)
  assert.equal(bytes.readUInt32LE(0), 0x46546c67)
  const g = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  assert(!g.images?.length && !g.textures?.length && g.buffers.every((b) => !b.uri))
  for (const node of g.nodes)
    if (node.name.startsWith('SOCKET_')) sockets[name.slice(0, -4)] = node.translation
  if (['Char_Child.glb','Char_Adult.glb'].includes(name)) {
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
// Bornland: Kate ohne Treppe. Alle Wege bleiben frei von Wänden und Möbeln, nur das Kind
// steigt über die Leiter auf die Polati.
const bornland = w.settlements.find((s) => s.site.region.id === 'bor' && s.site.kind === 'Dorf')
const ks = w.activate(bornland.site.id),
  kv = new Households(ks, sockets, 'kate')
assert.equal(kv.beds.size, ks.site.population)
assert(ks.residents.some((r) => / aus /.test(r.name)) && !ks.residents.some((r) => /Alrik|Weber/.test(r.name)))
let blocked = 0
const inside = (b, q) => {
  const c = Math.cos(b.angle ?? 0),
    s = Math.sin(b.angle ?? 0),
    dx = q.x - b.x,
    dn = q.n - b.n
  return Math.abs(dx * c + dn * s) < b.w / 2 - 0.04 && Math.abs(-dx * s + dn * c) < b.d / 2 - 0.04
}
for (const h of kv.homes) {
  assert.equal(h.style, 'kate')
  const plan = blueprint(h)
  const parts = (k) => plan.parts.filter((a) => a.kind === k)
  assert.equal(parts('Stair').length, 0)
  assert.equal(parts('Petschka').length, 1)
  assert.equal(parts('DoorLeaf').length, 2)
  assert.equal(plan.loot.length, 2)
  assert(plan.parts.every((o) => files.includes(o.kind + '.glb')), 'Modul fehlt')
  const own = new Set()
  for (const person of h.people)
    for (const slot of [person.seat, person.bed]) {
      const matches = plan.parts.filter((o) => o.anchor === slot.id)
      assert.equal(matches.length, 1)
      assert.deepEqual(point(h, slot.x, slot.n, slot.h), { x: matches[0].x, n: matches[0].n, h: matches[0].h })
      own.add(slot.loc.x.toFixed(3) + ',' + slot.loc.n.toFixed(3))
    }
  const obstacles = plan.boxes.filter((b) => b.h < 0.5 && b.height > 0.3)
  for (const person of h.people) {
    const path = kv.route(person)
    for (const walk of [path.out, path.back, path.up])
      for (let i = 1; i < walk.length; i++) {
        const a = walk[i - 1],
          b = walk[i]
        if (a.h > 0.3 || b.h > 0.3) continue
        for (let t = 0; t <= 1; t += 0.05) {
          const q = { x: a.x + (b.x - a.x) * t, n: a.n + (b.n - a.n) * t }
          for (const o of obstacles) {
            const near = [person.seat.loc, person.bed.loc].some((l) => Math.hypot(l.x - o.x, l.n - o.n) < 0.6)
            if (!near && inside(o, q)) blocked++
          }
        }
      }
  }
}
assert.equal(blocked, 0, 'Weg durch Wand oder Möbel')
let climbing = new Set()
for (let m = 0; m < 1440; m += 0.25) {
  kv.advance(m, 0.25)
  for (const p of kv.people) {
    assert(Number.isFinite(p.x + p.n + p.h))
    const l = relative(p.home, p.x, p.n)
    if (p.clip === 'Walk' && p.h > 0.01) {
      assert(p.child && Math.abs(l.x - 3.35) < 0.36, 'Nur das Kind steigt auf die Polati')
      climbing.add(p.id)
    }
    if (m === 1150 || m === 1370) {
      const slot = m === 1150 ? p.seat : p.bed
      assert.equal(p.clip, m === 1150 ? 'Sit' : 'Sleep')
      assert.deepEqual([p.x, p.n, p.h], [slot.loc.x, slot.loc.n, slot.loc.h])
    }
  }
}
assert.equal(climbing.size, kv.people.filter((p) => p.child).length)
console.log('OK · Kate', bornland.site.name, kv.homes.length, 'Häuser', kv.beds.size, 'Betten,', climbing.size, 'Kinder auf der Polati')
// Jeder Ort lädt nur die Module seiner Bauweise. Alles, was seine Häuser brauchen, muss dabei
// sein, und die Listen in kit.js nennen genau die Module, die nur eine Bauweise verwendet.
const used = { fachwerk: new Set(), kate: new Set() },
  all = files.map((f) => f.slice(0, -4))
for (const id of ['tannhag', 'lowangen', 'land-1', bornland.site.id]) {
  const snap = w.activate(id)
  for (const style of ['fachwerk', 'kate'])
    for (const h of new Households(snap, sockets, style).homes)
      for (const p of blueprint(h).parts) used[style].add(p.kind)
}
used.fachwerk.add('Distant')
used.kate.add('DistantKate')
for (const style of ['fachwerk', 'kate']) {
  const other = style === 'kate' ? 'fachwerk' : 'kate',
    load = new Set(modulesFor(all, style))
  for (const k of [...used[style], 'Grain', 'Hedge', 'Wagon', 'Char_Adult', 'Char_Child'])
    assert(load.has(k), style + ' braucht ' + k)
  assert(STYLE_MODULES[style].every((k) => all.includes(k)))
  const only = [...used[style]].filter((k) => !used[other].has(k)).sort()
  assert.deepEqual(only, [...STYLE_MODULES[style]].sort(), 'STYLE_MODULES.' + style)
}
console.log('OK · Module je Bauweise', modulesFor(all, 'fachwerk').length, '/', modulesFor(all, 'kate').length, 'von', all.length)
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

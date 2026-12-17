import { strict as assert } from 'node:assert'
import { AventuriaMacroSimulator as Sim, terrainPlan, WEAVERS } from './AventuriaMacroSimulator.ts'
import { CITIES, REGIONS, GOODS, goods, jobs, workingAt, onLand } from './AventuriaWorldData.ts'
const start = performance.now()
const w = new Sim(),
  seed = w.seed
console.log('Aufbau', round(performance.now() - start), 'ms', w.overview())
function round(n) {
  return Math.round(n * 100) / 100
}
const near = (a, b) =>
  assert(Math.abs(a - b) < 1e-7 * Math.max(1, Math.abs(a), Math.abs(b)), a + ' ≠ ' + b)
function audit(s) {
  const a = s.audit()
  assert(!a.cashError && !a.negative && !a.unmatchedOrders && a.maxError < 1e-8, JSON.stringify(a))
  return a
}
assert.equal(new Set(w.settlements.map((s) => s.site.id)).size, w.settlements.length)
assert.equal(new Set(w.settlements.map((s) => s.site.name)).size, w.settlements.length)
for (const c of CITIES) assert(onLand(c.x, c.z), c.name)
assert.throws(() => w.tick(-1))
assert.throws(() => w.activate('gareth', 24))
const seen = new Set([0])
let last = -1
while (last !== seen.size) {
  last = seen.size
  for (const { from, to } of w.routes)
    if (seen.has(from) || seen.has(to)) {
      seen.add(from)
      seen.add(to)
    }
}
assert.equal(seen.size, w.settlements.length)
assert.equal(new Set(w.settlements.map((s) => s.site.region.id)).size, REGIONS.length)
assert.deepEqual(new Set(w.routes.map((r) => r.mode)), new Set(['See', 'Strasse', 'Fluss']))
assert.equal(new Set(jobs.map((j) => j.sector)).size, 6)
assert.equal(new Set(jobs.map((j) => j.id)).size, jobs.length)
for (const job of jobs) {
  assert(job.wage > 0 && job.start !== job.end && Object.keys(job.output).length)
  assert(workingAt(job, job.start) && !workingAt(job, job.end))
  for (const [key, q] of Object.entries(job.input)) {
    assert(q > 0 && goods.includes(key))
    assert(
      jobs.some((j) => j.output[key]),
      key,
    )
  }
}
for (const s of w.settlements) {
  if (s.site.parent) {
    assert(onLand(s.site.x, s.site.z))
    assert(!/\d/.test(s.site.name))
  }
  const mix = s.people
  assert.equal(mix.counts.reduce((a, b) => a + b, 0) + mix.children, s.site.population)
  const p = terrainPlan(s.site, s.land)
  for (const land of s.land) {
    near(land.capacity + land.importNeed, land.demand * (land.importNeed ? 1 : 1 + land.surplus))
    near(
      p.filter((q) => q.good === land.good).reduce((a, q) => a + q.depth * q.width, 0),
      10000 * land.hectares,
    )
  }
  assert.equal(
    p.reduce((a, q) => a + q.shafts.length, 0),
    s.land.at(-1).shafts,
  )
}
assert(w.get('gareth').land[0].surplus > 0.3)
const names = w.activate('tannhag').residents.map((r) => r.job)
assert.equal(names.length, 30)
for (const j of [null, 'bake', 'mill', 'field', 'inn', 'watch', 'smith', 'herder'])
  assert(names.includes(j))
for (const [i, job] of jobs.entries())
  assert(w.get(job.id === 'ferdok' ? 'ferdok' : 'gareth').people.counts[i] > 0)
console.log(
  'Geprüft:',
  REGIONS.length,
  'Regionen,',
  CITIES.length,
  'Fixpunkte,',
  seen.size,
  'Orte,',
  w.routes.length,
  'Routen,',
  jobs.length,
  'Berufe,',
  goods.length,
  'Güter/Dienste',
)
assert(!w.buy('lowangen', 'beer', Infinity))
assert(!w.buy('lowangen', 'beer', -3))
const old = w.get('lowangen').stock[goods.indexOf('beer')]
assert(w.buy('lowangen', 'beer', 1))
near(w.get('lowangen').stock[goods.indexOf('beer')], old - 1)
w.tick(6)
assert(w.buy('tannhag', 'herbs', 1))
w.tick(8)
const snap = w.checkpoint(),
  restored = Sim.restore(JSON.parse(JSON.stringify(snap)))
assert.deepEqual(w.overview(), restored.overview())
for (const id of ['lowangen', 'tannhag', 'land-50']) {
  const a = w.activate(id),
    b = restored.activate(id)
  assert.equal(a.shipments.length, w.shipments.filter((c) => c.to === id || c.from === id).length)
  for (const [i, g] of goods.entries()) {
    near(a.stock[g], w.get(id).stock[i])
    near(
      a.incoming[g],
      a.shipments.filter((c) => c.good === g && c.to === id).reduce((n, c) => n + c.units, 0),
    )
  }
  assert.equal(a.treasury, w.get(id).treasury)
  assert.equal(a.households, w.get(id).households)
  for (const [i, j] of jobs.entries())
    assert.equal(a.residents.filter((r) => r.job === j.id).length, w.get(id).people.counts[i])
  assert.deepEqual(a, b)
  assert.equal(a.residents.length, a.site.population)
  assert.equal(
    a.households,
    a.residents.reduce((n, p) => n + p.wallet, 0),
  )
  assert.equal(new Set(a.residents.map((r) => r.bedId)).size, a.site.population)
  assert.equal(new Set(a.residents.map((r) => r.seatId)).size, a.site.population)
  if (id === 'tannhag')
    assert.deepEqual(
      a.residents.slice(0, 6).map((r) => [r.bedId, r.name, r.job]),
      WEAVERS,
    )
  a.stock.wheat = -1
  assert.notEqual(w.activate(id).stock.wheat, -1)
}
audit(restored)
const now = performance.now()
const days = process.argv.includes('--year') ? 365 : 45
w.tick(days - 14)
let t = performance.now() - now
assert(w.stats.raids > 0 && w.stats.arrived > 0 && w.stats.trade > 0)
const zero = w.settlements.filter((s) => s.households === 0)
assert.equal(zero.length, 0)
console.log('Bilanz', audit(w), 'Tagesmittel', round(t / (days - 14)), 'ms', w.overview())
console.log(
  'Orte mit Nahrungsdefizit:',
  w.settlements.filter((s) => s.coverage < 0.99999).length,
  'Haushalte ohne Rücklagen:',
  zero.length,
)
console.log('Tannhag', w.get('tannhag').treasury, w.get('tannhag').households)
const peaceful = new Sim({ seed: seed + 1, raidScale: 0 }).tick(10)
assert.equal(peaceful.stats.raids, 0)
assert.notEqual(peaceful.settlements[95].site.x, w.settlements[95].site.x)
audit(peaceful)
console.log('OK · Grundrisse, Betten, Zustände, Überfälle, Waren und Geld')

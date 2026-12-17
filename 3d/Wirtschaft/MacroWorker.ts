import { AventuriaMacroSimulator } from './AventuriaMacroSimulator.ts'
import type { Purchase } from './AventuriaMacroSimulator.ts'
import { goods } from './AventuriaWorldData.ts'
import type { Good } from './AventuriaWorldData.ts'

type Request = {
  op: 'start' | 'view' | 'active' | 'market' | 'buy' | 'sync' | 'step'
  id: string
  day?: number
  ledger?: Purchase[]
  seed?: number
  hour?: number
  days?: number
  good?: Good
  price?: number
  map?: boolean
  token: number
}
let sim: AventuriaMacroSimulator
const parcel: Partial<Record<Good, number>> = { beer: 1, milk: 1, provisions: 1, skin: 1, rope: 1 }
function quote() {
  const town = sim.get('lowangen')
  return Object.fromEntries(
    Object.keys(parcel).map((g) => {
      const k = goods.indexOf(g as Good)
      return [
        g,
        { available: Math.floor(town.stock[k]), price: Math.max(1, Math.round(town.prices[k])) },
      ]
    }),
  )
}
function respond(q: Request) {
  if (q.op === 'start') {
    sim = AventuriaMacroSimulator.restore({
      seed: q.seed ?? 1034,
      version: 1,
      raidScale: 1,
      day: q.day ?? 0,
      ledger: q.ledger ?? [],
    })
    return sim.overview()
  }
  if (q.day !== undefined && q.day > sim.day) sim.tick(q.day - sim.day)
  switch (q.op) {
    case 'sync':
      return sim.day
    case 'market':
      return quote()
    case 'buy': {
      if (!q.good || !parcel[q.good]) return null
      const item = quote()[q.good]
      if (!item || item.price !== q.price || !sim.buy('lowangen', q.good, 1, item.price)) return null
      return sim.ledger.at(-1)
    }
    case 'active':
      if (sim.get(q.id).site.kind === 'Stadt') throw Error('Städte werden im Überblick aggregiert.')
      return sim.activate(q.id, q.hour)
    case 'step':
      sim.tick(q.days ?? 1)
      break
  }
  const s = sim.get(q.id)
  return {
    summary: sim.overview(),
    site: s.site,
    land: s.land,
    stock: s.stock,
    target: s.target,
    prices: s.prices,
    coverage: s.coverage,
    treasury: s.treasury,
    households: s.households,
    paid: s.paid,
    people: s.people,
    shifts: s.shifts,
    neighbors: sim.routes.filter((r) => sim.settlements[r.from] === s || sim.settlements[r.to] === s),
    shipments: sim.shipments.filter((c) => c.to === q.id || c.from === q.id),
    traffic: sim.shipments
      .filter((c) => !sim.routes[c.route].local)
      .map((c) => [
        c.route,
        (sim.day - c.start + 0.5) / (c.due - c.start),
        c.to === sim.settlements[sim.routes[c.route].to].site.id,
        c.lost,
      ]),
    events: sim.events.slice(-80).reverse(),
    map: q.map
      ? {
          places: sim.settlements.map(({ site: v }) => ({
            id: v.id,
            x: v.x,
            z: v.z,
            name: v.name,
            population: v.population,
            region: v.region.name,
          })),
          routes: sim.routes,
        }
      : undefined,
  }
}
self.onmessage = (event: MessageEvent<Request>) => {
  const q = event.data
  try {
    self.postMessage({ token: q.token, result: respond(q) })
  } catch (error) {
    self.postMessage({ token: q.token, error: String(error) })
  }
}

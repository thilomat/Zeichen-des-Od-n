import { artisanBatch, askPrice } from './DSARulesEngine.ts'
import type { Incident } from './Hazards.ts'
import { AventuriaMacroSimulator } from './AventuriaMacroSimulator.ts'
import type { Purchase } from './AventuriaMacroSimulator.ts'
import { goods, GOODS, jobs, workingAt } from './AventuriaWorldData.ts'
import type { Good } from './AventuriaWorldData.ts'

type Request = {
  visit?: Visit
  op: 'visit' | 'start' | 'view' | 'active' | 'market' | 'buy' | 'sync' | 'step'
  id: string
  day?: number
  ledger?: Purchase[]
  seed?: number
  hour?: number
  days?: number
  good?: Good
  price?: number
  map?: boolean
  offset?: number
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

type Hero = { money: number; cargo: Partial<Record<Good, number>>; minute: number }
type Visit = {
  cmd: 'enter' | 'clock' | 'buy' | 'sell' | 'loot' | 'lesson' | 'care' | 'disaster'
  events?: Incident[]
  edition?: '4.1' | '5'
  wet?: number
  discount?: number
  level?: number
  elapsed?: number
  person?: string
  good?: Good
  box?: 'purse' | 'chest'
  hero?: Hero
}
let traveler: Hero = { money: 2800, cargo: {}, minute: 568 }
let local: ReturnType<typeof sim.activate> | undefined
function visit(id: string, v: Visit) {
  const cmd = v.cmd
  if (cmd === 'enter' && v.hero) traveler = structuredClone(v.hero)
  const delta = v.elapsed ?? 0
  if (!Number.isFinite(delta) || delta < 0 || delta > 1440) throw Error('Ungültige Reisezeit')
  const total = traveler.minute + delta
  traveler.minute = total % 1440
  if (total >= 1440) sim.tick()
  const current = () => sim.activate(id, traveler.minute / 60)
  const changed = cmd === 'enter' || !local || local.day !== sim.day || local.site.id !== id
  if (changed || !local) local = current()
  let note = '',
    receipt: Purchase | undefined
  if (cmd === 'disaster') {
    const events = v.events ?? []
    const requested = events.reduce((sum, e) => sum + (e.op === 'fine' ? e.amount : 0), 0)
    if (requested > traveler.money) throw Error('Zu wenig Geld.')
    if (sim.incident(id, events)) {
      receipt = sim.ledger.at(-1)!
      traveler.money -= receipt.price
      // Only damage changed. Avoid cloning every city resident on every fire pulse.
      if (!changed && events.every((e) => e.op === 'change')) {
        local.hazards = sim.get(id).hazardReport
        return { day: sim.day, hero: traveler, receipt, note, hazards: local.hazards }
      }
      local = current()
    }
    return { day: sim.day, hero: traveler, receipt, note, state: local }
  }
  if (cmd !== 'enter' && cmd !== 'clock') {
    const actor = local.residents.find((p) => p.id === v.person)
    const good = v.good
    if (!actor || !actor.job) throw Error('Unbekannter Haushalt')
    if (local.hazards.blocked.includes(actor.id) && cmd !== 'loot')
      throw Error('Der Arbeitsplatz ist beschädigt.')
    if (cmd === 'lesson' || cmd === 'care') {
      if (
        cmd === 'care' &&
        !['bath', 'heal'].includes(actor.job) &&
        !(id === 'tannhag' && actor.job === 'herb')
      )
        throw Error('Keine Heilkunde')
      const price = cmd === 'care' ? 45 : 4 * (v.level ?? 0)
      if (price > traveler.money || price > 72 || !sim.service(id, actor.id, cmd, price))
        throw Error('Die Bezahlung ist nicht möglich.')
      traveler.money -= price
      receipt = sim.ledger.at(-1)!
      note = (cmd === 'care' ? 'Behandlung' : 'Unterricht') + ' · −' + price + ' K'
    } else if (cmd === 'loot' && v.box) {
      if (sim.loot(id, actor.id, v.box)) {
        receipt = sim.ledger.at(-1)!
        traveler.money += receipt.price
        note = receipt.price + ' Kreuzer von ' + actor.name + ' genommen.'
      } else note = 'Hier ist nichts mehr.'
    } else if (
      good &&
      goods.includes(good) &&
      GOODS[good][1] !== 'Dienst' &&
      ['shop', 'bulk', 'trader', 'weave'].includes(actor.job)
    ) {
      const trade = jobs.find((j) => j.id === actor.job)!
      if (!workingAt(trade, traveler.minute / 60)) note = 'Der Stand ist geschlossen.'
      else if (actor.job === 'weave' && !['cloth', 'wool', 'rope'].includes(good))
        note = 'Diese Ware führt die Weberei nicht.'
      else if (cmd === 'buy') {
        const discount = Math.max(0, Math.min(15, Math.floor(v.discount ?? 0)))
        const maker =
          actor.job === 'weave'
            ? actor
            : local.residents.find(
                (p) => p.job && jobs.some((j) => j.id === p.job && j.sector === 2 && good in j.output),
              )
        const percent =
          v.edition && maker ? artisanBatch(maker.id, sim.day, v.edition, v.wet ?? 0).percent : 100
        const price = askPrice(local.prices[good], percent, discount)
        if (traveler.money >= price && sim.buy(id, good, 1, price)) {
          receipt = sim.ledger.at(-1)!
          traveler.money -= receipt.price
          traveler.cargo[good] = (traveler.cargo[good] ?? 0) + 1
          note = GOODS[good][0] + ' gekauft · −' + receipt.price + ' K'
        } else note = 'Kreuzer oder Vorrat reichen nicht.'
      } else if (cmd === 'sell') {
        if ((traveler.cargo[good] ?? 0) > 0 && sim.sell(id, good)) {
          receipt = sim.ledger.at(-1)!
          traveler.money += receipt.price
          traveler.cargo[good]!--
          note = GOODS[good][0] + ' verkauft · +' + receipt.price + ' K'
        } else note = 'Ware fehlt oder die Kasse ist leer.'
      }
    }
    if (receipt) local = current()
  }
  return { day: sim.day, hero: traveler, receipt, note, state: changed || receipt ? local : undefined }
}
function respond(q: Request) {
  if (q.op === 'start') {
    local = undefined
    traveler = { money: 2800, cargo: {}, minute: 568 }
    sim = AventuriaMacroSimulator.restore({
      seed: q.seed ?? 1034,
      version: 1,
      offset: q.offset ?? 0,
      raidScale: 1,
      day: q.day ?? 0,
      ledger: q.ledger ?? [],
    })
    return sim.overview()
  }
  if (q.day !== undefined && q.day > sim.day) sim.tick(q.day - sim.day)
  switch (q.op) {
    case 'visit':
      return visit(q.id, q.visit!)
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

// Pure data layer. The same seed, day and player ledger produce the same state on a worker or in Node.
import { spec, forecast, scenarios } from './Hazards.ts'
import type { WeatherMode, Damage, Incident } from './Hazards.ts'
import {
  REGIONS,
  CITIES,
  CORRIDORS,
  GOODS,
  goods,
  jobs,
  workingAt,
  onLand,
} from './AventuriaWorldData.ts'
import type { Good, Job, Basket, Region, Mode } from './AventuriaWorldData.ts'
const { min, max, ceil, round, sqrt, floor, hypot } = Math
const nG = goods.length
const ix = Object.fromEntries(goods.map((g, i) => [g, i])) as Record<Good, number>
const sectors = jobs.map((j) => j.sector)
const commodities = goods.map((g) => GOODS[g])
const resources = goods.map((g, i) => i).filter((i) => commodities[i][1] !== 'Dienst')
const byJob = Object.fromEntries(jobs.map((j, i) => [j.id, i])) as Record<Job, number>
const regionById = new Map<string, Region>(REGIONS.map((r) => [r.id, r]))
const list = (b: Basket) => Object.entries(b).map(([g, q]) => [ix[g as Good], q!] as const)
const recipes = jobs.map((j) => ({ input: list(j.input), output: list(j.output) }))
const empty = () => new Float64Array(nG)
const inside = (n: number, lo: number, hi: number) => max(lo, min(hi, n))
function hash(s: string) {
  let a = 2166136261
  for (const c of s) a = Math.imul(a ^ c.charCodeAt(0), 16777619)
  return a >>> 0
}
function roll(seed: number) {
  let x = seed | 0
  return () => {
    let a = (x = (x + 0x6d2b79f5) | 0)
    a = Math.imul(a ^ (a >>> 15), a | 1)
    a ^= a + Math.imul(a ^ (a >>> 7), a | 61)
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296
  }
}
export type Point = { x: number; z: number }
export type Kind = 'Stadt' | 'Dorf' | 'Weiler' | 'Gehöft'
type Origin = 'Atlas 1034 BF' | 'Spielwert' | 'Umland' | 'Verkehrsweg'
export type Site = Point & {
  id: string
  name: string
  region: Region
  population: number
  kind: Kind
  exports: Good[]
  source: Origin
  parent?: string
}
export type TradeRoute = {
  id: number
  from: number
  to: number
  mode: Mode
  name: string
  distance: number
  risk: number
  local: boolean
}
export type Shipment = {
  id: number
  from: string
  to: string
  route: number
  good: Good
  units: number
  due: number
  start: number
  payment: number
  risk: number
  checked: boolean
  lost: number
}
export type TradeEvent = {
  day: number
  kind: 'Abfahrt' | 'Ankunft' | 'Überfall'
  from: string
  to: string
  good: Good
  units: number
  id: number
}
const placeKind = (n: number): Kind =>
  n >= 400 ? 'Stadt' : n >= 30 ? 'Dorf' : n >= 11 ? 'Weiler' : 'Gehöft'
const distance = (a: Point, b: Point) => hypot(a.x - b.x, a.z - b.z)
export function geography(seed = 1034) {
  const rand = roll(seed),
    places: Site[] = CITIES.map((c) => ({
      ...c,
      kind: placeKind(c.population),
      region: regionById.get(c.region)!,
      exports: [...c.exports],
    }))
  const fixed = places.length,
    routes: TradeRoute[] = []
  const names = new Set(places.map((c) => c.name))
  function connect(from: number, to: number, mode: Mode, name: string, risk: number, local = false) {
    if (from < 0 || to < 0 || from === to) throw Error('Ungültiger Weg ' + name)
    routes.push({
      id: routes.length,
      from,
      to,
      mode,
      name,
      risk,
      local,
      distance: max(
        1,
        round(distance(places[from], places[to]) * { Strasse: 1.19, Fluss: 1.3, See: 1.18 }[mode]),
      ),
    })
  }
  for (const r of CORRIDORS)
    for (let k = 1; k < r.stops.length; k++)
      connect(
        places.findIndex((x) => x.id === r.stops[k - 1]),
        places.findIndex((x) => x.id === r.stops[k]),
        r.mode,
        r.name,
        r.risk,
      )
  const spine = routes.length
  const nameRandom = roll(seed ^ 0x7001034)
  const pick = (s: string) => {
    const a = s.split(' ')
    return a[floor(nameRandom() * a.length)]
  }
  const spacing = (p: number) => 0.85 + 0.049 * sqrt(p)
  function rural(
    parent: number,
    x: number,
    z: number,
    source: 'Umland' | 'Verkehrsweg',
    population: number,
  ) {
    const host = places[parent],
      r = host.region
    if (
      !onLand(x, z) ||
      !onLand(x + 1.3, z) ||
      !onLand(x - 1.3, z) ||
      !onLand(x, z + 1.3) ||
      !onLand(x, z - 1.3)
    )
      return false
    for (const p of places) {
      const limit = spacing(p.population) + spacing(population)
      if (Math.abs(p.x - x) < limit && (p.x - x) ** 2 + (p.z - z) ** 2 < limit * limit) return false
    }
    let name = '',
      attempt = 0
    do {
      const root = pick(r.prefixes) + pick(r.suffixes)
      name =
        attempt < 6
          ? root
          : attempt < 15
            ? root + ' bei ' + host.name
            : pick('Klein- Ober- Neu- Alt- Nieder-') + root + ' bei ' + host.name
      attempt++
    } while (names.has(name))
    const id = 'land-' + (places.length - fixed + 1)
    names.add(name)
    const exports = [
      r.resources[floor(rand() * r.resources.length)],
      rand() < 0.5 ? 'wheat' : 'timber',
    ] as Good[]
    places.push({
      id,
      name,
      region: r,
      population,
      kind: placeKind(population),
      exports: [...new Set(exports)],
      x,
      z,
      parent: host.id,
      source,
    })
    connect(parent, places.length - 1, 'Strasse', 'Zubringer · ' + host.name, 0.024, true)
    return true
  }
  // Densities apply to sampled catchments and road strips, not the entire continent.
  function scatter(
    parent: number,
    sqMiles: number,
    position: () => Point,
    source: 'Umland' | 'Verkehrsweg',
  ) {
    let target = round(sqMiles * places[parent].region.density)
    for (let tries = 0; target >= 4 && tries < 75; tries++) {
      const k = rand(),
        size = min(
          target,
          k < 0.24
            ? 4 + floor(7 * rand())
            : k < 0.52
              ? 11 + floor(19 * rand())
              : 30 + floor(129 * rand()),
        )
      const { x, z } = position()
      if (rural(parent, x, z, source, size)) target -= size
    }
  }
  for (let i = 0; i < fixed; i++) {
    const h = places[i]
    scatter(
      i,
      18 + sqrt(h.population) * 0.63,
      () => {
        const a = rand() * Math.PI * 2,
          d = spacing(h.population) + 2 + sqrt(rand()) * 19
        return { x: h.x + d * Math.cos(a), z: h.z + d * Math.sin(a) }
      },
      'Umland',
    )
  }
  for (const route of routes.slice(0, spine)) {
    if (route.mode !== 'Strasse') continue
    const a = places[route.from],
      b = places[route.to],
      len = distance(a, b)
    for (const side of [0, 1])
      scatter(
        side ? route.to : route.from,
        len * 0.099,
        () => {
          const t = 0.08 + rand() * 0.41,
            u = side ? 1 - t : t,
            offset = ((rand() - 0.5) * 8) / len
          return {
            x: a.x + (b.x - a.x) * u - (b.z - a.z) * offset,
            z: a.z + (b.z - a.z) * u + (b.x - a.x) * offset,
          }
        },
        'Verkehrsweg',
      )
  }
  return { places, routes, fixed }
}
export const WEAVERS = [
  ['0/bed/adult', 'Alva', 'herb'],
  ['0/bed/child', 'Jule', null],
  ['1/bed/adult', 'Egil', 'shop'],
  ['1/bed/child', 'Marten', null],
  ['2/bed/adult', 'Jorun', 'join'],
  ['2/bed/child', 'Fenna', null],
] as const
export function distribute(site: Site, seed = 1034) {
  const pop = site.population,
    children = round(pop * 0.27),
    adult = pop - children,
    counts = new Uint32Array(jobs.length)
  const rand = roll(hash(seed + '/' + site.id)),
    city = site.kind === 'Stadt'
  let free = adult
  function reserve(id: Job, amount = 1) {
    const n = min(free, amount)
    counts[byJob[id]] += n
    free -= n
  }
  if (site.id === 'tannhag') for (const [, , job] of WEAVERS) if (job) reserve(job)
  if (site.id === 'tannhag') reserve('weave')
  if (!city) {
    reserve('field', max(1, floor(adult * 0.32)))
    reserve('herder', max(1, floor(adult * 0.116)))
    if (pop >= 11) for (const j of ['wood', 'well', 'mill'] as const) reserve(j)
    if (pop >= 30) for (const j of ['bake', 'smith', 'inn', 'watch'] as const) reserve(j)
  }
  if (city) for (const j of jobs) if (j.id !== 'ferdok' || site.id === 'ferdok') reserve(j.id as Job)
  const weights = jobs.map((j, i) => {
    if (j.id === 'ferdok' && site.id !== 'ferdok') return 0
    if (j.id === 'mine' && !site.region.yield[4] && !city) return 0
    const scale = city
      ? j.sector === 1
        ? 0.71
        : 1.1
      : j.sector === 1
        ? 2.45
        : j.sector === 6
          ? 0.21
          : 0.7
    const exportBoost = recipes[i].output.some(([k]) => site.exports.includes(goods[k]))
      ? 3.9
      : recipes[i].output.some(([k]) => site.region.resources.includes(goods[k]))
        ? 1.75
        : 1
    return j.weight * scale * exportBoost
  })
  // Systematic proportional sampling distributes the remainder exactly, including for large cities.
  let sum = 0,
    t = rand(),
    assigned = 0
  const denom = weights.reduce((a, b) => a + b, 0),
    remaining = free
  for (let i = 0; i < jobs.length; i++) {
    sum += (weights[i] * remaining) / denom
    const n = min(remaining, ceil(sum - t)) - assigned
    if (n > 0) {
      reserve(jobs[i].id as Job, n)
      assigned += n
    }
  }
  reserve('field', free)
  return { counts, children, adult }
}
export const landTypes = [
  // target per resident per year, annual output/ha, regional factor index
  ['Weizen', 'wheat', 170, 1120, 0],
  ['Gerste', 'barley', 104, 1250, 0],
  ['Viehweide', 'cattle', 1, 3.8, 1],
  ['Obstgarten', 'fruit', 53, 3100, 2],
  ['Weinberg', 'wine', 21, 1820, 2],
  ['Holzschlag', 'timber', 585, 2900, 3],
  ['Bergbau', 'ore', 12, 4800, 4],
] as const
export function landUse(site: Site) {
  return landTypes.map(([kind, good, perHead, base, k]) => {
    const demand = perHead * site.population
    const surplus =
      site.region.id === 'gar' && k === 0
        ? 0.34
        : site.exports.includes(good)
          ? 0.25
          : site.region.resources.includes(good)
            ? 0.13
            : 0
    const yieldPerHa = base * site.region.yield[k]
    const target = demand * (1 + surplus)
    const hectares = yieldPerHa ? target / yieldPerHa : 0
    return {
      kind,
      good,
      demand,
      surplus,
      yieldPerHa,
      hectares,
      capacity: hectares * yieldPerHa,
      importNeed: yieldPerHa ? 0 : demand,
      shafts: k === 4 && hectares ? ceil(hectares / 2) : 0,
    }
  })
}
type Plan = ReturnType<typeof landUse>
const farmer: Partial<Record<Good, Job>> = {
  wheat: 'field',
  barley: 'field',
  cattle: 'herder',
  fruit: 'orchard',
  wine: 'wine',
  timber: 'wood',
  ore: 'mine',
}
export function terrainPlan(site: Site, land = landUse(site)) {
  // Metres relative to the market. Two non-overlapping strips, with the centre and main road clear.
  const area = land.reduce((s, p) => s + p.hectares * 10000, 0)
  const core = 32 + ceil(sqrt(site.population)) * 6
  const width = sqrt(area * 0.48)
  const plots = []
  for (const dir of [-1, 1]) {
    let cursor = -area / (4 * width)
    for (const p of land) {
      if (!p.hectares) continue
      const rows = max(1, min(16, ceil(p.hectares / 3)))
      const depth = (p.hectares * 5000) / width / rows
      for (let j = 0; j < rows; j++) {
        const x = dir * (core + width / 2),
          z = cursor + depth / 2
        const fence = [
          [-1, -1],
          [-1, 1],
          [1, 1],
          [1, -1],
          [-1, -1],
        ].map(([u, v]) => ({ x: x + (u * width) / 2, z: z + (v * depth) / 2 }))
        plots.push({
          id: site.id + '/plot/' + plots.length,
          x,
          z,
          width,
          depth,
          kind: p.kind,
          good: p.good,
          job: farmer[p.good]!,
          fence,
          workerSpawn: { x: dir * (core + min(2, width / 2)), z },
          shafts: [] as Point[],
        })
        cursor += depth
      }
    }
  }
  const mines = plots.filter((p) => p.good === 'ore')
  const shafts = land.find((p) => p.good === 'ore')?.shafts ?? 0
  for (let k = 0; k < shafts; k++) {
    const p = mines[k % mines.length],
      n = ceil((shafts - (k % mines.length)) / mines.length)
    p.shafts.push({ x: p.x + p.width * ((floor(k / mines.length) + 0.5) / n - 0.5), z: p.z })
  }
  return plots
}
const food = [ix.bread, ix.wheat, ix.barley, ix.milk, ix.meat, ix.fish, ix.fruit]
const diet = food.reduce((n, k) => n + commodities[k][3], 0)
const purchases = [
  ...food,
  ...commodities.map((_, k) => k).filter((k) => !food.includes(k) && commodities[k][3] > 0),
]
const dailyCharge = commodities.map((item, k) => (item[1] === 'Dienst' ? 0.38 : 0.62))
const service = goods.map((_, i) => i).filter((i) => commodities[i][1] === 'Dienst')
const workforce = jobs
  .map((j, i) => i)
  .sort((a, b) => {
    // Water supply precedes workshops. Intermediate services may carry over one day.
    const order = (i: number) => (jobs[i].id === 'well' ? 0 : sectors[i])
    return order(a) - order(b)
  })
const profile = (arr: ArrayLike<number>) =>
  Object.fromEntries(goods.map((g, i) => [g, arr[i]])) as Record<Good, number>
const spoil = goods.map((g) =>
  ['milk', 'fish', 'game', 'meat'].includes(g)
    ? 0.085
    : g === 'bread'
      ? 0.052
      : g === 'fruit'
        ? 0.023
        : 0,
)
const grain = new Set([ix.wheat, ix.barley, ix.hay])
const growing = new Set(['field', 'orchard', 'wine', 'herb', 'bee'])
export class Settlement {
  damage = new Map<string, Damage>()
  fine = 0
  flooded = false
  lost = 0
  weather: WeatherMode = 'auto'
  winter = false
  harvest = false
  detour = false
  get hazardReport() {
    return {
      damage: structuredClone([...this.damage.values()]),
      fine: this.fine,
      flooded: this.flooded,
      lost: this.lost,
      mode: this.weather,
      blocked: [...this.suspended.keys()],
    }
  }
  get suspended() {
    const workers = new Map<string, Job>()
    for (const d of this.damage.values())
      if (d.worker && d.job && (d.hp === 0 || d.fire)) workers.set(d.worker, d.job)
    return workers
  }
  conditions(day: number) {
    const c = forecast(day, this.site.x, this.site.z, this.weather)
    this.winter = c.winter
    this.harvest = c.harvest
    this.detour = c.flood || this.flooded
    return c
  }
  site: Site
  people: ReturnType<typeof distribute>
  land: Plan
  stock = empty()
  incoming = empty()

  demand = empty()
  target = empty()
  capacity = empty().fill(Infinity)
  prices = empty()
  active: number[] = []
  shifts = new Float64Array(jobs.length)
  preferred: number[]
  // Households buy goods from the settlement treasury. Payroll and trade use integer Kreuzer.
  treasury: number
  households: number
  dailyWages = 0
  paid = 0
  turnover = 0
  missed = 0
  coverage = 1
  security = 0
  constructor(site: Site, seed: number) {
    this.site = site
    this.people = distribute(site, seed)
    this.land = landUse(site)
    this.preferred = site.exports.map((g) => ix[g])
    const p = site.population
    this.treasury = round(p * 290)
    this.households = round(p * 96)
    for (const field of this.land) this.capacity[ix[field.good]] = field.capacity / 365
    for (let k = 0; k < nG; k++) this.demand[k] = p * commodities[k][3]
    const manufactured = empty()
    for (const i of workforce) {
      const count = this.people.counts[i]
      if (!count) continue
      this.active.push(i)
      this.dailyWages += jobs[i].wage * count
      for (const [k, q] of recipes[i].input) this.demand[k] += q * count
      for (const [k, q] of recipes[i].output) manufactured[k] += count * q
    }
    for (let k = 0; k < nG; k++) {
      const days = spoil[k] ? 4 : 12
      this.target[k] = max(0.1, this.demand[k] * days, manufactured[k] * 0.74)
      this.stock[k] =
        commodities[k][1] === 'Dienst'
          ? this.demand[k]
          : this.target[k] *
            (this.preferred.includes(k) ? 1.84 : manufactured[k] < this.demand[k] ? 0.62 : 1.04)
    }
    this.quote()
  }
  quote() {
    for (let k = 0; k < nG; k++)
      this.prices[k] =
        commodities[k][2] *
        inside(1.48 - (0.48 * this.stock[k]) / this.target[k], 0.54, 1.65) *
        (this.winter && food.includes(k) ? 1 + 2.85 * max(0, 1 - this.stock[k] / this.target[k]) : 1)
  }
}
type Trade = {
  day: number
  id: string
  good: Good
  units: number
  price: number
  action?: 'buy' | 'sell'
}
export type Purchase =
  | Trade
  | { action: 'disaster'; day: number; id: string; price: number; events: Incident[] }
  | {
      day: number
      id: string
      action: 'service'
      person: string
      price: number
      service: 'lesson' | 'care'
    }
  | { day: number; id: string; action: 'loot'; person: string; price: number; box: 'chest' | 'purse' }
export function houseSite(index: number) {
  // Quadrants share a market cross. Front doors face the nearest transverse street.
  const quadrant = index % 4,
    k = floor(index / 4),
    ring = floor(sqrt(k)),
    step = k - ring * ring
  const col = step <= ring ? ring : step - ring - 1,
    row = step <= ring ? step : ring
  const face = quadrant < 2 ? 1 : -1
  const x = (quadrant % 2 ? 1 : -1) * (7 + col * 13),
    z = face * (10 + row * 20)
  return { index, x, z, face }
}
type Options = { offset?: number; seed?: number; raidScale?: number }
export class AventuriaMacroSimulator {
  seed: number
  raidScale: number
  offset = 0
  day = 0
  private serial = 0
  settlements: Settlement[]
  routes: TradeRoute[]
  fixed: number
  byId: Map<string, Settlement>
  shipments: Shipment[] = []
  events: TradeEvent[] = []
  ledger: Purchase[] = []
  deliveries: Shipment[] = []
  private wallets = new Map<string, { values: number[]; weights: number[] }>()
  private opened = new Set<string>()
  private settleWallets(s: Settlement) {
    const accounts = this.wallets.get(s.site.id)
    if (!accounts) return
    const { values, weights } = accounts
    const before = values.reduce((a, b) => a + b, 0),
      delta = s.households - before
    if (!delta) return
    // Net gains are weighted by wages. Losses are proportional to current balances.
    const share = delta > 0 ? weights : values,
      total = share.reduce((a, b) => a + b, 0)
    let sum = 0,
      paid = 0
    for (let i = 0; i < values.length; i++) {
      sum += share[i]
      const next = floor((delta * sum) / total)
      values[i] += next - paid
      paid = next
    }
  }
  loot(id: string, person: string, box: 'chest' | 'purse') {
    const key = person + '/' + box
    if (this.opened.has(key) || !['chest', 'purse'].includes(box)) return false
    const s = this.get(id)
    const snapshot = this.activate(id),
      i = snapshot.residents.findIndex((r) => r.id === person)
    const owner = snapshot.residents[i]
    if (!owner || owner.child || !owner.wallet) return false
    if (!this.wallets.has(id))
      this.wallets.set(id, {
        values: snapshot.residents.map((r) => r.wallet),
        weights: snapshot.residents.map((r) => (r.job ? jobs[byJob[r.job]].wage : 3)),
      })
    const price = min(
      owner.wallet,
      box === 'chest' ? max(1, floor(owner.wallet * 0.35)) : max(1, floor(owner.wallet * 0.12)),
    )
    this.wallets.get(id)!.values[i] -= price
    s.households -= price
    this.stats.externalCash -= price
    this.opened.add(key)
    this.ledger.push({ day: this.day, action: 'loot', person, box, id, price })
    return true
  }
  service(id: string, person: string, service: 'lesson' | 'care', price: number) {
    const s = this.get(id)
    if (!Number.isSafeInteger(price) || price < 1 || price > 1000) return false
    const snapshot = this.activate(id)
    const index = snapshot.residents.findIndex((r) => r.id === person && !r.child)
    if (index < 0) return false
    if (!this.wallets.has(id))
      this.wallets.set(id, {
        values: snapshot.residents.map((r) => r.wallet),
        weights: snapshot.residents.map((r) => (r.job ? jobs[byJob[r.job]].wage : 3)),
      })
    this.wallets.get(id)!.values[index] += price
    s.households += price
    this.stats.externalCash += price
    this.ledger.push({ day: this.day, action: 'service', person, id, service, price })
    return true
  }
  sell(id: string, good: Good, units = 1) {
    const s = this.get(id),
      k = ix[good]
    if (!resources.includes(k) || !Number.isSafeInteger(units) || units <= 0) return false
    const price = max(1, floor(s.prices[k] * 0.68)) * units
    if (!Number.isSafeInteger(price) || price > s.treasury) return false
    s.treasury -= price
    s.stock[k] += units
    this.balance.sold[k] -= units
    this.stats.externalCash -= price
    this.ledger.push({ day: this.day, id, good, units, price, action: 'sell' })
    s.quote()
    return true
  }
  stats = { arrived: 0, departed: 0, raids: 0, stolenValue: 0, trade: 0, wages: 0, externalCash: 0 }
  balance = {
    initial: empty(),
    made: empty(),
    used: empty(),
    consumed: empty(),
    waste: empty(),
    stolen: empty(),
    sold: empty(),
  }
  initialMoney = 0
  constructor(options: Options = {}) {
    this.offset = options.offset ?? 0
    this.seed = options.seed ?? 1034
    this.raidScale = options.raidScale ?? 1
    if (!Number.isSafeInteger(this.seed) || !Number.isFinite(this.raidScale) || this.raidScale < 0)
      throw Error('Ungültige Weltparameter')
    const { places, routes, fixed } = geography(this.seed)
    this.routes = routes
    this.fixed = fixed
    this.settlements = places.map((p) => new Settlement(p, this.seed))
    this.byId = new Map(this.settlements.map((s) => [s.site.id, s]))
    for (const s of this.settlements) {
      this.initialMoney += s.treasury + s.households
      for (let k = 0; k < nG; k++) this.balance.initial[k] += s.stock[k]
    }
  }
  get(id: string) {
    const s = this.byId.get(id)
    if (!s) throw Error('Unbekannter Ort: ' + id)
    return s
  }
  private inundate(s: Settlement) {
    if (s.flooded) return
    s.flooded = s.detour = true
    for (const k of grain) {
      const amount = min(s.stock[k] * 0.22, s.demand[k] * 3)
      this.balance.waste[k] += amount
      s.lost += amount
      s.stock[k] -= amount
    }
    for (const d of s.damage.values()) if (d.h < 0.39) d.fire = false
  }
  incident(id: string, events: Incident[]) {
    const s = this.get(id)
    let price = 0
    const accepted: Incident[] = []
    for (const event of events) {
      switch (event.op) {
        case 'change': {
          const d = event.value
          if (
            !d.key ||
            ![d.hp, d.x, d.n, d.h].every(Number.isFinite) ||
            d.hp < 0 ||
            d.hp > spec(d.kind).hp ||
            (d.fire && !spec(d.kind).fuel)
          )
            continue
          const old = s.damage.get(d.key)
          if (d.player && (!old || old.hp > 0) && (!old?.player || !d.hp)) s.fine += !d.hp ? 52 : 12
          if (d.hp === spec(d.kind).hp && !d.fire) s.damage.delete(d.key)
          else s.damage.set(d.key, { ...d })
          break
        }
        case 'fine': {
          if (!Number.isSafeInteger(event.amount) || event.amount <= 0 || event.amount > s.fine) continue
          s.fine -= event.amount
          s.treasury += event.amount
          price += event.amount
          this.stats.externalCash += event.amount
          break
        }
        case 'repair': {
          const d = s.damage.get(event.key)
          if (!d || d.hp !== 0 || d.fire) continue
          const { stone, wage, units } = spec(d.kind),
            k = stone ? ix.stone : ix.timber
          if (s.stock[k] < units || s.treasury < wage) continue
          const snapshot = this.activate(id),
            index = snapshot.residents.findIndex((r) => r.id === event.artisan)
          const artisan = snapshot.residents[index]
          if (
            !artisan ||
            ![stone ? 'mason' : 'join', 'wood', 'smith', 'day'].includes(artisan.job ?? '')
          )
            continue
          if (!this.wallets.has(id))
            this.wallets.set(id, {
              values: snapshot.residents.map((r) => r.wallet),
              weights: snapshot.residents.map((r) => (r.job ? jobs[byJob[r.job]].wage : 3)),
            })
          this.wallets.get(id)!.values[index] += wage
          s.treasury -= wage
          s.households += wage
          this.stats.wages += wage
          s.stock[k] -= units
          this.balance.used[k] += units
          s.damage.delete(event.key)
          break
        }
        case 'weather':
          if (!scenarios.includes(event.mode)) continue
          s.weather = event.mode
          if (!s.conditions(this.day + this.offset).flood) s.detour = s.flooded = false
          break
        case 'flood':
          this.inundate(s)
          break
        default:
          continue
      }
      accepted.push(structuredClone(event))
    }
    if (!accepted.length) return false
    s.quote()
    this.ledger.push({ action: 'disaster', id, day: this.day, price, events: accepted })
    return true
  }
  private produce(s: Settlement) {
    const n = s.site.population,
      b = s.stock,
      m = this.balance
    const weather = s.conditions(this.day + this.offset)
    if (weather.flood) this.inundate(s)
    else s.flooded = false
    s.detour = s.flooded
    const paused = s.damage.size ? [...s.suspended.values()] : []
    let payroll = 0
    s.shifts.fill(0)
    for (const i of s.active) {
      const r = recipes[i],
        assigned = s.people.counts[i]
      if ((s.winter || s.flooded) && growing.has(jobs[i].id)) continue
      let shifts = assigned - (paused.length ? paused.filter((j) => j === jobs[i].id).length : 0)
      for (const [k, q] of r.input) shifts = min(shifts, b[k] / q)
      for (const [k, q] of r.output) shifts = min(shifts, s.capacity[k] / q)
      // Each recipe is atomic. Never debit inputs for the unfilled part of a shift.
      // Where joint yields differ, leave unused capacity fallow.
      if (shifts <= 0) continue
      for (const [k, q] of r.input) {
        const amount = min(b[k], q * shifts)
        b[k] -= amount
        m.used[k] += amount
      }
      for (const [k, q] of r.output) {
        const amount = q * shifts * (s.harvest && grain.has(k) ? 3.75 : 1)
        b[k] += amount
        m.made[k] += amount
      }
      s.shifts[i] = shifts
      payroll += jobs[i].wage * shifts
    }
    s.paid = min(s.treasury, round(payroll))
    this.stats.wages += s.paid
    s.treasury -= s.paid
    s.households += s.paid
    // Households keep reserves. Staple food takes priority over discretionary goods.
    // Local production is sold at a farm-gate rate. Public services are co-financed by the town.
    const allowance = min(s.households, round(s.paid * 0.47 + s.households * 0.065))
    let eaten = 0
    let invoice = 0

    s.security = inside(
      (b[ix.watch] + b[ix.order] + b[ix.guard] * 1.3 - b[ix.ambush] * 4 - b[ix.smuggling] * 0.5) / n,
      -0.5,
      0.8,
    )
    function purchase(k: number, desired: number) {
      const price = s.prices[k] * dailyCharge[k] * (eaten < diet * n - 1e-8 ? 0.59 : 1)
      const amount = max(0, min(b[k], desired, (allowance - invoice) / price))
      b[k] -= amount
      m.consumed[k] += amount
      invoice += amount * price
      return amount
    }
    for (const k of food) eaten += purchase(k, n * commodities[k][3])
    for (const k of substitutes) {
      if (eaten >= diet * n - 1e-8) break
      eaten += purchase(k, diet * n - eaten)
    }
    s.missed = max(0, n * diet - eaten)
    s.coverage = 1 - s.missed / (n * diet)
    // Rotate the order of commercial purchases to avoid indefinitely starving the last trade.
    const optional = purchases.length - food.length
    for (let j = 0; j < optional; j++) {
      if (allowance - invoice < 0.0001) break
      const k = purchases[food.length + ((j + this.day) % optional)]
      purchase(k, n * commodities[k][3])
    }
    for (const k of resources) {
      const loss = max(b[k] * spoil[k], b[k] - s.target[k] * (grain.has(k) ? 15 : 9))
      b[k] -= loss
      m.waste[k] += loss
    }
    for (const k of service) {
      const loss = max(0, b[k] - s.demand[k])
      b[k] -= loss
      m.waste[k] += loss
    }
    const sale = min(allowance, round(invoice)),
      levy = min(s.households - sale, round(s.paid * 0.08 + max(0, s.households - n * 105) * 0.08))
    s.turnover = sale
    s.households -= sale + levy
    s.treasury += sale + levy
    this.settleWallets(s)
    s.quote()
  }
  private record(c: Shipment, kind: TradeEvent['kind'], units = c.units) {
    this.events.push({ day: this.day, kind, from: c.from, to: c.to, good: c.good, units, id: c.id })
    if (this.events.length > 320) this.events.splice(0, 120)
  }
  private transit() {
    this.deliveries = []
    let write = 0
    for (const c of this.shipments) {
      if (!c.checked && this.day >= ceil((c.start + c.due) / 2)) {
        c.checked = true
        const rng = roll(hash(this.seed + '#' + c.id))
        if (rng() < c.risk) {
          const loss = min(c.units, ceil(c.units * (0.15 + 0.45 * rng())))
          const refund = round((c.payment * loss) / c.units)
          this.get(c.to).treasury += refund
          this.get(c.to).incoming[ix[c.good]] -= loss
          c.payment -= refund
          c.units -= loss
          c.lost += loss
          this.stats.raids++
          this.stats.stolenValue += refund
          this.balance.stolen[ix[c.good]] += loss
          this.record(c, 'Überfall', loss)
        }
      }
      if (c.units === 0) continue
      if (this.day >= c.due) {
        this.get(c.to).incoming[ix[c.good]] -= c.units
        this.get(c.to).stock[ix[c.good]] += c.units
        this.get(c.from).treasury += c.payment
        this.stats.trade += c.payment
        this.stats.arrived++
        this.deliveries.push(c)
        this.record(c, 'Ankunft')
      } else this.shipments[write++] = c
    }
    this.shipments.length = write
  }
  private send(r: TradeRoute, reverse: boolean) {
    const a = this.settlements[reverse ? r.to : r.from],
      b = this.settlements[reverse ? r.from : r.to]
    const budget = b.treasury - round(b.site.population * 24)
    if (budget < 1) return
    let best = -1,
      qty = 0,
      bid = 0,
      score = 0
    const rooms = r.local ? 65 : r.mode === 'Strasse' ? 1800 : r.mode === 'See' ? 8200 : 4400
    const logistics = a.stock[ix.haul] + a.stock[ix.forwarding] + a.stock[ix.river] + a.stock[ix.escort]
    const freight = rooms * (0.65 + min(0.75, logistics / a.site.population))
    for (const k of resources) {
      if (k === ix.water || !b.demand[k]) continue
      const spare = a.stock[k] - a.target[k] * (grain.has(k) && (a.harvest || a.winter) ? 7 : 1.05)
      if (spare < 1) continue
      const missing = b.target[k] - b.stock[k] - b.incoming[k]
      if (missing < 1) continue
      const price = max(1, round((a.prices[k] + b.prices[k]) * 0.5))
      const amount = floor(min(freight, spare, missing, budget / price))
      if (amount < 1) continue
      const urgency = (missing / b.target[k]) * (food.includes(k) ? 1.4 : 1)
      const priority =
        urgency *
        (a.preferred.includes(k) ? 2.4 : 1) *
        (b.prices[k] / a.prices[k]) *
        Math.log2(2 + price * amount)
      if (priority > score) {
        best = k
        qty = amount
        bid = amount * price
        score = priority
      }
    }
    if (best < 0) return
    // One dispatch, one escrow. The receiver's outstanding orders prevent double buying.
    a.stock[best] -= qty
    b.treasury -= bid
    b.incoming[best] += qty
    const speed = r.mode === 'Fluss' ? (reverse ? 26 : 58) : r.mode === 'See' ? 95 : 28
    const risk = inside(
      this.raidScale * r.risk * (1 + r.distance / 430) * (1 - 0.5 * (a.security + b.security)),
      0,
      1,
    )
    const c: Shipment = {
      id: ++this.serial,
      from: a.site.id,
      to: b.site.id,
      route: r.id,
      good: goods[best],
      units: qty,
      due:
        this.day + ceil(r.distance / speed) + (r.mode === 'Strasse' && (a.detour || b.detour) ? 2 : 0),
      start: this.day,
      payment: bid,
      checked: false,
      lost: 0,
      risk,
    }
    this.shipments.push(c)
    this.stats.departed++
    this.record(c, 'Abfahrt')
  }
  tick(days = 1) {
    if (!Number.isSafeInteger(days) || days < 0) throw RangeError('Ganze Tage erwartet')
    for (let d = 0; d < days; d++) {
      this.day++
      this.transit()
      for (const s of this.settlements) this.produce(s)
      for (const r of this.routes) {
        if ((r.id + this.day) % (r.local ? 3 : 2) !== 0) continue
        this.send(r, false)
        this.send(r, true)
      }
    }
    return this
  }
  buy(id: string, good: Good, units = 1, price?: number) {
    const s = this.get(id),
      k = ix[good]
    if (
      !Number.isInteger(k) ||
      !resources.includes(k) ||
      !Number.isSafeInteger(units) ||
      units <= 0 ||
      units > s.stock[k]
    )
      return false
    const total = price ?? round(s.prices[k] * units)
    if (!Number.isSafeInteger(total) || total <= 0) return false
    s.stock[k] -= units
    this.balance.sold[k] += units
    s.treasury += total
    this.stats.externalCash += total
    this.ledger.push({ day: this.day, id, good, units, price: total })
    s.quote()
    return true
  }
  checkpoint() {
    return {
      version: 1,
      offset: this.offset as number | undefined,
      seed: this.seed,
      raidScale: this.raidScale,
      day: this.day,
      ledger: structuredClone(this.ledger),
    }
  }
  static restore(data: ReturnType<AventuriaMacroSimulator['checkpoint']>) {
    if (data.version !== 1) throw Error('Unbekannte Wirtschaftsversion')
    const sim = new AventuriaMacroSimulator(data)
    for (const e of data.ledger) {
      sim.tick(e.day - sim.day)
      const booked =
        e.action === 'disaster'
          ? sim.incident(e.id, e.events)
          : e.action === 'service'
            ? sim.service(e.id, e.person, e.service, e.price)
            : e.action === 'loot'
              ? sim.loot(e.id, e.person, e.box)
              : e.action === 'sell'
                ? sim.sell(e.id, e.good, e.units)
                : sim.buy(e.id, e.good, e.units, e.price)
      if (!booked || sim.ledger.at(-1)?.price !== e.price) throw Error('Ungültiger Buchungssatz')
    }
    return sim.tick(data.day - sim.day)
  }
  audit() {
    let cash = 0,
      negative = 0
    const totals = empty(),
      incoming = new Map<string, number>(),
      m = this.balance
    for (const s of this.settlements) {
      cash += s.treasury + s.households
      if (s.treasury < 0 || s.households < 0) negative++
      for (let k = 0; k < nG; k++) {
        totals[k] += s.stock[k]
        if (!(s.stock[k] >= 0) || !Number.isFinite(s.stock[k])) negative++
        if (s.incoming[k]) incoming.set(s.site.id + '/' + k, s.incoming[k])
      }
      if (s.people.counts.reduce((a, b) => a + b, 0) + s.people.children !== s.site.population)
        throw Error(s.site.id)
    }
    for (const c of this.shipments) {
      totals[ix[c.good]] += c.units
      cash += c.payment
      const k = c.to + '/' + ix[c.good]
      incoming.set(k, (incoming.get(k) ?? 0) - c.units)
    }
    let maxError = 0
    for (let k = 0; k < nG; k++) {
      const expected =
        m.initial[k] + m.made[k] - m.used[k] - m.consumed[k] - m.waste[k] - m.stolen[k] - m.sold[k]
      maxError = max(maxError, Math.abs(expected - totals[k]) / max(1, m.initial[k] + m.made[k]))
    }
    return {
      cashError: cash - this.initialMoney - this.stats.externalCash,
      maxError,
      negative,
      unmatchedOrders: [...incoming.values()].filter(Boolean).length,
    }
  }
  overview() {
    return {
      day: this.day,
      settlements: this.settlements.length,
      fixed: this.fixed,
      population: this.settlements.reduce((n, s) => n + s.site.population, 0),
      inTransit: this.shipments.length,
      ...this.stats,
    }
  }
  activate(id: string, hour = 12) {
    if (!Number.isFinite(hour) || hour < 0 || hour >= 24) throw RangeError('Uhrzeit außerhalb des Tages')
    const s = this.get(id),
      site = s.site
    const plots = terrainPlan(site, s.land)
    const shipments = this.shipments
      .filter((c) => c.to === id || c.from === id)
      .map((c) => ({
        ...c,
        mode: this.routes[c.route].mode,
        progress: inside((this.day - c.start + hour / 24) / (c.due - c.start), 0, 1),
      }))
    return {
      hazards: s.hazardReport,
      site: structuredClone(site),
      day: this.day,
      hour,
      stock: profile(s.stock),
      incoming: profile(s.incoming),
      prices: profile(s.prices),
      demand: profile(s.demand),
      treasury: s.treasury,
      households: s.households,
      coverage: s.coverage,
      plots,
      shipments,
      deliveries: this.deliveries.filter((c) => c.to === id).map((c) => ({ ...c })),
      opened: [...this.opened].filter((k) => k.startsWith(id + '/')),
      residents: residentsOf(s, plots, hour, this.wallets.get(id)?.values),
    }
  }
}
export type ActiveSettlement = ReturnType<AventuriaMacroSimulator['activate']>
const substitutes = [
  ix.flour,
  ix.barley,
  ix.wheat,
  ix.bread,
  ix.fish,
  ix.meat,
  ix.game,
  ix.dried,
  ix.fruit,
]
function residentsOf(
  s: Settlement,
  plots: ReturnType<typeof terrainPlan>,
  hour: number,
  balances?: number[],
) {
  const { id, population } = s.site
  const fixed: ReadonlyArray<readonly [string, string, Job | null]> = id === 'tannhag' ? WEAVERS : []
  const byBed: (Job | null)[] = fixed.map((e) => e[2]),
    remaining = s.people.counts.slice()
  for (const job of byBed) if (job) remaining[byJob[job]]--
  let children = s.people.children - fixed.filter((e) => !e[2]).length
  for (const [i, n] of remaining.entries())
    for (let j = 0; j < n; j++) {
      byBed.push(jobs[i].id as Job)
      if (children > 0 && byBed.length % 3 === 0) {
        byBed.push(null)
        children--
      }
    }
  while (children-- > 0) byBed.push(null)
  // Bornländische Namen nach Die Winterwacht S. 58. Leibeigene tragen oft keinen Nachnamen
  // und werden nach ihrem Dorf gerufen.
  const bornland = s.site.region.id === 'bor'
  const first = (
    bornland
      ? 'Agafja Aglaja Anja Danja Halina Jadwiga Ljubawa Marfa Marjana Mila Oljana Uljana Artjom Danilo Demjan Jakow Kasimir Kosma Luka Mikolaj Miron Radko Semjon Wadim'
      : 'Alrik Mira Bero Selma Korbin Aga Tammo Fina Jost Merle Enno Ada Rike Falk Wulf Edda Firunja Loran Ola Nevin'
  ).split(' ')
  const last = (
    bornland
      ? 'Baerow Bornsky Donsemkin Firnske Gerberow Hollerow Ilmensen Larinow Ruderow Sewerski Timpski Wulfski'
      : 'Weber Birkenfeld Hain Lohmann Au Ried Birk Rabenau Mühlenbach Steinbach'
  ).split(' ')
  const areas = new Map<Job, typeof plots>()
  for (const p of plots) {
    const a = areas.get(p.job) ?? []
    a.push(p)
    areas.set(p.job, a)
  }
  const used = new Map<Job, number>()
  // Bed IDs stay stable. Children share an address with an adult, never with another child.
  const beds: number[] = [],
    adults: number[] = [],
    kids: number[] = []
  byBed.forEach((j, i) => (j ? adults : kids).push(i))
  // Keep the trading quarter close to the central crossing in larger towns.
  if (id === 'tannhag') {
    const weaver = adults.findIndex((i) => byBed[i] === 'weave')
    if (weaver >= 3) adults.splice(3, 0, adults.splice(weaver, 1)[0])
  }
  if (s.site.kind === 'Stadt') {
    const priority = ['shop', 'weave', 'trader', 'inn'].map((j) => byBed.indexOf(j as Job))
    const order = (x: number) => (priority.includes(x) ? priority.indexOf(x) : 5)
    adults.sort((a, b) => order(a) - order(b))
  }
  adults.forEach((i, k) => (beds[i] = k < kids.length ? k * 2 : k + kids.length))
  kids.forEach((i, k) => (beds[i] = k * 2 + 1))
  // Macro wallets are pooled per settlement. Allocate their integer balance by earning
  // weight; cumulative floors avoid losing even one Kreuzer during materialization.
  const weights = byBed.map((j) => (j ? jobs[byJob[j]].wage : 3))
  const total = weights.reduce((a, b) => a + b, 0)
  let share = 0,
    distributed = 0
  const suspended = s.suspended
  return byBed.map((job, i) => {
    const special = fixed[i],
      bedId = special?.[0] ?? id + '/bed/' + i
    const rng = roll(hash(id + '#' + i)),
      name =
        special?.[1] ??
        first[floor(rng() * first.length)] +
          ' ' +
          (bornland && rng() < 0.4 ? 'aus ' + s.site.name : last[floor(rng() * last.length)])
    const home = houseSite(floor(beds[i] / 2)),
      slot = beds[i] % 2
    const { x, z, face } = home
    const jobPlots = job ? areas.get(job) : null,
      seq = job ? (used.get(job) ?? 0) : 0
    if (job) used.set(job, seq + 1)
    const plot = jobPlots?.length ? jobPlots[seq % jobPlots.length] : undefined
    share += weights[i]
    const wallet = floor((s.households * share) / total) - distributed
    distributed += wallet
    return {
      id: id + '/' + i,
      name,
      bedId,
      seatId: bedId.replace('/bed/', '/chair/'),
      child: !job,
      job,
      wallet: balances?.[i] ?? wallet,
      home,
      slot,
      onShift:
        !!job &&
        !suspended.has(id + '/' + i) &&
        !((s.winter || s.flooded) && growing.has(job)) &&
        workingAt(jobs[byJob[job]], hour),
      workplace: job
        ? plot
          ? {
              ...plot.workerSpawn,
              x:
                plot.workerSpawn.x +
                Math.sign(plot.x) * min(plot.width * 0.75, floor(seq / jobPlots!.length / 7) * 1.6),
              z: plot.z + ((floor(seq / jobPlots!.length) % 7) - 3) * min(1.35, plot.depth * 0.115),
            }
          : { x: x + face * (slot ? -1.86 : -3.27), z: z - face * 7.04 }
        : null,
      plotId: plot?.id,
    }
  })
}

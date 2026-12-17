import { jobs, workingAt } from '../AventuriaWorldData.ts'
const { abs, sin, cos, min, max, hypot, PI } = Math
const titles = new Map(jobs.map((j) => [j.id, j]))
const turn = (h) => (h.face === 1 ? 0 : PI)
export const point = (h, x, n, y = 0) => ({ x: h.x + h.face * (x - 5), n: h.z + h.face * (n - 4), h: y })
export const relative = (h, x, n) => ({ x: 5 + h.face * (x - h.x), n: 4 + h.face * (n - h.z) })
export const range = (h, x, n) => hypot(max(0, abs(h.x - x) - 5), max(0, abs(h.z - n) - 4))
const distance = (a, b) => hypot(a.x - b.x, a.n - b.n, a.h - b.h)
function follow(p, path, f) {
  let remaining = max(0, min(1, f)) * path.slice(1).reduce((s, b, i) => s + distance(path[i], b), 0)
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      d = distance(a, b)
    if (remaining <= d || i === path.length - 1) {
      let t = min(1, remaining / max(0.00001, d))
      p.yaw = Math.atan2(a.x - b.x, b.n - a.n)
      for (const k of ['x', 'n', 'h']) p[k] = a[k] + (b[k] - a[k]) * t
      return
    }
    remaining -= d
  }
}
// Where people sleep and sit, per floor plan. The Fachwerk house sleeps upstairs. The
// Bornland Kate has no upper floor: the couple sleeps in the corner of the hosts and under
// the front windows, a child on the Polati above the kitchen corner (Das Unbekannte Bornland S. 4).
const PLACES = {
  fachwerk: {
    bed: (r) => ({
      kind: r.child ? 'ChildBed' : 'Bed',
      x: r.slot ? (r.child ? 0.816 : 6.1) : 1.938,
      n: r.slot ? (r.child ? 3.406 : 2.24) : 6.347,
      h: 3.2,
      yaw: r.slot && !r.child ? PI : 0,
    }),
    seat: (r) => ({ kind: 'DiningChair', x: r.slot ? 1.392 : 2.43, n: 2.039, h: 0, yaw: 0 }),
  },
  kate: {
    bed: (r) =>
      r.child
        ? { kind: 'Fellbett', x: 2.9, n: 7.0, h: 2.0, yaw: 0 }
        : { kind: 'Pritsche', x: r.slot ? 4.9 : 1.1, n: r.slot ? 0.62 : 7.35, h: 0, yaw: PI / 2 },
    seat: (r) => ({ kind: 'Schemel', x: r.slot ? 2.4 : 1.3, n: 2.2, h: 0, yaw: 0 }),
  },
}
// All units are metres. Navigation and Babylon meshes share the very same sockets.
export class Households {
  constructor(state, sockets, plan = 'fachwerk') {
    this.plan = PLACES[plan] ? plan : 'fachwerk'
    const places = PLACES[this.plan]
    this.tags = 0
    this.homes = []
    this.seats = new Map()
    this.beds = new Map()
    this.kids = new Map()
    this.people = state.residents.map((r) => {
      const home = (this.homes[r.home.index] ??= {
        ...r.home,
        id: r.home.index,
        style: this.plan,
        people: [],
      })
      const anchor = (id, kind, x, n, h, yaw) => {
        const [u, v, w] = sockets[kind]
        const base = point(home, x, n, h)
        return {
          id,
          kind,
          x,
          n,
          h,
          yaw,
          loc: {
            x: base.x + home.face * (u * cos(yaw) + w * sin(yaw)),
            h: h + v,
            n: base.n + home.face * (u * sin(yaw) - w * cos(yaw)),
          },
        }
      }
      const b = places.bed(r),
        c = places.seat(r)
      const bed = anchor(r.bedId, b.kind, b.x, b.n, b.h, b.yaw)
      const seat = anchor(r.seatId, c.kind, c.x, c.n, c.h, c.yaw)
      if (this.seats.has(seat.id) || this.beds.has(bed.id)) throw Error('Doppelt belegter Platz')
      this.seats.set(seat.id, seat)
      this.beds.set(bed.id, bed)
      const p = {
        ...r,
        home,
        bed,
        seat,
        trade: ['shop', 'weave', 'trader', 'bulk'].includes(r.job),
        profession: titles.get(r.job),
        friends: [],
        yaw: 0,
      }
      home.people[r.slot] = p
      if (p.child) {
        const lane = home.z - 10 * home.face
        const key = Math.sign(home.x) * Math.ceil(abs(home.x) / 26) + '/' + lane
        const group = this.kids.get(key) ?? {
          x: Math.sign(home.x) * (8 + 26 * Math.floor(abs(home.x) / 26)),
          n: lane,
          h: 0,
          children: [],
          tags: 0,
          safe: -1,
        }
        this.kids.set(key, group)
        p.i = group.children.length
        p.group = group
        group.children.push(p)
        p.work = { x: group.x + ((p.i % 4) - 1.5) * 0.81, n: lane + (p.i < 4 ? 0.73 : -0.73), h: 0 }
      } else p.work = { x: r.workplace.x, n: r.workplace.z, h: 0 }
      return p
    })
    for (const g of this.kids.values()) {
      g.it = g.children[0]
      for (const p of g.children) p.friends = g.children.filter((q) => q !== p)
    }
  }
  // Walks of one day. out: from the bed into the street and to work, back: from work to the
  // seat at the table, up: from the table to the bed.
  route(p) {
    return p.home.style === 'kate' ? this.kate(p) : this.fachwerk(p)
  }
  street(p, door) {
    const a = (...v) => point(p.home, ...v)
    const street = [a(door, -1.15), a(door, -4.21)]
    if (p.plotId) {
      const cross = p.work.x - Math.sign(p.work.x) * 1.62
      street.push({ x: cross, n: street[1].n, h: 0 }, { x: cross, n: p.work.n, h: 0 })
    } else if (!p.child) street.push(a(p.slot ? 3.14 : 1.73, -4.21))
    street.push(p.work)
    return street
  }
  // Kate: from the Stube through the inner door, across the Seni and out of the front door.
  // The child climbs the ladder from the Polati first.
  kate(p) {
    const a = (...v) => point(p.home, ...v)
    const nest = p.child
      ? [a(3.0, 6.55, 2.0), a(3.35, 5.86, 2.05), a(3.35, 5.46), a(3.35, 5.0)]
      : p.slot
        ? [a(4.6, 1.62), a(4.6, 2.6)]
        : [a(1.55, 6.45), a(2.15, 5.45)]
    const hall = [a(3.6, 4.55), a(5.15, 5.0), a(6.85, 5.0), a(8.4, 3.6), a(9, 1.25)]
    const street = this.street(p, 9)
    const table = [a(p.seat.x, 2.95), a(p.seat.x, 2.3)]
    return {
      out: nest.concat(hall, street),
      back: [...street].reverse().concat(hall.slice(1).reverse(), table),
      up: [table[0], hall[0], ...nest.slice().reverse()],
    }
  }
  fachwerk(p) {
    const h = p.home,
      a = (...v) => point(h, ...v)
    const high =
      p.slot && !p.child
        ? [a(7.46, 2.3, 3.2), a(7.37, 5.25, 3.2)]
        : [
            ...(p.child ? [a(1.63, 3.42, 3.2), a(2.62, 3.49, 3.2)] : [a(3.28, 6.2, 3.2)]),
            a(3.15, 5, 3.2),
            a(4.66, 5, 3.2),
            a(6.76, 5.55, 3.2),
          ]
    const stairs = [
      ...high,
      a(7.9, 6.83, 3.2),
      a(9, 6.88, 3.2),
      a(9, 6, 3.2),
      a(9, 2, 0),
      a(9, 1.35),
      a(7, 1.36),
    ]
    const street = this.street(p, 7)
    const table = [a(5.1, 1.47), a(4.67, 3), a(3.32, 3), a(p.seat.x, 2.94), a(p.seat.x, 2.11)]
    return {
      out: stairs.concat(street),
      back: [...street].reverse().concat(stairs.at(-1), table),
      up: table.slice().reverse().concat(stairs.slice().reverse()),
    }
  }
  act(p, t, dt, reset) {
    p.path ??= this.route(p)
    const place = (loc, yaw, clip, activity) => Object.assign(p, loc, { yaw, clip, activity })
    const walk = (path, f, activity) => {
      follow(p, path, f)
      p.clip = 'Walk'
      p.activity = activity
    }
    const late = p.slot * 2
    const a = turn(p.home)
    if (t < 420 || t >= 1320) return place(p.bed.loc, p.bed.yaw + a, 'Sleep', 'Schläft')
    if (t < 421 + late) return place(p.path.out[0], a + PI, 'Idle', 'Steht auf')
    if (t < 464) return walk(p.path.out, (t - 421 - late) / (43 - late), 'Auf dem Weg zur Straße')
    if (t < 1080) {
      p.return = null
      if (p.child) {
        if (t < 480 || reset || !['Run_Play', 'Idle'].includes(p.clip))
          place(p.work, 0, 'Idle', 'Wartet auf Freunde')
      } else {
        const working = workingAt(p.profession, t / 60)
        place(
          p.work,
          p.plotId ? (Math.sign(-p.x) * PI) / 2 : a,
          working ? 'Work' : 'Idle',
          working ? p.profession.name : 'Am Stand',
        )
      }
      return
    }
    if (t < 1110) {
      if (!p.return || reset || p.x === undefined)
        p.return = [
          p.child && !reset && p.x !== undefined ? { x: p.x, n: p.n, h: p.h } : p.work,
          ...p.path.back.slice(1),
        ]
      return walk(p.return, (t - 1080) / (28 + late), 'Auf dem Heimweg')
    }
    if (t < 1290) return place(p.seat.loc, a + PI, 'Sit', 'Beim Abendessen')
    if (t < 1290 + late) return place(p.path.up[0], a, 'Idle', 'Geht schlafen')
    walk(p.path.up, (t - 1290 - late) / (30 - late), 'Geht schlafen')
  }
  play(g, t, dt) {
    const hunter = g.it
    if (!hunter.friends.length) {
      hunter.activity = 'Spielt im Freien'
      return
    }
    const talk = t % 40 > 30,
      goal = hunter.friends[g.tags % hunter.friends.length]
    for (const p of g.children) {
      const a = t * 0.66 + p.i * 2.35
      const dest = talk
        ? p.work
        : p === hunter
          ? goal
          : { x: g.x + 3.46 * cos(a), n: g.n + 1.47 * sin(2 * a), h: 0 }
      const d = distance(p, dest),
        s = min(1, (dt * (p === hunter ? 3.42 : 2.38)) / max(0.001, d))
      if (d > 0.04) p.yaw = Math.atan2(p.x - dest.x, dest.n - p.n)
      p.x += (dest.x - p.x) * s
      p.n += (dest.n - p.n) * s
      p.clip = d < 0.12 ? 'Idle' : 'Run_Play'
      p.activity = talk ? 'Plaudert mit Freunden' : p === hunter ? 'Fängt ' + goal.name : 'Spielt Fangen'
    }
    if (!talk && t > g.safe && distance(hunter, goal) < 0.52) {
      g.it = goal
      g.safe = t + 1.18
      g.tags++
      this.tags++
    }
  }
  advance(t, dt, x = 0, n = 0, reset = false) {
    // Distant city blocks use the timetable analytically, without thousands of animation controllers.
    if (reset || this.x === undefined || hypot(this.x - x, this.n - n) > 5 || abs(this.t - t) > 5) {
      this.x = x
      this.n = n
      this.t = t
      const previous = new Set(this.near)
      this.near = this.people.filter(
        (p) =>
          this.people.length < 250 || range(p.home, x, n) < 56 || hypot(p.work.x - x, p.work.n - n) < 52,
      )
      if ((t >= 420 && t < 464) || (t >= 1080 && t < 1110)) {
        for (const p of this.people)
          if (p.plotId && range(p.home, x, n) >= 56 && hypot(p.work.x - x, p.work.n - n) >= 52) {
            this.act(p, t, dt, true)
            if (hypot(p.x - x, p.n - n) < 160) this.near.push(p)
          }
      }
      for (const p of this.near) if (!previous.has(p)) this.act(p, t, 0, true)
      this.groups = [...new Set(this.near.filter((p) => p.child).map((p) => p.group))]
    }
    for (const p of this.near) this.act(p, t, dt, reset)
    for (const g of this.groups)
      if (t >= 480 && t < 1080) {
        if (reset || t < g.safe - 2) g.safe = -1
        for (const kid of g.children)
          if (kid.x === undefined || !['Run_Play', 'Idle'].includes(kid.clip)) this.act(kid, t, 0, true)
        this.play(g, t, dt)
      }
  }
}

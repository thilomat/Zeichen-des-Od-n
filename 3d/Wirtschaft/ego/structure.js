import { spec } from '../Hazards.ts'
const wall = /^(Stone|Timber|Log)(Wall|Window|Doorway)|^(Doorway|Partition)$/
const { abs, cos, sin, hypot } = Math
// Assign one collision owner to each part of the footprint. Coordinates are still house-local.
export function segment(plan, home) {
  const boxes = []
  const height = home.style === 'kate' ? 2.95 : 3.2
  const kinds = plan.parts
  const anchor = (index, x, n, h, w, d, size) => boxes.push({ index, x, n, h, w, d, height: size })
  for (const [index, p] of kinds.entries()) {
    const { kind, x, n, h, yaw } = p
    if (wall.test(kind)) {
      const transverse = abs(sin(yaw)) > 0.5
      for (const off of kind.includes('Doorway') ? [0.185, 1.815] : [1]) {
        const len = off === 1 ? 2 : 0.37
        anchor(
          index,
          x + off * cos(yaw),
          n + off * sin(yaw),
          h,
          transverse ? 0.26 : len,
          transverse ? len : 0.26,
          height,
        )
      }
    }
    if (kind === 'OakFloor' && h <= 3.2) anchor(index, x + 1, n + 1, h - 0.2, 2, 2, 0.2)
  }
  for (const b of plan.boxes) {
    if ((b.height === height && [b.w, b.d].some((v) => v === 0.26 || v === 0.29)) || b.height === 0.2)
      continue
    let best = Infinity,
      index
    for (const [i, p] of kinds.entries()) {
      if (wall.test(p.kind) || /DoorLeaf|OakFloor|Rug|Roof|Sconce/.test(p.kind)) continue
      const score = hypot(b.x - p.x, b.n - p.n, 2 * (b.h - p.h))
      if (score < best) {
        best = score
        index = i
      }
    }
    if (b.h === 0 && [0.137, 0.04].some((v) => v === b.w || v === b.d))
      index = kinds.findIndex((p) => p.kind === 'Stair')
    if (b.height === 2.24) index = kinds.findIndex((p) => p.kind === 'MarketStall')
    if (b.h === 0 && b.d === 3.1) index = kinds.findIndex((p) => p.kind === 'Holzstapel')
    boxes.push({ ...b, index })
  }
  // The same nearest emitter controls its point light after a collapse.
  const lights = /Candelabrum|Sconce|Hearth|Chandelier|Window|Petschka/
  for (const l of plan.lamps) {
    let best = Infinity
    for (const [i, p] of kinds.entries()) {
      if (!lights.test(p.kind)) continue
      const d = hypot(l.x - p.x, l.n - p.n, l.h - p.h)
      if (d < best) {
        best = d
        l.emitter = i
      }
    }
  }
  plan.boxes = boxes
}
// A single lost bearing bay carries its own span. Two failed bays lose the entire upper structure.
// Collapsed spans are derived from support damage, so streaming and repairs are reversible.
export function unsupported(home, damage) {
  const parts = home.plan.parts
  const lost = [],
    gone = new Set(),
    holes = []
  for (const [i, p] of parts.entries()) {
    if (damage.get(home.id + ':' + i)?.hp !== 0) continue
    gone.add(i)
    if (spec(p.kind).load && p.h === 0) {
      const x = p.x + cos(p.yaw),
        n = p.n + sin(p.yaw)
      if (abs(x - home.x) > 4.95 || abs(n - home.z) > 3.96) lost.push({ x, n })
    }
  }
  if (lost.length)
    for (const [i, p] of parts.entries()) {
      if (p.kind.includes('KateRoof') || ['Dymnik', 'Firstvogel', 'KateChimney'].includes(p.kind)) {
        gone.add(i)
        continue
      }
      if (p.h < 3.12) continue
      const square = p.kind === 'OakFloor' || p.kind === 'Roof'
      const x = p.x + cos(p.yaw) - (square ? sin(p.yaw) : 0),
        n = p.n + sin(p.yaw) + (square ? cos(p.yaw) : 0)
      if (lost.length > 1 || lost.some((b) => hypot(b.x - x, b.n - n) < 1.86)) gone.add(i)
    }
  const roofs = []
  home.noStair = false
  home.noSmoke = false
  for (const i of gone) {
    const p = parts[i]
    if (p.kind === 'OakFloor' && p.h === 3.2) holes.push([p.x + home.face, p.n + home.face])
    if (/Hearth|Chimney|Petschka|Dymnik/.test(p.kind)) home.noSmoke = true
    if (p.kind === 'Stair') home.noStair = true
    if (p.kind === 'Roof') roofs.push([p.x + cos(p.yaw), p.n + cos(p.yaw)])
    if (p.kind.includes('KateRoof')) roofs.push([home.x, home.z])
  }
  home.floorHole = (x, n) => holes.some(([u, v]) => abs(x - u) <= 1 && abs(n - v) <= 1)
  home.roofHole = (x, n) =>
    home.style === 'kate' ? !!roofs.length : roofs.some(([u, v]) => abs(x - u) <= 1 && abs(n - v) <= 1)
  for (const l of home.plan.lamps) l.broken = gone.has(l.emitter)
  home.damaged = gone.size > 0
  return gone
}

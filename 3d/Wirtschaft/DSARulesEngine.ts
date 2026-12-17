// Shared by the visit, the market worker and the deterministic tests. Dice are inputs.
export type Edition = '4.1' | '5'
export const properties = ['MU', 'KL', 'IN', 'CH', 'FF', 'GE', 'KO', 'KK'] as const
export type Attribute = (typeof properties)[number]
export type Dice = [number, number, number]
type Triple = [Attribute, Attribute, Attribute]
type Column = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H'
type SkillSpec = [Triple, Column, 'A' | 'B' | 'C' | 'D', number, number?]
export const talents: Record<string, SkillSpec> = {
  Klettern: [['MU', 'GE', 'KK'], 'D', 'B', 9],
  Reiten: [['CH', 'GE', 'KK'], 'D', 'B', 9],
  Verbergen: [['MU', 'IN', 'GE'], 'D', 'C', 10],
  Sinnesschärfe: [['KL', 'IN', 'IN'], 'D', 'D', 9],
  Schlösserknacken: [['IN', 'FF', 'FF'], 'C', 'C', 9],
  Taschendiebstahl: [['MU', 'FF', 'GE'], 'D', 'B', 8],
  Feilschen: [['KL', 'IN', 'CH'], 'B', 'B', 10],
  Überreden: [['MU', 'IN', 'CH'], 'B', 'C', 10],
  Handwerk: [['KL', 'FF', 'KK'], 'B', 'B', 10],
  Ringen: [['GE', 'KO', 'KK'], 'D', 'B', 9],
  Ignifaxius: [['MU', 'KL', 'CH'], 'C', 'C', 9, 8],
  Fulminictus: [['IN', 'GE', 'KO'], 'C', 'B', 9, 8],
  Balsam: [['KL', 'IN', 'CH'], 'C', 'B', 9, 5],
  Axxeleratus: [['KL', 'GE', 'KO'], 'C', 'B', 9, 8],
}
// Indexed by the *target* value, including activation at index zero. Cap here is 18.
const skt: Record<Column, number[]> = {
  A: [5, 1, 2, 3, 4, 6, 7, 8, 10, 11, 13, 14, 16, 17, 19, 21, 22, 24, 26],
  B: [10, 2, 4, 6, 8, 11, 14, 17, 19, 22, 25, 28, 32, 35, 38, 41, 45, 48, 51],
  C: [15, 2, 6, 9, 13, 17, 21, 25, 29, 34, 38, 43, 47, 51, 55, 60, 65, 70, 75],
  D: [20, 3, 7, 12, 17, 22, 27, 33, 39, 45, 50, 55, 65, 70, 75, 85, 90, 95, 105],
  E: [25, 4, 9, 15, 21, 28, 34, 41, 48, 55, 65, 70, 80, 85, 95, 105, 110, 120, 130],
  F: [40, 6, 14, 22, 32, 41, 50, 60, 75, 85, 95, 105, 120, 130, 140, 155, 165, 180, 195],
  G: [50, 8, 18, 30, 42, 55, 70, 85, 95, 110, 125, 140, 160, 175, 190, 210, 220, 240, 260],
  H: [100, 16, 35, 60, 85, 110, 140, 165, 195, 220, 250, 280, 320, 350, 380, 410, 450, 480, 510],
}
export const heroDefaults = () => ({
  attributes: { MU: 14, KL: 13, IN: 14, CH: 13, FF: 13, GE: 14, KO: 14, KK: 14 },
  LeP: 34,
  AuP: 32,
  AsP: 32,
  KaP: 0,
  BE: 1,
  RS: 2,
  AP: 140,
  wounds: 0,
  stun: 0,
  cold: 0,
  attack: 6,
  weapon: true,
  feat: 'Wuchtschlag',
  difficulty: 2,
  spell: 'Ignifaxius',
  skills: Object.fromEntries(Object.entries(talents).map(([k, v]) => [k, v[3]])) as Record<
    string,
    number
  >,
})
export type Hero = ReturnType<typeof heroDefaults>
export function d(sides = 20) {
  return 1 + Math.floor(Math.random() * sides)
}
export const roll = (): Dice => [d(), d(), d()]
export const pain = (hp: number) => (hp <= 5 ? 4 : hp <= 8 ? 3 : hp <= 17 ? 2 : hp <= 25 ? 1 : 0)
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi))
export interface Check {
  dice: Dice
  targets: number[]
  left: number
  success: boolean
  critical: boolean
  botch: boolean
  quality: number
  points: number
  name: string
  penalty: number
  label: string
}
interface Strategy {
  term: string
  check(skill: number, difficulty: number, stats: number[]): [number, number[]]
  quality(points: number): number
  cost(column: Column, to: number): number
  combat(h: Hero): { at: number; pa: number }
  fatigue(h: Hero): number
}
class Classic implements Strategy {
  term = 'TaW'
  check(skill: number, difficulty: number, stats: number[]): [number, number[]] {
    const budget = skill - difficulty
    return [Math.max(0, budget), stats.map((a) => a + Math.min(0, budget))]
  }
  quality(points: number) {
    return points
  }
  cost(column: Column, to: number) {
    return skt[column][to] ?? Infinity
  }
  combat(h: Hero) {
    const { MU, IN, GE, KO, KK } = h.attributes,
      x = 2 * h.wounds
    return {
      at: Math.round((MU + GE + KK) / 5) + h.attack - x - Math.floor(h.BE / 2),
      pa: Math.round((IN + GE + KK) / 5) + 10 - h.attack - x - Math.ceil(h.BE / 2),
    }
  }
  fatigue(h: Hero) {
    return h.wounds * 2 + (h.AuP <= 8 ? 2 : 0)
  }
}
class Modern implements Strategy {
  term = 'FW'
  check(skill: number, difficulty: number, stats: number[]): [number, number[]] {
    return [skill, stats.map((a) => a - difficulty)]
  }
  quality(points: number) {
    return clamp(Math.ceil(points / 3), 1, 6)
  }
  cost(column: Column, to: number) {
    const factor = ' ABCD'.indexOf(column)
    if (factor < 1) throw Error('Steigerungsfaktor A–D erforderlich')
    return factor * (1 + Math.max(0, to - 12))
  }
  combat(h: Hero) {
    const x = this.fatigue(h)
    return { at: 14 - x, pa: 8 - x }
  }
  fatigue(h: Hero) {
    return Math.min(5, pain(h.LeP) + h.stun + h.cold)
  }
}
const strategies = { '4.1': new Classic(), '5': new Modern() }
export class DSARulesEngine {
  edition: Edition
  hero: Hero
  constructor(edition: Edition = '4.1', hero = heroDefaults()) {
    this.edition = edition
    this.hero = hero
  }
  get classic() {
    return this.edition === '4.1'
  }
  get mode() {
    return strategies[this.edition]
  }
  get combat() {
    return this.mode.combat(this.hero)
  }
  get disabled() {
    const h = this.hero
    return h.LeP <= 0 || (this.classic ? h.AuP <= 0 : Math.max(pain(h.LeP), h.stun, h.cold) >= 4)
  }
  price(skill: string) {
    const next = this.hero.skills[skill] + 1,
      column = talents[skill][this.classic ? 1 : 2]
    return { column, ap: next > 18 ? Infinity : this.mode.cost(column, next), money: next * 4 }
  }
  modifier(name: string, wet: number) {
    const exposed = ['Klettern', 'Reiten', 'Verbergen', 'Taschendiebstahl', 'Ringen'].includes(name)
    return this.mode.fatigue(this.hero) + (exposed ? this.hero.BE + Math.floor(wet * 3) : 0)
  }
  probe(name: string, dice: Dice = roll(), penalty = 0): Check {
    const skill = this.hero.skills[name],
      spec = talents[name]
    if (
      !spec ||
      !Number.isInteger(skill) ||
      dice.length !== 3 ||
      dice.some((v) => !Number.isInteger(v) || v < 1 || v > 20)
    )
      throw Error('Ungültige Probe')
    const [pool, targets] = this.mode.check(
      skill,
      penalty,
      spec[0].map((a) => this.hero.attributes[a]),
    )
    const left = pool - dice.reduce((sum, v, i) => sum + Math.max(0, v - targets[i]), 0)
    const botch = dice.filter((v) => v === 20).length >= 2,
      critical = dice.filter((v) => v === 1).length >= 2
    const success = critical || (!botch && left >= 0)
    const points = success ? Math.max(1, Math.min(skill, critical ? skill : left)) : 0
    const quality = success ? this.mode.quality(points) : 0
    const unit = this.classic ? (spec[4] ? 'ZfP*' : 'TaP*') : 'QS'
    return {
      success,
      critical,
      botch,
      dice,
      targets,
      left,
      quality,
      points,
      name,
      penalty,
      label: botch
        ? 'Doppel-20 · Patzer'
        : success
          ? (critical ? 'Doppel-1 · ' : '') + unit + ' ' + quality
          : 'Misslungen',
    }
  }
  // AT and PA are individual W20 tests. A 20 needs a failed confirmation roll to fumble.
  contest(limit: number, die = d(), confirmation = d()) {
    return {
      die,
      success: die === 1 || (die !== 20 && die <= limit),
      critical: die === 1 && confirmation <= limit,
      botch: die === 20 && confirmation > limit,
    }
  }
  hurt(tp: number, brawl = false, who = this.hero) {
    const damage = Math.max(0, tp - who.RS)
    if (this.classic && brawl) {
      who.AuP = Math.max(0, who.AuP - damage)
      who.LeP = Math.max(1, who.LeP - Math.floor(damage / 2))
    } else {
      who.LeP = Math.max(0, who.LeP - damage)
      if (this.classic)
        who.wounds +=
          Number(damage > who.attributes.KO / 2) +
          Number(damage > who.attributes.KO) +
          Number(damage > 1.5 * who.attributes.KO)
      else if (brawl && damage > 3) who.stun = Math.min(4, who.stun + 1)
    }
    return damage
  }
}
export function artisanBatch(id: string, day: number, edition: Edition, wet: number) {
  // Stable rolls per craftsperson, edition and production day. Opening a menu cannot reroll a batch.
  let seed = day | 0
  for (const c of id) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619)
  const die = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return 1 + Math.floor(seed / 214748364.8)
  }
  const rules = new DSARulesEngine(edition)
  const check = rules.probe('Handwerk', [die(), die(), die()], Math.floor(wet * 2))
  return { check, percent: check.success ? 96 + Math.min(6, check.quality) * 2 : 87 }
}
export const askPrice = (base: number, percent: number, discount: number) =>
  Math.max(1, Math.round((base * percent * (100 - discount)) / 10000))

// Shared contract between the worker and the streamed Babylon world. Metres, north positive.
import type { Job } from './AventuriaWorldData.ts'
export const scenarios = ['auto', 'sun', 'rain', 'storm', 'flood', 'winter', 'thaw', 'harvest'] as const
export type WeatherMode = (typeof scenarios)[number]
export type Damage = {
  key: string
  kind: string
  x: number
  n: number
  h: number
  home?: number
  worker?: string
  job?: Job
  hp: number
  fire: boolean
  player?: boolean
}
export type Incident =
  | { op: 'change'; value: Damage }
  | { op: 'repair'; key: string; artisan: string }
  | { op: 'fine'; amount: number }
  | { op: 'weather'; mode: WeatherMode }
  | { op: 'flood' }
export function spec(kind: string) {
  const stone = /^Stone|Hearth|Petschka|Chimney|Village_Well/.test(kind)
  const fragile = /Potion|Alembic|Ceramic|Glass|Scroll|Herbs/.test(kind)
  const tinder = /Thatch|Grain|Tapestry|Curtain|Books|Rug|Herbs|Vorhang|Holzstapel|Fir/.test(kind)
  const load = /^Stone|^Log(Wall|Window|Doorway)|^Doorway/.test(kind)
  const hp = stone
    ? 132
    : fragile
      ? 5
      : tinder
        ? 22
        : load || /Timber|Stair|Wagon|OakFloor/.test(kind)
          ? 76
          : 42
  return {
    hp,
    load,
    stone,
    fuel: stone || (fragile && !tinder) ? 0 : tinder ? 1 : 0.64,
    wage: stone ? 36 : load ? 30 : 18,
    units: stone ? 0.65 : load ? 4 : 1.5,
  }
}
export function forecast(day: number, x: number, z: number, mode: WeatherMode = 'auto') {
  const d = ((Math.max(1, day) - 1) % 365) + 1
  const winter = mode === 'winter' || (mode === 'auto' && d > 150 && d <= 240)
  const harvest = mode === 'harvest' || (mode === 'auto' && d > 90 && d <= 120)
  const thaw = mode === 'thaw' || (mode === 'auto' && d > 240 && d < 247)
  const seed =
    Math.sin(Math.floor(day / 2) * 45.11 + Math.floor(x / 60) * 31.73 + Math.floor(z / 60) * 3.86) *
    17731.43
  const v = seed - Math.floor(seed),
    autumn = d > 60 && d <= 150
  const storm =
    ['storm', 'flood'].includes(mode) || (mode === 'auto' && !winter && v > (autumn ? 0.83 : 0.949))
  const rain = storm
    ? 1
    : mode === 'rain' || thaw
      ? 0.65
      : mode === 'auto' && v > (autumn ? 0.45 : 0.74)
        ? 0.42
        : 0
  const flood = mode === 'flood' || thaw || (mode === 'auto' && storm && day % 2 === 1 && autumn)
  return { winter, harvest, thaw, storm, rain, flood, wind: storm ? 1 : 0.18 + rain * 0.53, mode }
}

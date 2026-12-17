// Witterung: ein gemeinsamer Zustand für Boden, Wände, Pflanzen, Rauch, Licht und Nebel.
// Bis ein Wettersystem ihn mit set() steuert, folgt er dem aventurischen Kalender.
// Tag 1 der Kampagne ist der 1. Praios, die Sommersonnenwende.
const MONTHS = [
  'Praios',
  'Rondra',
  'Efferd',
  'Travia',
  'Boron',
  'Hesinde',
  'Firun',
  'Tsa',
  'Phex',
  'Peraine',
  'Ingerimm',
  'Rahja',
]
const SEASON_OF_MONTH = [
  'sommer',
  'sommer',
  'herbst',
  'herbst',
  'herbst',
  'winter',
  'winter',
  'winter',
  'frühling',
  'frühling',
  'frühling',
  'sommer',
]
// nässe: Regen der letzten Tage (Pfützen, dunkle Wände), moos: Bewuchs, dreck: Spritzer und
// Spuren, schnee: Decke auf allem, was nach oben zeigt, trübung: Wolken und Dunst,
// laub: Blätter am Boden, wiese: Farbe der Wiese, rauch: Anteil der Herdfeuer am Tag.
export const PRESETS = {
  frühling: { nässe: 0.62, moos: 0.85, dreck: 0.85, schnee: 0, trübung: 0.38, laub: 0, rauch: 0.55, wiese: [0.9, 1.08, 0.82] },
  sommer: { nässe: 0.34, moos: 0.5, dreck: 0.8, schnee: 0, trübung: 0.14, laub: 0, rauch: 0.35, wiese: [1.08, 1, 0.74] },
  herbst: { nässe: 0.84, moos: 1, dreck: 1, schnee: 0, trübung: 0.66, laub: 0.7, rauch: 0.8, wiese: [1.02, 0.84, 0.6] },
  winter: { nässe: 0.42, moos: 0.6, dreck: 0.9, schnee: 0.8, trübung: 0.56, laub: 0.12, rauch: 1, wiese: [0.8, 0.8, 0.74] },
}
const KEYS = ['nässe', 'moos', 'dreck', 'schnee', 'trübung', 'laub', 'rauch']
export function calendar(day) {
  const d = (((Math.floor(day) - 1) % 365) + 365) % 365
  if (d >= 360) return { tag: d - 359, monat: 'Namenlose Tage', jahreszeit: 'sommer', anteil: 0.5 }
  const m = Math.floor(d / 30)
  return { tag: (d % 30) + 1, monat: MONTHS[m], jahreszeit: SEASON_OF_MONTH[m], anteil: d / 360 }
}
// Blend into the next season over the last ten days of a month that ends a season.
function blend(day) {
  const d = (((Math.floor(day) - 1) % 365) + 365) % 365
  const here = calendar(day),
    next = calendar(day + 10)
  if (here.jahreszeit === next.jahreszeit || d >= 360) return { ...PRESETS[here.jahreszeit] }
  const t = ((d % 30) - 19) / 10,
    a = PRESETS[here.jahreszeit],
    b = PRESETS[next.jahreszeit],
    out = {}
  for (const k of KEYS) out[k] = a[k] + (b[k] - a[k]) * t
  out.wiese = a.wiese.map((v, i) => v + (b.wiese[i] - v) * t)
  return out
}
// Regional colder or wetter: offsets from the catalogue (bauweisen.json, 'klima'). Snow only
// where the season already brings some.
function regional(values, climate) {
  for (const k of KEYS) {
    const add = climate[k]
    if (!Number.isFinite(add) || (k === 'schnee' && !(values[k] > 0))) continue
    values[k] = Math.min(1, Math.max(0, values[k] + add))
  }
  return values
}
export function weather(day, forced = {}, climate = {}) {
  const state = { ...regional(blend(day), climate), nacht: 0, stunde: 0, sekunden: 0 }
  let pinned = { ...forced }
  if (pinned.jahreszeit && PRESETS[pinned.jahreszeit]) Object.assign(state, PRESETS[pinned.jahreszeit])
  for (const k of KEYS) if (Number.isFinite(pinned[k])) state[k] = pinned[k]
  return {
    state,
    get datum() {
      return calendar(state.tag ?? day)
    },
    // Für ein späteres Wettersystem: set({ nässe: 1 }) nach Regen, set({ jahreszeit: 'winter' }).
    set(values) {
      pinned = { ...pinned, ...values }
      if (values.jahreszeit && PRESETS[values.jahreszeit]) Object.assign(state, PRESETS[values.jahreszeit])
      for (const k of KEYS) if (Number.isFinite(values[k])) state[k] = values[k]
    },
    day(value) {
      state.tag = value
      if (pinned.jahreszeit) return
      const fresh = regional(blend(value), climate)
      for (const k of KEYS) if (!Number.isFinite(pinned[k])) state[k] = fresh[k]
      state.wiese = fresh.wiese
    },
    time(night, minute, seconds) {
      state.nacht = night
      state.stunde = ((minute - 360) * Math.PI) / 720
      state.sekunden = seconds
    },
  }
}

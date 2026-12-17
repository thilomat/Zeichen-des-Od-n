// Soft rolling contact: heel, weight transfer and release. No pitch sweeps or impulse samples.
export function footfall(rate, wood, variation) {
  let seed = 997 + variation * 17389 + (wood ? 6431 : 0)
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1
  const data = new Float32Array(Math.round(rate * 0.39))
  const filter = (hz) => {
    const k = 1 - Math.exp((-2 * Math.PI * hz) / rate)
    let y = 0
    return (x) => (y += (x - y) * k)
  }
  const low = filter(wood ? 380 : 290),
    smooth = filter(485),
    rumble = filter(100)
  const grit = filter(wood ? 1070 : 2100),
    mids = filter(640),
    air = filter(2800)
  const grain = filter(40),
    weight = 1 + 0.068 * random(),
    shift = 0.012 * random()
  const envelope = (t, d) => (t > 0 && t < d ? Math.sin((Math.PI * t) / d) ** 2 : 0)
  let peak = 0
  for (let i = 0; i < data.length; ++i) {
    const t = i / rate,
      n = random()
    const heel = envelope(t, 0.14 + shift)
    const toe = envelope(t - 0.066 - shift, 0.21)
    const drag = envelope(t - 0.102 + shift, 0.26)
    const body = smooth(low(n))
    const contact = 7.6 * (body - rumble(body))
    const texture = air(grit(n) - mids(n)) * (2.5 + 2.2 * Math.abs(grain(n)))
    const board = wood
      ? (Math.sin(t * 2 * Math.PI * 181 * weight) + 0.36 * Math.sin(t * 2 * Math.PI * 307 * weight)) *
        0.137
      : 0
    const v =
      (contact + board) * (heel + 0.47 * toe) +
      texture * ((wood ? 0.17 : 0.32) * toe + (wood ? 0.12 : 0.21) * drag)
    data[i] = v
    peak = Math.max(peak, Math.abs(v))
  }
  const level = (wood ? 0.38 : 0.32) / Math.max(peak, 0.0001)
  for (let i = 0; i < data.length; i++) data[i] *= level
  return data
}

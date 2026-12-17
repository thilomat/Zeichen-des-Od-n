import { landRings } from './AventuriaWorldData.ts'
// A deliberately schematic pen-and-wash map. Coastline, relief and currents are generated here.
const { hypot, cos, sin, PI, round, min, max } = Math
function plate() {
  const c = document.createElement('canvas')
  c.width = 1055
  c.height = 1535
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.scale(0.5, 0.5)
  let seed = 21771
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const area = new Path2D()
  for (const ring of landRings) {
    area.moveTo(...ring[0])
    for (const [x, y] of ring) area.lineTo(x, y)
    area.closePath()
  }
  for (const w of [142, 97, 58, 27, 9]) {
    ctx.lineWidth = w
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#83b2ae15'
    ctx.stroke(area)
  }
  const shade = ctx.createLinearGradient(0, 0, 180, 3020)
  for (const [t, col] of [
    [0, '#a5afa8'],
    [0.18, '#778784'],
    [0.32, '#465f55'],
    [0.48, '#60683f'],
    [0.59, '#867440'],
    [0.72, '#af8253'],
    [0.81, '#697146'],
    [1, '#294d3f'],
  ])
    shade.addColorStop(t, col)
  ctx.fillStyle = shade
  ctx.fill(area)
  ctx.strokeStyle = '#d9c192'
  ctx.lineWidth = 3.1
  ctx.stroke(area)
  ctx.save()
  ctx.clip(area)
  for (let i = 0; i < 2750; i++) {
    const x = r() * 2050,
      y = r() * 3070,
      l = 20 + r() * 124
    const g = ctx.createRadialGradient(x, y, 0, x, y, l)
    g.addColorStop(0, r() > 0.5 ? '#ffe5a117' : '#071e2385')
    g.addColorStop(1, '#1c241d00')
    ctx.fillStyle = g
    ctx.fillRect(x - l, y - l, 2 * l, 2 * l)
  }
  for (const [x, y, u, v] of [
    [401, 801, 986, 954],
    [729, 1236, 998, 1142],
    [916, 1275, 1098, 1434],
    [1194, 935, 1407, 1118],
    [850, 1609, 1320, 1944],
    [1302, 1509, 1511, 1375],
    [902, 1818, 1086, 2009],
    [937, 2291, 701, 2650],
    [1049, 469, 1650, 401],
    [1490, 1124, 1611, 1304],
    [692, 1004, 901, 970],
  ]) {
    const hills = Array.from({ length: round(hypot(x - u, y - v) / 6) }, () => {
      const q = r()
      return [x + q * (u - x) + (r() - 0.5) * 90, y + q * (v - y) + (r() - 0.5) * 95, 12 + 29 * r()]
    }).sort((a, b) => a[1] - b[1])
    for (const [a, b, h] of hills) {
      ctx.fillStyle = '#1926218c'
      ctx.beginPath()
      ctx.moveTo(a - h, b)
      ctx.lineTo(a, b - h * 1.35)
      ctx.lineTo(a + h, b + 3)
      ctx.fill()
      ctx.fillStyle = '#e2d7b295'
      ctx.beginPath()
      ctx.moveTo(a - h, b)
      ctx.lineTo(a, b - h * 1.35)
      ctx.lineTo(a - 4, b - 6)
      ctx.fill()
    }
  }
  ctx.restore()
  const pix = ctx.getImageData(0, 0, c.width, c.height)
  for (let k = 0; k < pix.data.length; k += 4) {
    if (pix.data[k + 3]) {
      const n = 23 * (r() - 0.5)
      pix.data[k] += n
      pix.data[k + 1] += n
      pix.data[k + 2] += n
    }
  }
  ctx.putImageData(pix, 0, 0)
  return c
}
export function cartography(canvas, select) {
  const ctx = canvas.getContext('2d'),
    base = plate()
  let map,
    current,
    zoom = 1,
    x = 1050,
    y = 1570,
    w = 1,
    h = 1,
    s = 1,
    drag,
    labels = []
  const layers = { Strasse: true, Fluss: true, See: true }
  const pos = (p) => [w / 2 + (p.x - x) * s, h / 2 + (p.z - y) * s]
  function draw() {
    if (!map || !canvas.clientWidth) return
    const d = min(2, devicePixelRatio)
    w = canvas.clientWidth
    h = canvas.clientHeight
    s = min(w / 2060, h / 3190) * zoom
    if (canvas.width !== round(w * d) || canvas.height !== round(h * d)) {
      canvas.width = round(w * d)
      canvas.height = round(h * d)
    }
    ctx.setTransform(d, 0, 0, d, 0, 0)
    ctx.fillStyle = '#102831'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(base, w / 2 - x * s, h / 2 - y * s, 2110 * s, 3070 * s)
    ctx.lineWidth = 0.6
    ctx.strokeStyle = '#d5cc9a19'
    const step = zoom > 4 ? 75 : 250
    ctx.beginPath()
    for (let i = 0; i < 3150; i += step) {
      const u = w / 2 + (i - x) * s,
        v = h / 2 + (i - y) * s
      ctx.moveTo(u, 0)
      ctx.lineTo(u, h)
      ctx.moveTo(0, v)
      ctx.lineTo(w, v)
    }
    ctx.stroke()
    const p = map.places.map(pos)
    for (const mode of ['See', 'Strasse', 'Fluss']) {
      if (!layers[mode]) continue
      ctx.setLineDash(mode === 'See' ? [4, 4] : [])
      ctx.strokeStyle = { See: '#86bbdbb0', Strasse: '#eec378ab', Fluss: '#63e6f4' }[mode]
      ctx.lineWidth = mode === 'Fluss' ? 2 : 1.13
      ctx.beginPath()
      for (const r of map.routes)
        if (r.mode === mode && !r.local) {
          ctx.moveTo(...p[r.from])
          ctx.lineTo(...p[r.to])
        }
      ctx.stroke()
    }
    ctx.setLineDash([])
    for (const r of map.routes)
      if (r.local && (zoom > 5 || map.places[r.to].id === current.site.id)) {
        ctx.strokeStyle = '#efd79759'
        ctx.lineWidth = 0.8
        ctx.beginPath()
        ctx.moveTo(...p[r.from])
        ctx.lineTo(...p[r.to])
        ctx.stroke()
      }
    for (const [idx, prog, forward, lost] of current.traffic) {
      const r = map.routes[idx]
      if (!layers[r.mode]) continue
      const [a, b] = p[r.from],
        [u, v] = p[r.to],
        t = forward ? prog : 1 - prog
      ctx.fillStyle = lost ? '#ff8b64' : '#fff3b1'
      ctx.beginPath()
      ctx.arc(a + (u - a) * t, b + (v - b) * t, 1.9, 0, PI * 2)
      ctx.fill()
    }
    labels = []
    const hits = []
    function label(msg, a, b, size, col, force = false) {
      ctx.font = size + 'px Serif'
      const l = ctx.measureText(msg).width + 8
      if (
        !force &&
        (a + l > w - 3 ||
          a < 0 ||
          b < 18 ||
          b > h - 65 ||
          hits.some(([i, j, k]) => a < i + k && a + l > i && Math.abs(j - b) < size + 2))
      )
        return false
      ctx.lineJoin = 'round'
      ctx.lineWidth = 3.5
      ctx.strokeStyle = '#0c191bdc'
      ctx.strokeText(msg, a, b)
      ctx.fillStyle = col
      ctx.fillText(msg, a, b)
      hits.push([a, b, l])
      return true
    }
    const chosen = map.places.findIndex((m) => m.id === current.site.id)
    for (let i = p.length - 1; i >= 0; i--) {
      const [a, b] = p[i],
        city = i < current.summary.fixed,
        sel = i === chosen
      if (a < -20 || a > w + 20 || b < -20 || b > h + 20 || (!city && zoom < 2.8 && !sel)) continue
      const r = city ? (map.places[i].population >= 20000 ? 4.7 : 3) : 1.6
      if (sel) {
        ctx.fillStyle = '#ffcb5c3a'
        ctx.strokeStyle = '#ffda8a'
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.arc(a, b, 11, 0, PI * 2)
        ctx.fill()
        ctx.stroke()
      }
      ctx.fillStyle = sel ? '#ffd486' : city ? '#fbdfa7' : '#9ec3a8'
      ctx.beginPath()
      ctx.arc(a, b, r, 0, 2 * PI)
      ctx.fill()
      if (city) {
        ctx.lineWidth = 1
        ctx.strokeStyle = '#392d1a'
        ctx.stroke()
      }
    }
    for (const i of [chosen, ...map.order]) {
      const [a, b] = p[i],
        sel = i === chosen,
        m = map.places[i]
      if (a < 0 || a > w || b < 0 || b > h || (!sel && i >= current.summary.fixed && zoom < 5)) continue
      if (sel && labels.some(([j]) => j === chosen)) continue
      if (!sel && m.population <= (zoom > 2 ? 0 : zoom > 1.3 ? 2300 : 5200)) continue
      const size = sel ? 21 : m.population >= 19000 ? 17 : 14
      const at = sel ? min(a + 8, w - 15 - m.name.length * 11) : a + 8,
        ty = sel ? min(h - 76, max(70, b - 12)) : b + 5
      if (label(m.name, at, ty, size, sel ? '#ffda88' : '#fff3de', sel))
        labels.push([i, at, ty, ctx.measureText(m.name).width])
    }
    ctx.font = 'italic 15px Serif'
    ctx.fillStyle = '#a5d6d484'
    for (const [t, a, b] of [
      ['Meer der Sieben Winde', 69, 1677],
      ['Perlenmeer', 1780, 2230],
      ['Bernsteinbucht', 682, 620],
    ])
      ctx.fillText(t, ...pos({ x: a, z: b }))
  }
  function zoomTo(k, cx = w / 2, cy = h / 2) {
    const m = max(0.7, min(22, zoom * k))
    x += ((cx - w / 2) / s) * (1 - zoom / m)
    y += ((cy - h / 2) / s) * (1 - zoom / m)
    zoom = m
    draw()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoomTo(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY)
  }
  canvas.onpointerdown = (e) => {
    drag = [e.offsetX, e.offsetY, x, y]
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (drag) {
      x = drag[2] + (drag[0] - e.offsetX) / s
      y = drag[3] + (drag[1] - e.offsetY) / s
      draw()
    }
  }
  canvas.onpointercancel = () => (drag = null)
  canvas.onpointerup = (e) => {
    const a = e.offsetX,
      b = e.offsetY,
      click = drag && hypot(drag[0] - a, drag[1] - b) < 6
    drag = null
    if (!click || !map) return
    let best = 14,
      idx = labels.find(([, u, v, l]) => a > u && a < u + l && b >= v - 14 && b <= v + 4)?.[0]
    if (idx === undefined)
      map.places.forEach((m, i) => {
        if (i >= current.summary.fixed && zoom < 2.8) return
        const [u, v] = pos(m),
          d = hypot(a - u, b - v)
        if (d < best) {
          best = d
          idx = i
        }
      })
    if (idx !== undefined) select(map.places[idx].id, false)
  }
  const fit = () => {
    x = 1050
    y = 1570
    zoom = 1
    draw()
  }
  document.querySelector('#fit').onclick = fit
  document.querySelector('#plus').onclick = () => zoomTo(1.6)
  document.querySelector('#minus').onclick = () => zoomTo(1 / 1.6)
  for (const el of document.querySelectorAll('[data-mode]'))
    el.onclick = () => {
      const mode = el.dataset.mode
      layers[mode] = !layers[mode]
      el.setAttribute('aria-pressed', String(layers[mode]))
      draw()
    }
  new ResizeObserver(draw).observe(canvas)
  return (data, center = false) => {
    if (data.map) {
      map = data.map
      map.order = map.places
        .map((_, i) => i)
        .sort((a, b) => map.places[b].population - map.places[a].population)
    }
    current = data
    if (center) {
      x = data.site.x
      y = data.site.z
      zoom = data.site.population < 400 ? 8 : 3
    }
    draw()
  }
}

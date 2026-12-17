import { economyClient } from './client.js'
import { cartography } from './cartography.js'
import { openVillage, colors, shades } from './AventuriaBabylon.ts'
import { SECTORS, GOODS, goods, jobs } from './AventuriaWorldData.ts'
const $ = (s) => document.querySelector(s)
const game = parent !== window && new URLSearchParams(location.search).has('campaign')
const origin = location.protocol === 'file:' ? '*' : location.origin
const worker = game ? null : economyClient()
let seq = 0,
  callbacks = new Map()
const offset = game ? 0 : 1
function ask(op, options = {}) {
  if (worker) return worker.request(op, options)
  return new Promise((resolve, reject) => {
    const token = ++seq
    callbacks.set(token, { resolve, reject })
    parent.postMessage(
      { type: 'continent', op, token, id: options.id, map: options.map, visit: options.visit },
      origin,
    )
  })
}
addEventListener('message', (e) => {
  if (
    e.source !== parent ||
    (origin !== '*' && e.origin !== origin) ||
    e.data?.type !== 'continent-response'
  )
    return
  const { token, result, error } = e.data,
    p = callbacks.get(token)
  if (!p) return
  callbacks.delete(token)
  if (error) p.reject(Error(error))
  else p.resolve(result)
})
const fmt = (n, d = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: d })
const money = (n) => fmt(n) + ' K'
const nameOf = (id) => locations.get(id)?.name || id
const row = (a, b) => '<div class="row"><span>' + a + '</span><b>' + b + '</b></div>'
const meter = (items, total, colors) =>
  '<div class="meter">' +
  items
    .map((v, i) => '<i style="background:' + colors[i] + ';width:' + (v * 100) / total + '%"></i>')
    .join('') +
  '</div>'
const tag = (t, c, v) =>
  '<div class="line"><i style="background:' + c + '"></i><span>' + t + '</span>' + v + '</div>'
const jump = (id) => '<button class="link" data-place="' + id + '">' + nameOf(id) + '</button>'
let active = 'tannhag',
  state,
  geo,
  locations,
  tab = 0,
  playing = false,
  busy = false,
  village,
  gfilter = '',
  pending
const draw = cartography($('#chart'), choose)
$('#controls').hidden = game
$('#return').hidden = !game
$('#return').onclick = () => parent.postMessage({ type: 'continent-exit' }, origin)
const error = (e) => {
  $('#status').textContent = e.message
  $('#status').hidden = false
  play(false)
  console.error(e)
}
function play(value) {
  playing = value
  $('#play').textContent = value ? 'Ⅱ Pause' : '▷ Start'
}
async function refresh(days = 0, center = false, reset = false) {
  if (busy) {
    if (!days) pending = { center, reset }
    return
  }
  busy = true
  for (const el of document.querySelectorAll('[data-days]')) el.disabled = true
  try {
    if (reset) {
      await ask('start', { day: 6,offset:1 })
      geo = null
    }
    const id = active
    state = await ask(days ? 'step' : 'view', { id, days, map: !geo })
    if (state.map) {
      geo = state.map
      locations = new Map(geo.places.map((p) => [p.id, p]))
    }
    if (id !== active && !state.map) return
    draw(state, center)
    if (village) {
      const v = village,
        local = await ask('active', { id })
      if (v === village) v.apply(local)
    }
    render()
    $('#status').hidden = true
  } catch (e) {
    error(e)
  } finally {
    busy = false
    for (const el of document.querySelectorAll('[data-days]')) el.disabled = false
    if (pending) {
      const p = pending
      pending = null
      refresh(0, p.center, p.reset)
    }
  }
}
function choose(id, center = true) {
  if (!locations.has(id)) return
  if (village) leave()
  active = id
  gfilter = ''
  $('#search').value = ''
  $('#options').hidden = true
  refresh(0, center)
}
async function enter() {
  play(false)
  const id = active
  try {
    const snapshot = await ask('active', { id })
    if (active !== id || village) return
    visibility(true)
    village = openVillage($('#village'), (t) => ($('#picked').textContent = t), offset)
    village.apply(snapshot)
    render()
    if (innerWidth < 701) $('#mapArea').scrollIntoView()
  } catch (e) {
    leave()
    error(e)
  }
}
let session
function explore() {
  if (session || state.site.id !== active) return
  play(false)
  if (village) leave()
  const frame = document.createElement('iframe'),
    id = active
  frame.title = state.site.name + ' · Ortsbesuch'
  frame.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:90;background:#101b1e'
  frame.src = './Siedlung.html?offset=' + offset
  session = frame
  const exit = () => {
    if (session !== frame) return
    removeEventListener('message', onVisit)
    frame.remove()
    session = null
    refresh()
  }
  async function onVisit(e) {
    if (
      e.source !== frame.contentWindow ||
      (origin !== '*' && e.origin !== origin) ||
      e.data?.type !== 'tour'
    )
      return
    const { token, visit } = e.data
    if (visit.cmd === 'exit') {
      exit()
      return
    }
    const data = { type: 'tour-result', token }
    try {
      data.result = await ask('visit', { id, visit })
    } catch (err) {
      data.error = err.message
    }
    frame.contentWindow?.postMessage(data, origin)
  }
  addEventListener('message', onVisit)
  document.body.append(frame)
  frame.focus()
}
function visibility(show) {
  for (const el of ['chart', 'key', 'zoom', 'compass', 'numbers'])
    $('#' + el).toggleAttribute('hidden', show)
  for (const el of ['village', 'picked', 'back']) $('#' + el).hidden = !show
}
function leave() {
  village?.dispose()
  village = null
  visibility(false)
  draw(state)
  render()
}
$('#back').onclick = leave
function render() {
  const s = state.site,
    n = state.summary,
    d = state
  $('#day').textContent = 'Tag ' + fmt(n.day + offset)
  $('#numbers').innerHTML = [
    [n.settlements, 'Siedlungen'],
    [n.population, 'Einwohner'],
    [n.inTransit, 'Unterwegs'],
    [n.raids, 'Überfälle'],
  ]
    .map(([v, k]) => '<div><b>' + fmt(v) + '</b><span>' + k + '</span></div>')
    .join('')
  $('#heading').innerHTML =
    '<div class="over">' +
    s.region.name +
    ' · ' +
    s.kind +
    '</div><h2>' +
    s.name +
    '</h2><div class="bar" id="stats"><span>' +
    fmt(s.population) +
    ' Einwohner</span><span class="tag">' +
    fmt(d.coverage * 100, 1) +
    ' % Nahrung</span></div>'
  const body = $('#body'),
    scroll = $('aside').scrollTop
  $('#tabs')
    .querySelectorAll('button')
    .forEach((el, k) => el.classList.toggle('on', k === tab))
  const details = [...body.querySelectorAll('details[open]')].map((e) => e.dataset.index)
  if (tab === 0) {
    const area = d.land.reduce((n, f) => n + f.hectares, 0)
    const near = d.neighbors
      .map((r) => geo.places[r.to])
      .find((p) => p.id !== s.id && p.population <= 160)
    body.innerHTML =
      '<small>' +
      s.region.climate +
      ' · ' +
      s.region.terrain +
      ' · ' +
      fmt(s.region.density, 1) +
      ' EW/Meile²</small>' +
      '<button id="explore" style="width:100%;margin-top:15px;background:#edd39b;color:#172222;font-size:17px">Ort betreten  →</button>' +
      (s.kind !== 'Stadt'
        ? '<button id="sceneButton">' +
          (village ? 'Felder und Dorfkern wechseln' : '3D-Ortsplan öffnen  ↗') +
          '</button>'
        : near
          ? '<p class="hint">Dorf im Umland · ' + jump(near.id) + '</p>'
          : '') +
      '<h3>Umland · ' +
      fmt(area, 2) +
      ' ha</h3>' +
      meter(
        d.land.map((f) => f.hectares),
        area,
        colors,
      ) +
      d.land
        .map((f, k) =>
          tag(
            f.kind,
            colors[k],
            f.hectares
              ? fmt(f.hectares, 2) + ' ha' + (f.shafts ? ' · ' + f.shafts + ' Stollen' : '')
              : 'Import',
          ),
        )
        .join('') +
      '<h3>Haushalt</h3>' +
      row('Ortskasse', money(d.treasury)) +
      row('Private Rücklagen', money(d.households)) +
      row('Gezahlte Tageslöhne', money(d.paid)) +
      '<h3>Typische Ausfuhr</h3>' +
      s.exports.map((g) => GOODS[g][0]).join(' · ') +
      '<p class="hint">' +
      s.source +
      ' · ' +
      fmt(s.x) +
      ' O / ' +
      fmt(s.z) +
      ' S' +
      (s.parent ? ' · ' + jump(s.parent) : '') +
      '</p>'
    $('#explore').onclick = explore
    if ($('#sceneButton')) $('#sceneButton').onclick = () => (village ? village.toggle() : enter())
  } else if (tab === 1) {
    const counts = SECTORS.map((_, k) =>
      jobs.reduce((a, j, i) => a + (j.sector === k + 1 ? d.people.counts[i] : 0), 0),
    )
    const entries = (m) =>
      Object.entries(m)
        .map(([g, q]) => fmt(q, 4) + ' ' + GOODS[g][1] + ' ' + GOODS[g][0])
        .join(' · ') || 'Naturertrag'
    body.innerHTML =
      '<p>' +
      fmt(d.people.adult) +
      ' Berufstätige · ' +
      fmt(d.people.children) +
      ' Kinder</p>' +
      meter(counts, d.people.adult, shades) +
      SECTORS.map(
        (sector, k) =>
          '<h3 style="color:' +
          shades[k] +
          '">' +
          sector +
          ' · ' +
          fmt(counts[k]) +
          '</h3>' +
          jobs
            .map((j, i) =>
              j.sector !== k + 1
                ? ''
                : '<details data-index="' +
                  i +
                  '" ' +
                  (details.includes('' + i) ? 'open' : '') +
                  '><summary><b>' +
                  fmt(d.people.counts[i]) +
                  '</b>' +
                  j.name +
                  '</summary><p class="hint">' +
                  j.start +
                  ' bis ' +
                  j.end +
                  ' Uhr · ' +
                  money(j.wage) +
                  ' pro Schicht · ' +
                  fmt(d.shifts[i], 1) +
                  ' geleistete Schichten</p><p class="hint">' +
                  entries(j.input) +
                  '<br>→ ' +
                  entries(j.output) +
                  '</p></details>',
            )
            .join(''),
      ).join('')
  } else if (tab === 2) {
    const focus = document.activeElement?.id === 'filter'
    body.innerHTML =
      '<input id="filter" style="width:100%" placeholder="Ware filtern …" aria-label="Ware filtern"><p class="hint">Bestand · Preis je Einheit in Kreuzern</p><div id="inventory"></div>'
    const el = $('#filter')
    el.value = gfilter
    const filter = () => {
      $('#inventory').innerHTML =
        goods
          .map((g, i) =>
            !lower(GOODS[g][0]).includes(lower(gfilter))
              ? ''
              : row(
                  GOODS[g][0] +
                    '<small>' +
                    fmt(d.prices[i], 2) +
                    ' K / ' +
                    GOODS[g][1] +
                    ' · Ziel ' +
                    fmt(d.target[i], 1) +
                    '</small>',
                  fmt(d.stock[i], 2) + ' ' + GOODS[g][1],
                ),
          )
          .join('') || 'Keine Treffer'
    }
    el.oninput = () => {
      gfilter = el.value
      filter()
    }
    filter()
    if (focus) el.focus({ preventScroll: true })
  } else {
    const leg = (r) => geo.places[geo.places[r.from].id === s.id ? r.to : r.from].id
    body.innerHTML =
      '<h3>Fracht · ' +
      d.shipments.length +
      '</h3>' +
      (d.shipments
        .sort((a, b) => a.due - b.due)
        .map((c) =>
          row(
            (c.to === s.id ? 'Von ' + jump(c.from) : 'Nach ' + jump(c.to)) +
              '<small>' +
              fmt(c.units) +
              ' ' +
              GOODS[c.good][1] +
              ' ' +
              GOODS[c.good][0] +
              ' · ' +
              money(c.payment) +
              '</small>',
            'Tag ' + (c.due + offset),
          ),
        )
        .join('') || '<small>Keine offenen Lieferungen.</small>') +
      '<h3>Verbindungen</h3>' +
      d.neighbors
        .map((r) => row(jump(leg(r)) + '<small>' + r.name + '</small>', fmt(r.distance) + ' Meilen'))
        .join('') +
      '<h3>Letzte Meldungen · Kontinent</h3>' +
      d.events
        .slice(0, 10)
        .map((e) =>
          row(
            e.kind +
              ' · ' +
              GOODS[e.good][0] +
              '<small>' +
              nameOf(e.from) +
              ' → ' +
              nameOf(e.to) +
              '</small>',
            'Tag ' + (e.day + 1),
          ),
        )
        .join('')
  }
  $('aside').scrollTop = scroll
}
$('#body').onclick = (e) => {
  const id = e.target.closest('[data-place]')?.dataset.place
  if (id) choose(id)
}
$('#tabs')
  .querySelectorAll('button')
  .forEach(
    (el, i) =>
      (el.onclick = () => {
        tab = i
        render()
      }),
  )
const lower = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f’']/g, '')
const search = $('#search'),
  options = $('#options')
function suggest() {
  if (!geo) return
  const q = lower(search.value.trim())
  const found = geo.places
    .filter((p) => lower(p.name).includes(q))
    .sort((a, b) => Number(lower(b.name).startsWith(q)) - Number(lower(a.name).startsWith(q)))
    .slice(0, 8)
  options.innerHTML =
    found
      .map(
        (p) =>
          '<button data-place="' + p.id + '">' + p.name + '<small>' + p.region + '</small></button>',
      )
      .join('') || '<p class="hint">Kein Ort gefunden.</p>'
  options.hidden = false
}
search.onfocus = search.oninput = suggest
options.onclick = (e) => {
  const id = e.target.closest('button')?.dataset.place
  if (id) choose(id)
}
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#finder')) options.hidden = true
})
search.onkeydown = (e) => {
  if (e.key === 'Enter') options.querySelector('button')?.click()
}
addEventListener('keydown', (e) => {
  if (session) return
  if (e.key === 'Escape') {
    if (!options.hidden) options.hidden = true
    else if (village) leave()
    else if (game) $('#return').click()
  }
})
$('#play').onclick = () => play(!playing)
for (const el of document.querySelectorAll('[data-days]'))
  el.onclick = () => {
    play(false)
    refresh(+el.dataset.days)
  }
$('#reset').onclick = () => {
  play(false)
  refresh(0, false, true)
}
setInterval(() => {
  if (playing && !busy && !document.hidden) refresh(1)
}, 950)
if (!game)
  worker
    .request('start', { day: 6,offset:1 })
    .then(async () => {
      const requested = new URLSearchParams(location.search).get('ort')
      await refresh()
      if (requested && locations.has(requested)) {
        if (requested !== active) {
          active = requested
          await refresh(0, true)
        }
        explore()
      }
    })
    .catch(error)
else refresh()

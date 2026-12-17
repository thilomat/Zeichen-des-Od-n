import { DestructionEngine } from './DestructionEngine.js'
import { ClimateAndHazardEngine } from './ClimateAndHazardEngine.js'
import {
  Engine,
  Scene,
  FreeCamera,
  V,
  C,
  HighlightLayer,
  createSurfaces,
  stream,
  library,
  modulesFor,
  walker,
  atmosphere,
} from './kit.js'
import { connect } from './held.js'
import { Households, relative } from './people.js'
import { citizens } from './cast.js'
import { arrivals } from './freight.js'
import { landscape } from './terrain.js'
import { GOODS, goods } from '../AventuriaWorldData.ts'
import { footfall } from './footsteps.js'
import { weather, calendar } from './witterung.js'
import { chimneySmoke } from './rauch.js'
import { buildingStyle } from './bauweise.js'
const $ = (q) => document.querySelector(q),
  canvas = $('#world'),
  veil = $('#veil'),
  dialog = $('#dialog')
const { PI, sin, min, max, abs, hypot, floor } = Math
const clip = (t, a, b) => min(b, max(a, t))
const offset = Number(new URLSearchParams(location.search).get('offset')) || 0
const address = location.protocol === 'file:' ? '*' : location.origin
const pending = new Map()
let seq = 0
addEventListener('message', (e) => {
  if (e.source !== parent || (address !== '*' && e.origin !== address) || e.data?.type !== 'tour-result')
    return
  const { result, error, token } = e.data,
    p = pending.get(token)
  if (!p) return
  pending.delete(token)
  if (error) p.reject(Error(error))
  else p.resolve(result)
})
function request(visit) {
  return new Promise((resolve, reject) => {
    const token = ++seq
    pending.set(token, { resolve, reject })
    parent.postMessage({ type: 'tour', token, visit }, address)
  })
}
function leave() {
  document.exitPointerLock?.()
  parent.postMessage({ type: 'tour', visit: { cmd: 'exit' } }, address)
}
$('#escape').onclick = leave
const pad = (x) => ('0' + floor(x)).slice(-2)
const clock = (t) => pad(t / 60) + '∶' + pad(t % 60)
const fmt = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 2 })
// Writes only when the text changes. The HUD is refreshed every frame, the DOM is not.
const shown = new WeakMap()
function text(el, value) {
  if (shown.get(el) === value) return
  shown.set(el, value)
  el.textContent = value
}
// Graphics level: auto (device decides), hoch or schnell. Stored per browser,
// for tests also as ?grafik= on the map page.
const QUALITY = 'aventurien.grafik'
const levels = { auto: 'Automatisch', hoch: 'Hoch', schnell: 'Schnell' }
function quality() {
  try {
    const forced = new URLSearchParams(parent.location.search).get('grafik')
    if (levels[forced]) return forced
  } catch {}
  try {
    const stored = localStorage.getItem(QUALITY)
    if (levels[stored]) return stored
  } catch {}
  return 'auto'
}
// Building style for previews: ?bauweise=bornland on the map page builds any place that way.
function forcedStyle() {
  try {
    return new URLSearchParams(parent.location.search).get('bauweise') || ''
  } catch {
    return ''
  }
}
// Season and wetness for tests and previews: ?jahreszeit=herbst&naesse=0.9 on the map page.
function forcedWeather() {
  try {
    const q = new URLSearchParams(parent.location.search),
      out = {}
    if (q.get('jahreszeit')) out.jahreszeit = q.get('jahreszeit')
    if (q.has('naesse')) out['nässe'] = Number(q.get('naesse'))
    return out
  } catch {
    return {}
  }
}
let toastTimer
function toast(text, ms = 3500) {
  clearTimeout(toastTimer)
  $('#note').textContent = text
  $('#note').hidden = false
  toastTimer = setTimeout(() => ($('#note').hidden = true), ms)
}
function audio() {
  let ctx,
    step = 0,
    muted = false
  const buffers = {}
  return {
    enable() {
      if (muted) return
      if (!ctx && window.AudioContext) ctx = new AudioContext()
      if (ctx?.state === 'suspended') ctx.resume().catch(() => {})
    },
    toggle() {
      muted = !muted
      return muted
    },
    get context() {
      return ctx
    },
    get muted() {
      return muted
    },
    step(surface) {
      if (!ctx || muted) return
      const i = surface + (step++ % 8)
      if (!buffers[i]) {
        const data = footfall(ctx.sampleRate, surface === 'oak', step % 8)
        const buf = ctx.createBuffer(1, data.length, ctx.sampleRate)
        buf.copyToChannel(data, 0)
        buffers[i] = buf
      }
      const b = ctx.createBufferSource(),
        g = ctx.createGain()
      g.gain.value = 0.18
      b.buffer = buffers[i]
      b.connect(g)
      g.connect(ctx.destination)
      b.start()
    },
  }
}
async function start() {
  if (parent === window) {
    location.replace('./Aventurien.html')
    return
  }
  let { state, hero, day } = await request({ cmd: 'enter' })
  const site = state.site
  const style = buildingStyle(site, forcedStyle())
  const climate = weather(day + offset, forcedWeather(), style.climate)
  $('#town').textContent = $('#title').textContent = site.name
  $('#region').textContent = site.region.name + ' · ' + site.kind
  const engine = new Engine(canvas, false, {
    alpha: false,
    stencil: true,
    powerPreference: 'high-performance',
  })
  if (engine.webGLVersion < 2) throw Error('Diese Ansicht benötigt WebGL 2.')
  const level = quality()
  const weak =
    /swiftshader|llvmpipe/i.test(engine.getGlInfo()?.renderer || '') ||
    navigator.hardwareConcurrency <= 4 ||
    matchMedia('(pointer:coarse)').matches
  const fast = level === 'schnell' || (level === 'auto' && weak)
  const scene = new Scene(engine)
  scene.collisionsEnabled = true
  scene.useRightHandedSystem = true
  scene.skipPointerMovePicking = true
  scene.gravity = new V(0, -9.81, 0)
  const camera = new FreeCamera('Ego', new V(4.1, 1.58, 2), scene)
  camera.inputs.clear()
  camera.minZ = 0.036
  camera.maxZ = 175
  const resize = () => {
    const area = innerWidth * innerHeight
    engine.setHardwareScalingLevel(
      1 / min(devicePixelRatio, 1.7, Math.sqrt((fast ? 580000 : 2250000) / area)),
    )
    engine.resize()
    camera.fov = innerWidth < innerHeight ? 1.38 : 1.074
  }
  resize()
  addEventListener('resize', resize)
  const light = atmosphere(scene, camera, fast, climate)
  const halo = new HighlightLayer('Interaktion', scene, {
    blurHorizontalSize: 0.56,
    blurVerticalSize: 0.56,
    mainTextureRatio: 0.5,
  })
  const surfaces = createSurfaces(scene, fast)
  const people = new Households(state, __KIT__.sockets, style.plan)
  const kit = await library(
    scene,
    { parts: modulesFor(__KIT__.models, style.plan).map((kind) => ({ kind })) },
    surfaces,
    (f) => {
      $('progress').value = 5 + 64 * f
      $('#loading').textContent =
        (style.plan === 'kate' ? 'Blockhäuser' : 'Fachwerk') +
        ' und Einrichtung · ' +
        Math.round(100 * f) +
        ' %'
    },
    climate,
  )
  const opened = new Set(state.opened)
  const blocks = stream(scene, kit, light, people, opened)
  const land = landscape(scene, surfaces, light, kit, state, people, fast, climate, style)
  const smoke = chimneySmoke(scene, people, kit, climate, fast)
  const move = walker(scene, camera, blocks.local, land.walkHeight, land.limit)
  const freight = arrivals(scene, kit, light, land.relief)
  const sound = audio()
  $('progress').value = 73
  $('#loading').textContent =
    fmt(site.population) + ' Bewohner · ' + fmt(people.homes.length) + ' Häuser'
  const cast = await citizens(scene, people, light.shadow, surfaces, land.relief, fast)
  move.reset(2.46, -2.94, -0.042, 0.615, 0.135)
  let target = null,
    elapsed = 0,
    seconds = 0,
    waiting = false,
    speed = 1,
    busy = false,
    reset = true,
    closing = false
  const now = () => (hero.minute + elapsed) % 1440
  const key = move.keys
  function aim(actor) {
    if (actor?.taken) actor = null
    if (target !== actor) {
      for (const m of target?.meshes || []) if (!m.isDisposed()) halo.removeMesh(m)
      target = actor
      for (const m of actor?.meshes || []) halo.addMesh(m, new C(0.96, 0.565, 0.103))
    }
    $('#action').hidden = !actor || !dialog.hidden
    if (!actor) return
    const p = actor.person
    $('#action span').textContent = p
      ? p.name + (p.trade && p.clip === 'Work' ? ' · Handeln' : ' ansprechen')
      : actor.kind === 'Pferd'
        ? 'Falk · Aufsteigen'
        : actor.kind === 'Wegelagerer'
          ? 'Wegelagerer · Überreden'
          : actor.kind === 'Fechtplatz'
            ? 'Waffenmeister · Üben'
            : actor.kind === 'DoorLeaf'
              ? actor.to
                ? 'Tür schließen'
                : 'Tür öffnen'
              : actor.kind === 'Fracht'
                ? actor.title
                : actor.lid
                  ? 'Truhe öffnen'
                  : 'Münzbeutel nehmen'
  }
  function scan() {
    const ray = camera.getForwardRay(3.35)
    if (document.body.classList.contains('follow')) {
      ray.origin.copyFrom(move.pos)
      ray.origin.y += actions.duck ? 1.08 : 1.603
      ray.direction.set(
        sin(move.yaw) * Math.cos(move.pitch),
        sin(move.pitch),
        -Math.cos(move.yaw) * Math.cos(move.pitch),
      )
    }
    const hit = scene.pickWithRay(ray, (m) => m.isEnabled() && !!m.metadata?.ray, false)
    let candidate = hit?.pickedMesh?.metadata?.target
    if (actions.bout > 0 && candidate?.kind === 'Fechtplatz') candidate = null
    aim(actions.mounted ? null : candidate)
    if (actions.mounted && dialog.hidden && matchMedia('(pointer:coarse)').matches) {
      $('#action').hidden = false
      $('#action span').textContent = 'Falk · Absteigen'
    }
  }
  const hud = {
    clock: $('#clock span'),
    bag: $('#bag span'),
    area: $('#area'),
    room: $('#room'),
    rose: $('#rose'),
  }
  function update() {
    text(hud.clock, 'Tag ' + (day + offset) + ' · ' + clock(now()))
    text(hud.bag, fmt(hero.money) + ' K')
  }
  function redraw(data) {
    const changed = data.day !== day
    day = data.day
    if (changed) climate.day(day + offset)
    hero = data.hero
    if (data.hazards) state.hazards = data.hazards
    if (data.state) {
      state = data.state
      for (const id of state.opened) opened.add(id)
      for (let i = 0; i < people.people.length; i++) people.people[i].wallet = state.residents[i].wallet
    }
    if (changed)
      toast(
        'Tag ' +
          (day + offset) +
          ' · ' +
          state.deliveries.length +
          ' Lieferungen · ' +
          fmt(state.treasury) +
          ' K in der Ortskasse',
      )
    if (data.note) toast(data.note)
    update()
  }
  // Serialize requests, especially a purchase immediately before midnight.
  let chain = Promise.resolve()
  function transact(cmd, extra = {}) {
    const job = async () => {
      waiting = true
      const delta = elapsed
      try {
        const data = await request({ cmd, elapsed: delta, ...extra })
        elapsed = max(0, elapsed - delta)
        redraw(data)
        return data
      } finally {
        waiting = false
      }
    }
    const done = chain.then(job)
    chain = done.catch((e) => toast(e.message))
    return done
  }
  const close = () => {
    if (actions.testing) return
    dialog.classList.remove('paper')
    dialog.hidden = true
    move.stop()
    canvas.focus()
  }
  function show(html) {
    dialog.classList.remove('paper')
    document.exitPointerLock?.()
    $('#content').onclick = null
    move.stop()
    aim(null)
    $('#content').innerHTML = html
    dialog.hidden = false
  }
  $('#close').onclick = close
  dialog.onclick = (e) => {
    if (e.target === dialog) close()
  }
  const row = (a, b) => '<div class="row"><span>' + a + '</span>' + b + '</div>'
  function inventory() {
    show(
      '<span class="over">Reisegepäck · ' +
        fmt(hero.money) +
        ' K</span><h2>Handelswaren</h2><p>Diese Waren kannst du an anderen Marktständen verkaufen.</p>' +
        (goods
          .filter((g) => hero.cargo[g])
          .map((g) => row(GOODS[g][0], hero.cargo[g] + ' ' + GOODS[g][1]))
          .join('') || '<p>Deine Tasche ist leer.</p>') +
        '<span class="over">Ortsbuch · ' +
        site.name +
        '</span>' +
        row('Einwohner / Häuser', fmt(site.population) + ' / ' + fmt(people.homes.length)) +
        row('Ortskasse', fmt(state.treasury) + ' K') +
        row('Heute eingetroffen', state.deliveries.length + ' Lieferungen') +
        row(
          'Datum',
          (({ tag, monat, jahreszeit }) =>
            (monat === 'Namenlose Tage' ? tag + '. Namenloser Tag' : tag + '. ' + monat) +
            ' · ' +
            jahreszeit[0].toUpperCase() +
            jahreszeit.slice(1))(calendar(day + offset)),
        ) +
        '<p>WASD zum Gehen, Umschalt zum Laufen, Mausklick zum Umsehen. Mit E sprichst du Personen an und öffnest Türen. Auf dem Handy links laufen und rechts wischen.</p><div class="belt"><button id="mute">Schritte · ' +
        (sound.muted ? 'Aus' : 'An') +
        '</button><button id="quality">Grafik · ' +
        levels[level] +
        (level === 'auto' ? ' (' + (fast ? 'schnell' : 'hoch') + ')' : '') +
        '</button></div>',
    )
    if (actions.mounted) {
      const bag = document.createElement('button')
      bag.textContent = 'Satteltaschen'
      bag.onclick = role.bags
      $('#content').prepend(bag)
    }
    $('#mute').onclick = () => {
      sound.toggle()
      inventory()
    }
    $('#quality').onclick = async () => {
      if (busy || closing) return
      const order = Object.keys(levels),
        next = order[(order.indexOf(level) + 1) % order.length]
      busy = closing = true
      try {
        await transact('clock')
        try {
          localStorage.setItem(QUALITY, next)
        } catch {}
        location.reload()
      } catch (e) {
        busy = closing = false
        toast(e.message)
      }
    }
  }
  function hours() {
    show(
      '<span class="over">Tag ' +
        (day + offset) +
        ' · ' +
        clock(now()) +
        ' Uhr</span><h2>Zeit verstreichen lassen</h2><p>Beim Warten läuft die Wirtschaft weiter. Die nächste Tagesabrechnung erfolgt um Mitternacht.</p>' +
        '<div class="belt">' +
        [
          [427, 'Aufstehen'],
          [568, 'Markt'],
          [1118, 'Abendessen'],
          [1304, 'Treppenaufgang'],
          [1340, 'Nachtruhe'],
        ]
          .map(
            ([m, label]) => '<button data-minute="' + m + '">' + label + ' · ' + clock(m) + '</button>',
          )
          .join('') +
        '</div><div class="over">Zeitfluss</div><div class="belt">' +
        [0, 1, 6, 24]
          .map(
            (s) =>
              '<button class="' +
              (speed === s ? 'primary' : '') +
              '" data-speed="' +
              s +
              '">' +
              (s ? s + '×' : 'Pause') +
              '</button>',
          )
          .join('') +
        '</div>',
    )
    for (const el of dialog.querySelectorAll('[data-speed]'))
      el.onclick = () => {
        speed = +el.dataset.speed
        close()
      }
    for (const el of dialog.querySelectorAll('[data-minute]'))
      el.onclick = async () => {
        if (busy) return
        busy = true
        try {
          await chain
          const skip = (+el.dataset.minute - now() + 1440) % 1440
          if (elapsed + skip > 1440) await transact('clock')
          elapsed += skip
          await transact('clock')
          reset = true
          close()
        } finally {
          busy = false
        }
      }
  }
  function trade(p) {
    const choices =
      p.job === 'weave'
        ? ['cloth', 'wool', 'rope']
        : [
            'bread',
            'beer',
            'cloth',
            'wool',
            'rope',
            'herbs',
            'provisions',
            'milk',
            'tools',
            'fruit',
            'meat',
            'timber',
          ]
    const offer = [...new Set(choices.concat(p.job === 'weave' ? [] : Object.keys(hero.cargo)))].filter(
      (g) => GOODS[g],
    )
    show(
      '<span class="over">' +
        p.profession.name +
        ' · ' +
        fmt(hero.money) +
        ' K</span><h2>' +
        p.name +
        '</h2><p>Je Einheit in Kreuzern · Bestand in ' +
        site.name +
        '</p><div id="shopTools" class="belt"></div>' +
        offer
          .map((g) => {
            const { price, info } = role.quote(p, g),
              bid = Math.max(1, floor(state.prices[g] * 0.68)),
              q = floor(state.stock[g]),
              owned = (hero.cargo[g] || 0) - role.reserved(g)
            return row(
              GOODS[g][0] +
                '<small>' +
                fmt(q) +
                ' ' +
                GOODS[g][1] +
                ' · dabei ' +
                owned +
                info +
                '</small>',
              '<button data-buy="' +
                g +
                '" ' +
                (q < 1 || price > hero.money ? 'disabled' : '') +
                '>Kauf ' +
                price +
                '</button><button data-sell="' +
                g +
                '" ' +
                (!owned || state.treasury < bid ? 'disabled' : '') +
                '>Verkauf ' +
                bid +
                '</button>',
            )
          })
          .join(''),
    )
    $('#content').onclick = async (e) => {
      const { buy, sell } = e.target.dataset
      if (!(buy || sell) || busy || actions.testing) return
      busy = true
      try {
        await transact(buy ? 'buy' : 'sell', {
          person: p.id,
          good: buy || sell,
          edition: role.rules.edition,
          wet: actions.wet,
          discount: role.quote(p, buy || sell).discount,
        })
        if (!dialog.hidden && $('#content').querySelector('[data-buy]')) trade(p)
      } finally {
        busy = false
      }
    }
    role.shop(p)
  }
  let sayTimer
  function talk(p) {
    const phrase = p.bucket
      ? 'Feuer! Hilf uns am Brunnen!'
      : p.activity === 'Wiederaufbau'
        ? 'Ich muss das hier erst wieder aufbauen.'
        : p.activity === 'Arbeit ruht'
          ? 'Ich kann gerade nicht arbeiten.'
          : p.activity?.includes('Hochwasser')
            ? 'Ins Trockene, schnell!'
            : p.clip === 'Sleep'
              ? 'Zzz …'
              : p.clip === 'Sit'
                ? 'Setz dich zu uns, solange die Suppe heiß ist.'
                : p.child
                  ? p.friends.length
                    ? 'Ich spiele mit ' +
                      p.friends[0].name +
                      '. ' +
                      (p.group.it === p ? 'Jetzt bin ich dran!' : 'Wir spielen Fangen.')
                    : 'Ich sammle bunte Steine am Weg.'
                  : p.clip === 'Walk'
                    ? 'Ich bin unterwegs. Wir reden später.'
                    : p.clip === 'Work'
                      ? {
                          herb: 'Ich binde die Minze, bevor die Sonne ihr den Duft nimmt.',
                          join: 'Der Stuhl hier ist aus einem Ast der alten Eiche.',
                          field: 'Der Wind steht gut für die Ernte.',
                          herder: 'Das Gatter muss nachher wieder zu sein.',
                        }[p.job] || 'Meine Schicht endet um ' + p.profession.end + ' Uhr.'
                      : 'Sei gegrüßt in ' + site.name + '!'
    $('#say').textContent = p.name + ' · ' + phrase
    $('#say').hidden = false
    clearTimeout(sayTimer)
    sayTimer = setTimeout(() => ($('#say').hidden = true), 4500)
  }
  async function use() {
    if (
      !dialog.hidden ||
      busy ||
      closing ||
      actions.busy ||
      actions.testing ||
      actions.down ||
      actions.climbing
    )
      return
    if (actions.mounted) {
      actions.toggleRide()
      return
    }
    scan()
    const a = target
    if (!a) {
      toast('Blicke auf eine Person, eine Tür oder eine Truhe.')
      return
    }
    if (a.kind === 'Pferd') {
      actions.toggleRide()
      return
    }
    if (a.kind === 'Wegelagerer') {
      await actions.persuade()
      return
    }
    if (a.kind === 'Fechtplatz') {
      toast('Übung · H wechselt die Waffe · links angreifen · rechts parieren · G ringen · F zaubern')
      actions.third = true
      return
    }
    if (a.person?.delivery) {
      toast(a.person.consignment.note)
      return
    }
    if (a.person) {
      if (a.person.trade && a.person.clip === 'Work') trade(a.person)
      else if (a.person.job && !a.person.child && a.person.clip !== 'Sleep') role.lessons(a.person)
      else talk(a.person)
      return
    }
    if (a.kind === 'Fracht') {
      toast(a.note)
      return
    }
    if (a.kind === 'DoorLeaf') {
      a.auto = false
      a.to = 1 - a.to
      blocks.doors.set(a.token, a.to)
      return
    }
    busy = true
    try {
      if (a.lid && !(await actions.test('Schlösserknacken')).success) return
      const reply = await transact('loot', { person: a.owner.id, box: a.boxType })
      if (!reply.receipt) return
      aim(null)
      a.taken = true
      a.box.setEnabled(false)
      if (a.lid) a.to = 1
      else a.root.setEnabled(false)
    } finally {
      busy = false
    }
  }
  const role = await connect(
    {
      scene,
      camera,
      move,
      shadow: light.shadow,
      finish: surfaces.apply,
      weather: climate.state,
      relief: land.relief,
      guards: () => people.near,
      message: toast,
    },
    { read: () => ({ hero, state, day }), show, close, transact, offset, trade, inventory, talk },
  )
  const { actions } = role
  const destruction = await DestructionEngine.create({
    scene,
    camera,
    move,
    land,
    light,
    kit,
    people,
    blocks,
    cast,
    freight,
    sound,
    climate,
    actions,
    style,
    fast,
    forced: forcedWeather(),
    read: () => ({ hero, state, day }),
    transact,
    message: toast,
  })
  const hazards = new ClimateAndHazardEngine(destruction)
  const forecastButton = $('#forecast')
  const modes = {
    auto: 'Kalender',
    sun: 'Sonne',
    rain: 'Regen',
    storm: 'Gewitter',
    winter: 'Firun',
    thaw: 'Tauwetter',
    harvest: 'Travia',
    flood: 'Sturmflut',
  }
  function weatherPanel() {
    if (!dialog.hidden || closing || actions.testing) return
    const a = state.hazards,
      c = calendar(day + offset)
    show(
      '<span class="over">' +
        site.name +
        ' · ' +
        c.tag +
        '. ' +
        c.monat +
        '</span><h2>Wetter &amp; Ortslage</h2>' +
        row(
          'Brände / zerstörte Teile',
          a.damage.filter((v) => v.fire).length + ' / ' + a.damage.filter((v) => !v.hp).length,
        ) +
        row('Weizen / Gerste', fmt(state.stock.wheat) + ' / ' + fmt(state.stock.barley) + ' kg') +
        row('Hochwasserschäden', fmt(a.lost) + ' kg') +
        row('Offenes Bußgeld', fmt(a.fine) + ' K') +
        '<p>Wetter für diesen Ort wählen. Schäden und Kosten bleiben auch nach der Rückkehr zum Kalender bestehen.</p>' +
        '<div class="events">' +
        Object.entries(modes)
          .map(
            ([m, title]) =>
              '<button data-mode="' +
              m +
              '" class="' +
              (a.mode === m ? 'primary' : '') +
              '">' +
              title +
              '</button>',
          )
          .join('') +
        '</div>' +
        '<p>Mit der Maus zielen. Am Brunnen Wasser holen und am Brand löschen.</p><div class="events">' +
        '<button data-do="axe">X · Axt</button><button data-do="fire">B · Anzünden</button><button data-do="water">N · ' +
        (hazards.full ? 'Löschen' : 'Wasser holen') +
        '</button></div>',
    )
    $('#content').onclick = (e) => {
      const { mode, do: op } = e.target.dataset
      if (!mode && !op) return
      close()
      if (mode) destruction.post({ op: 'weather', mode })
      if (op === 'water') hazards.water()
      if (op === 'axe' || op === 'fire') destruction.attack(op === 'fire', true)
    }
  }
  forecastButton.onclick = weatherPanel
  $('#atlas').onclick = async () => {
    if (closing || actions.testing || actions.busy) return
    role.save()
    closing = true
    move.stop()
    try {
      await destruction.drain()
      await transact('clock')
      leave()
    } catch (e) {
      closing = false
      toast(e.message)
    }
  }
  $('#touchActions').onclick = (e) => {
    const op = e.target.dataset.key
    if (!op || !dialog.hidden || actions.testing) return
    if (op === 'attack' && destruction.attack()) return
    if (op === 'attack' || op === 'block' || op === 'strong')
      actions.attack(op === 'strong', op === 'block')
    else if (op === 'sneak') actions.touchSneak = !actions.touchSneak
    else actions.key(op).catch((e) => toast(e.message))
  }
  $('#action').onclick = $('#tap').onclick = use
  $('#bag').onclick = inventory
  $('#clock').onclick = hours
  addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Control')) e.preventDefault()
    if (e.repeat || !veil.hidden || actions.testing) return
    if (e.code === 'Escape') {
      if (!dialog.hidden) close()
      else role.options()
      return
    }
    if (!dialog.hidden) return
    if (e.code === 'KeyM') weatherPanel()
    else if (e.code === 'KeyB' || e.code === 'KeyX') destruction.attack(e.code === 'KeyB', true)
    else if (e.code === 'KeyN') hazards.water()
    else if (e.code === 'KeyC') role.sheet()
    else if (e.code === 'KeyP' && !actions.busy) role.pick(target).catch((e) => toast(e.message))
    else if (['KeyH', 'KeyJ', 'KeyG', 'KeyK', 'KeyV', 'KeyF', 'Space'].includes(e.code))
      actions.key(e.code).catch((e) => toast(e.message))
    else if (e.code === 'KeyE') use()
    else if (e.code === 'KeyT') hours()
    else if (e.code === 'KeyI') inventory()
    else key.add(e.code)
  })
  addEventListener('keyup', (e) => key.delete(e.code))
  addEventListener('blur', move.stop)
  addEventListener('pointerdown', sound.enable, true)
  let startX, startY, drag
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    if (actions.testing || !dialog.hidden) return
    if (e.pointerType === 'mouse' && (document.pointerLockElement === canvas || e.button === 2)) {
      if (!e.shiftKey && e.button === 0 && destruction.attack()) return
      actions.attack(e.shiftKey, e.button === 2)
      return
    }
    canvas.focus()
    drag = e.pointerId
    startX = e.clientX
    startY = e.clientY
    if (e.pointerType === 'mouse' && canvas.requestPointerLock && !document.pointerLockElement) {
      try {
        canvas.requestPointerLock()?.catch(() => {})
      } catch {}
    } else canvas.setPointerCapture(e.pointerId)
  }
  addEventListener('pointermove', (e) => {
    if (!dialog.hidden) return
    if (document.pointerLockElement === canvas) move.look(e.movementX, e.movementY)
    else if (drag === e.pointerId) {
      const scale = e.pointerType === 'mouse' ? 1 : 1.7
      move.look((e.clientX - startX) * scale, (e.clientY - startY) * scale)
      startX = e.clientX
      startY = e.clientY
    }
  })
  canvas.onpointerup = canvas.onpointercancel = () => {
    drag = null
  }
  const stick = $('#stick')
  function joystick(e) {
    if (!stick.hasPointerCapture(e.pointerId)) return
    const r = stick.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2
    const scale = max(r.width * 0.29, hypot(x, y))
    move.joy(x / scale, -y / scale)
    $('#stick b').style.transform = 'translate(' + (x / scale) * 28 + 'px,' + (y / scale) * 28 + 'px)'
  }
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId)
    joystick(e)
  }
  stick.onpointermove = joystick
  stick.onlostpointercapture = () => {
    move.joy(0, 0)
    $('#stick b').style.transform = ''
  }
  let lastScan = -1
  function tick(dt) {
    seconds += dt
    const active = dialog.hidden && !closing && !actions.testing
    const canMove =
      destruction.hitstop <= 0 && active && !busy && !closing && !waiting && !actions.testing
    if (canMove) {
      elapsed += dt * speed
      if (elapsed >= 5 || hero.minute + elapsed >= 1440) transact('clock').catch(() => {})
    }
    if (seconds > 14) $('#startRules').hidden = true
    actions.update(dialog.hidden && !actions.testing ? dt : 0, sound.step, canMove)
    const t = now(),
      x = move.pos.x,
      n = -move.pos.z
    const night = clip(0.5 - sin(((t - 389) * PI) / 720) * 2.65, 0, 1)
    blocks.update(x, n, fast, move.yaw)
    const house = blocks.local(x, n),
      floorUp = move.pos.y > 1.61
    const r = house && relative(house, x, n)
    climate.time(night, t, seconds)
    hazards.weather(active ? dt : 0, day + offset)
    land.stream(x, n)
    land.update(night, t, seconds)
    smoke.update(seconds, t, x, n, night, reset)
    people.advance(t, dialog.hidden ? dt * speed : 0, x, n, reset)
    reset = false

    blocks.animate(dt, night, house)
    freight.run(state, t, x, n, climate.state)
    destruction.tick(active ? dt : 0)
    hazards.tick(active ? dt : 0, t)
    const w = climate.state
    text(
      forecastButton,
      (w.level > 0.08
        ? 'Hochwasser'
        : w.frozen
          ? 'Frost'
          : w.storm
            ? 'Gewitter'
            : hazards.conditions.rain
              ? 'Regen'
              : 'Wetter') + (hazards.active.length ? ' · 🔥 ' + hazards.active.length : ''),
    )
    cast.update(x, n, house, freight.pool)
    hazards.people.dress()
    light.illuminate(seconds, blocks.lamps, move.pos, night, t, !!house)
    // The view ray needs no 60 Hz. Twelve checks per second feel the same.
    if (dialog.hidden && (seconds - lastScan > 0.083 || !dt)) {
      lastScan = seconds
      scan()
    }
    update()
    const parcel = land.plotAt(x, n)
    const rural =
      abs(x) > abs(state.plots[0].workerSpawn.x) - 9 || abs(n) > abs(state.plots[0].workerSpawn.x) * 1.3
    let area, room
    if (house?.style === 'kate') {
      // Eine Kate hat kein Obergeschoss: Seni im Osten, Stube mit Kücheneck und schönem Eck.
      area = 'Kate'
      room =
        r.x > 6
          ? 'Seni'
          : r.x > 2 && r.n > 5.9
            ? 'Kücheneck'
            : r.x < 3.2 && r.n < 2.6
              ? 'Schönes Eck'
              : 'Stube von ' + house.people[0].name
    } else if (house) {
      area = floorUp ? 'Obergeschoss' : 'Erdgeschoss'
      room =
        r.x > 8 && r.n > 2 && r.n < 6
          ? 'Treppe'
          : floorUp
            ? r.x < 4
              ? 'Schlafkammer'
              : 'Oberstube'
            : r.x < 4
              ? 'Küche'
              : 'Haus von ' + house.people[0].name
    } else if (parcel || rural) {
      area = 'Umland'
      room = parcel
        ? parcel.kind + ' · ' + fmt((parcel.width * parcel.depth) / 10000) + ' ha'
        : 'Feldweg'
    } else {
      area = site.name
      room = hypot(x, n) < 12 ? 'Marktplatz' : abs(x) < 2 ? 'Handelsweg' : 'Gassen'
    }
    text(hud.area, area)
    text(hud.room, room)
    text(
      hud.rose,
      ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'][((Math.round((move.yaw * 4) / PI) % 8) + 8) % 8],
    )
  }
  $('progress').value = 87
  $('#loading').textContent = 'Licht, Vegetation und Gassen'
  tick(0)
  scene.render()
  await scene.whenReadyAsync()
  scene.render()
  veil.hidden = true
  canvas.focus()
  if (
    ['127.0.0.1', 'localhost'].includes(location.hostname) &&
    new URLSearchParams(parent.location.search).has('pruefung')
  )
    window.pruefung = {
      destruction,
      hazards,
      role,
      actions,
      engine,
      scene,
      light,
      climate,
      style,
      smoke,
      camera,
      people,
      blocks,
      freight,
      cast,
      land,
      move,
      tick,
      use,
      transact,
      get state() {
        return state
      },
      get target() {
        return target
      },
      get hero() {
        return hero
      },
      set time(value) {
        hero.minute = value
        elapsed = 0
        speed = 0
        reset = true
        tick(0)
      },
    }
  engine.runRenderLoop(() => {
    if (document.hidden) return
    tick(min(0.12, engine.getDeltaTime() * 0.001))
    scene.render()
  })
}
start().catch((e) => {
  console.error(e)
  $('#loading').textContent = e.message
  veil.hidden = false
})

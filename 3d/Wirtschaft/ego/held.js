import {
  DSARulesEngine,
  heroDefaults,
  pain,
  talents,
  artisanBatch,
  askPrice,
} from '../DSARulesEngine.ts'
import { jobs, GOODS } from '../AventuriaWorldData.ts'
import { DSAActionController } from './DSAActionController.ts'

const $ = (q) => document.querySelector(q)
const spells = ['Ignifaxius', 'Fulminictus', 'Balsam', 'Axxeleratus']
const teachings = {
  watch: ['Ringen', 'Sinnesschärfe', 'Klettern'],
  patrol: ['Klettern', 'Verbergen', 'Reiten'],
  shop: ['Feilschen', 'Überreden'],
  trader: ['Reiten', 'Feilschen'],
  weave: ['Handwerk', 'Sinnesschärfe'],
  smith: ['Schlösserknacken', 'Handwerk'],
  stable: ['Reiten'],
  heal: ['Balsam'],
  alchemy: spells,
  hunt: ['Klettern', 'Verbergen'],
  herb: ['Balsam', 'Sinnesschärfe'],
  bard: ['Überreden', 'Taschendiebstahl'],
}
export async function connect(setup, { read, show, close, transact, offset, trade, inventory, talk }) {
  const key = 'aventurien.held.v1.' + (offset ? 'atlas' : 'kampagne')
  let memory = {}
  try {
    memory = JSON.parse(localStorage.getItem(key)) || {}
  } catch {}
  const defaults = heroDefaults()
  const rules = new DSARulesEngine(memory.edition === '5' ? '5' : '4.1', {
    ...defaults,
    ...memory.hero,
    skills: { ...defaults.skills, ...memory.hero?.skills },
  })
  const h = rules.hero,
    saddle = memory.saddle || {},
    roads = memory.roads || {}
  const save = () => {
    try {
      localStorage.setItem(key, JSON.stringify({ edition: rules.edition, hero: h, saddle, roads }))
    } catch {}
  }
  const roadOpen = () => roads[read().state.site.id] === read().day
  const reward = () => {
    if (!roadOpen()) {
      h.AP += 8
      roads[read().state.site.id] = read().day
      save()
    }
  }
  const actions = await DSAActionController.create({ ...setup, rules, save, roadOpen, reward })
  addEventListener('pagehide', save)
  const report = setup.message
  const deal = new Map()
  const button = (act, txt, selected = false, disabled = false) =>
    '<button data-op="' +
    act +
    '" ' +
    (selected ? 'class="primary" aria-pressed="true"' : '') +
    (disabled ? ' disabled' : '') +
    '>' +
    txt +
    '</button>'
  const editions = () =>
    '<div class="belt">' +
    ['4.1', '5'].map((e) => button(e, 'DSA ' + e, e === rules.edition)).join('') +
    '</div>'
  const setEdition = (edition) => {
    rules.edition = edition
    actions.foe.edition = edition
    deal.clear()
    save()
    $('#startRules').innerHTML = editions()
  }
  $('#startRules').innerHTML = editions()
  $('#startRules').onclick = (e) => {
    if (e.target.dataset.op) {
      setEdition(e.target.dataset.op)
      $('#startRules').hidden = true
      report('Aktiv · DSA ' + rules.edition)
    }
  }
  const display = (html, handle) => {
    show(html)
    $('#content').onclick = async (e) => {
      const op = e.target.dataset.op
      if (!op || actions.testing || actions.busy) return
      if (op === '5' || op === '4.1') {
        setEdition(op)
        options()
        return
      }
      if (op === 'held') {
        sheet()
        return
      }
      if (op === 'options') {
        options()
        return
      }
      if (op === 'inventory') {
        inventory()
        return
      }
      actions.busy = true
      try {
        await handle(op)
        save()
      } catch (err) {
        report(err.message)
      } finally {
        actions.busy = false
      }
    }
  }
  function options() {
    display(
      '<span class="over">Spieloptionen</span><h2>Regelwerk</h2>' +
        editions() +
        '<p>' +
        (rules.classic
          ? 'TaW, TaP*, Ausdauer, Wunden und Distanzklassen.'
          : 'FW, QS 1–6, feste Kampfwerte und Zustände.') +
        ' Werte und Fortschritt bleiben beim Wechsel erhalten.</p><div class="belt">' +
        button('held', 'Heldenbogen · C') +
        button('view', actions.third ? 'Zur Ego-Sicht' : 'Zur Verfolgersicht') +
        button('inventory', 'Grafik & Gepäck') +
        '</div>' +
        '<div class="over">Am Marktplatz</div><p>Westlich übt der Waffenmeister mit dir. Nordwestlich steht Falk. Folge der Straße 36 m nach Norden, um einen Wegelagerer zu stellen. Mit E sprichst du Leute an oder steigst auf und ab.</p>' +
        '<p>WASD gehen · Umschalt sprinten · Strg schleichen · J springen · K klettern · V Sicht · P Taschendiebstahl</p>' +
        '<p>Linksklick angreifen · Umschalt + Klick Manöver · Rechtsklick parieren · H Schwert / Fäuste · G ringen · Leertaste rollen oder Pferdesprung · F zaubern</p>',
      (op) => {
        if (op === 'view') {
          actions.third = !actions.third
          close()
        }
      },
    )
  }
  function sheet() {
    const stats = (list) =>
      '<div class="attr">' +
      Object.entries(list)
        .map(([k, v]) => '<div><small>' + k + '</small><b>' + v + '</b></div>')
        .join('') +
      '</div>'
    const meter = (label, v, max) =>
      '<div class="meter"><div>' +
      label +
      ' <b>' +
      v +
      ' / ' +
      max +
      '</b></div><i style="width:' +
      (100 * v) / max +
      '%"></i></div>'
    const label = rules.classic ? 'TaW' : 'FW'
    display(
      '<article class="folio"><span class="over">Aventurien　/　DSA ' +
        rules.edition +
        '　 /　' +
        h.AP +
        ' AP</span><h2>Heldenbogen</h2>' +
        '<div class="resources">' +
        meter('LeP', h.LeP, 34) +
        (rules.classic ? meter('AuP', h.AuP, 32) : '') +
        meter('AsP', h.AsP, 32) +
        '</div>' +
        stats(h.attributes) +
        stats({
          AT: rules.combat.at,
          PA: rules.combat.pa,
          RS: h.RS,
          BE: h.BE,
          KaP: h.KaP,
          TP: h.weapon ? 'W6+4' : 'W6+2',
        }) +
        '<p>' +
        (rules.classic
          ? 'Wunden ' +
            h.wounds +
            ' · Schwelle ' +
            h.attributes.KO / 2 +
            ' · DK ' +
            (h.weapon ? 'N' : 'H')
          : 'Schmerz ' + pain(h.LeP) + ' · Betäubung ' + h.stun + ' · Unterkühlung ' + h.cold) +
        '</p>' +
        '<div class="belt">' +
        button('options', 'Regelwerk') +
        button('weapon', h.weapon ? 'Schwert' : 'Waffenlos') +
        button('armor', ['Gewand', 'Leder', 'Kette'][h.BE]) +
        (rules.classic ? button('shift', 'AT / PA　' + h.attack + ' / ' + (10 - h.attack)) : '') +
        button('feat', h.feat) +
        button('difficulty', 'Ansage +' + h.difficulty) +
        '</div>' +
        '<span class="over">Zauber wählen · F</span><div class="belt">' +
        spells.map((sp) => button(sp, sp + ' · ' + talents[sp][4], h.spell === sp)).join('') +
        '</div>' +
        '<div class="skills">' +
        Object.keys(talents)
          .map(
            (k) =>
              '<div><span>' +
              k +
              '</span><b>' +
              (rules.classic && talents[k][4] ? 'ZfW' : label) +
              ' ' +
              h.skills[k] +
              '</b></div>',
          )
          .join('') +
        '</div>' +
        (actions.last
          ? '<p>Letzte Probe · ' +
            actions.last.name +
            '　' +
            actions.last.dice.join(' / ') +
            '　' +
            actions.last.label +
            '</p>'
          : '') +
        '<p>Lehrmeister findest du im Ort. Ein Bader oder Heiler versorgt deine Wunden.</p></article>',
      (op) => {
        if (spells.includes(op)) h.spell = op
        if (op === 'weapon') h.weapon = !h.weapon
        if (op === 'armor') {
          h.BE = (h.BE + 1) % 3
          h.RS = h.BE * 2
        }
        if (op === 'shift') h.attack = h.attack === 7 ? 3 : h.attack + 1
        if (op === 'feat') h.feat = h.feat === 'Wuchtschlag' ? 'Finte' : 'Wuchtschlag'
        if (op === 'difficulty') h.difficulty = (h.difficulty % 6) + 1
        sheet()
      },
    )
    $('#dialog').classList.add('paper')
  }
  const reserved = (g) => Math.min(read().hero.cargo[g] || 0, Math.max(0, saddle[g] || 0))
  function bags() {
    const cargo = read().hero.cargo
    const used = Object.keys(cargo).reduce((s, g) => s + reserved(g), 0)
    display(
      '<span class="over">Falk · ' +
        used +
        ' / 16</span><h2>Satteltaschen</h2><p>Verstaute Einheiten sind für den Verkauf gesperrt.</p>' +
        (Object.keys(cargo)
          .filter((g) => cargo[g])
          .map(
            (g) =>
              '<div class="row"><span>' +
              GOODS[g][0] +
              ' · ' +
              reserved(g) +
              ' / ' +
              cargo[g] +
              '</span>' +
              button('+' + g, 'Verstauen', false, reserved(g) >= cargo[g] || used >= 16) +
              button('-' + g, 'Holen', false, !reserved(g)) +
              '</div>',
          )
          .join('') || '<p>Kein Handelsgut im Gepäck.</p>') +
        button('inventory', 'Zum Gepäck'),
      (op) => {
        const g = op.slice(1)
        saddle[g] = reserved(g) + (op[0] === '+' ? 1 : -1)
        bags()
      },
    )
  }
  function lessons(p) {
    const money = read().hero.money
    const list = teachings[p.job] || ['Handwerk']
    display(
      '<span class="over">Unterricht · ' +
        money +
        ' K · ' +
        h.AP +
        ' AP</span><h2>' +
        p.name +
        '</h2><p>' +
        p.profession.name +
        '</p>' +
        list
          .map((k) => {
            const cost = rules.price(k)
            return (
              '<div class="row"><span>' +
              k +
              ' · ' +
              h.skills[k] +
              '<small>Spalte ' +
              cost.column +
              '</small></span>' +
              button(
                k,
                cost.ap === Infinity ? 'Maximum' : cost.ap + ' AP · ' + cost.money + ' K',
                false,
                cost.ap > h.AP || cost.money > money,
              ) +
              '</div>'
            )
          })
          .join('') +
        '<div class="belt">' +
        (['heal', 'bath'].includes(p.job) || (p.job === 'herb' && read().state.site.id === 'tannhag')
          ? button('care', 'Behandlung · 45 K', false, money < 45)
          : '') +
        button('talk', 'Gespräch') +
        button('convince', 'Überreden') +
        '</div>',
      async (op) => {
        if (op === 'talk') {
          close()
          talk(p)
          return
        }
        if (op === 'convince') {
          const res = await actions.test('Überreden')
          close()
          if (res.success)
            report(
              p.name +
                ' verrät dir den Weg · Falk steht nordwestlich am Markt. Der Waffenmeister wartet im Westen.',
            )
          return
        }
        const care = op === 'care',
          cost = care ? null : rules.price(op)
        const result = await transact(care ? 'care' : 'lesson', {
          person: p.id,
          level: care ? 0 : h.skills[op] + 1,
        })
        if (!result.receipt) return
        if (care) {
          h.LeP = 34
          h.wounds = h.stun = h.cold = 0
          h.AuP = 32
        } else {
          h.AP -= cost.ap
          h.skills[op]++
        }
        lessons(p)
      },
    )
  }
  function quote(p, g) {
    const { state, day } = read()
    const provider = jobs.filter((j) => j.sector === 2 && g in j.output).map((j) => j.id)
    const maker = p.job === 'weave' ? p : state.residents.find((n) => provider.includes(n.job))
    const batch = maker ? artisanBatch(maker.id, day, rules.edition, actions.wet) : null
    const discount = deal.get(day + '-' + p.id) ?? 0
    return {
      price: askPrice(state.prices[g], batch?.percent ?? 100, discount),
      info: batch ? ' · ' + batch.check.label : '',
      discount,
    }
  }
  function shop(p) {
    const id = read().day + '-' + p.id
    const tools = $('#shopTools')
    tools.innerHTML =
      button('lesson', 'Unterricht') +
      button(
        'barter',
        deal.has(id) ? 'Nachlass ' + deal.get(id) + ' %' : 'Feilschen',
        false,
        deal.has(id),
      )
    tools.onclick = async (e) => {
      e.stopPropagation()
      if (actions.testing || actions.busy) return
      if (e.target.dataset.op === 'lesson') lessons(p)
      if (e.target.dataset.op === 'barter' && !deal.has(id)) {
        const r = await actions.test('Feilschen')
        deal.set(id, r.success ? Math.min(15, 2 * r.quality + 2) : 0)
        trade(p)
      }
    }
  }
  async function pick(target) {
    if (!actions.duck || !target?.person?.job || target.person.child || actions.seen) {
      report('Schleiche dich unbemerkt an einen Erwachsenen heran.')
      return
    }
    actions.motion('Pickpocket_Reach', 0.95, true)
    const r = await actions.test('Taschendiebstahl')
    if (r.success) await transact('loot', { person: target.person.id, box: 'purse' })
  }
  $('#vitals').onclick = sheet
  $('#gear').onclick = options
  return { actions, rules, options, sheet, bags, lessons, quote, shop, reserved, save, pick }
}

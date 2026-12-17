import {havok} from './Havok.ts'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { DSARulesEngine, artisanBatch, askPrice, pain } from './DSARulesEngine.ts'
import { AventuriaMacroSimulator as World } from './AventuriaMacroSimulator.ts'
import { tray, faces, values, dieShape } from './W20.ts'

await havok(new Uint8Array(readFileSync(new URL(import.meta.resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm')))))
const rules = new DSARulesEngine()
const h = rules.hero
assert.equal(rules.classic, true)
assert.equal(rules.probe('Klettern', [15, 15, 15], 2).quality, 4)
assert.equal(rules.probe('Klettern', [12, 12, 12], 11).success, true)
assert.equal(rules.probe('Klettern', [13, 12, 12], 11).success, false)
for (const [i, column] of Array.from('ABCDEFGH').entries()) {
  assert.equal(rules.mode.cost(column, 10), [13, 25, 38, 50, 65, 95, 125, 250][i])
}
assert.equal(rules.mode.cost('G', 19), Infinity)
assert.equal(rules.probe('Ignifaxius', [10, 10, 10]).label, 'ZfP* 9')
assert.equal(rules.probe('Reiten', [14, 14, 14]).label, 'TaP* 8')
assert.equal(rules.combat.at + rules.combat.pa, 25)
assert.equal(rules.hurt(9), 7)
assert.equal(h.wounds, 0)
rules.hurt(10)
assert.equal(h.wounds, 1)
rules.hurt(36, true)
assert(rules.disabled && h.LeP > 0 && h.AuP === 0)
assert(rules.contest(11, 20, 19).botch)
assert(!rules.contest(11, 20, 3).botch)
const five = new DSARulesEngine('5')
for (const x of [rules, five]) {
  assert(x.probe('Ringen', [1, 20, 1], 14).critical)
  assert(!x.probe('Ringen', [20, 1, 20]).success)
  assert(x.probe('Ringen', [20, 20, 20]).botch)
  assert.throws(() => x.probe('Reiten', [0, 0, 20]))
  assert(x.modifier('Klettern', 0.97) > x.modifier('Klettern', 0))
}
assert.equal(five.mode.cost('D', 12), 4)
assert.equal(five.mode.cost('D', 13), 8)
assert.equal(five.probe('Klettern', [15, 15, 15], 2).quality, 1)
assert.equal(five.probe('Klettern', [16, 15, 15], 2).success, false)
for (const [i, n] of [1, 4, 7, 10, 13, 16].entries()) {
  five.hero.skills.Klettern = n
  assert.equal(five.probe('Klettern', [2, 2, 2]).quality, i + 1)
}
assert.deepEqual([34, 25, 17, 8, 5].map(pain), [0, 1, 2, 3, 4])
const batch = artisanBatch('ada', 7, '4.1', 0.8)
assert.deepEqual(batch, artisanBatch('ada', 7, '4.1', 0.8))
assert.equal(askPrice(100, 110, 10), 99)
const w = new World().tick(6),
  id = 'tannhag'
const trainer = w.activate(id).residents.find((p) => p.job === 'shop')
assert(w.service(id, trainer.id, 'lesson', 44))
assert.equal(w.activate(id).residents.find((p) => p.id === trainer.id).wallet, trainer.wallet + 44)
assert(w.buy(id, 'bread', 1, askPrice(12, batch.percent, 8)))
assert(!w.service(id, trainer.id, 'lesson', -1))
w.tick()
const copy = World.restore(w.checkpoint())
assert.deepEqual(copy.activate(id), w.activate(id))
assert.equal(copy.audit().cashError, 0)
assert.equal(values.length, 20)
assert.equal(new Set(values).size, 20)
const shape = dieShape()
assert.equal(shape.vertices.length, 12)
for (const [i, n] of shape.faceNormals.entries()) {
  const opposite = shape.faceNormals.findIndex((m) => n.dot(m) < -0.9999)
  assert.equal(values[opposite] + values[i], 21)
  assert.equal(faces[i].length, 3)
}
for (let n = 0; n < 6; n++) {
  const box = await tray()
  while (!box.step()) {}
  const result = box.result()
  for (const [i, b] of box.bodies.entries()) {
    const normal = shape.faceNormals[values.indexOf(result[i])]
    assert(normal.rotateByQuaternionToRef(b.quaternion,b.up).y > 0.996)
  }
}
function glb(name) {
  const path = 'assets/modules/' + name + '.glb'
  const b = readFileSync(existsSync(path) ? path : '../' + path)
  return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)))
}
function inspect(file, bones, expected) {
  const g = glb(file)
  assert.equal(g.skins.length, 1)
  assert.equal(g.images?.length ?? 0, 0)
  for (const name of bones.split(' '))
    assert(
      g.skins[0].joints.some((i) => g.nodes[i].name === name),
      name,
    )
  assert.deepEqual(g.animations.map((a) => a.name).sort(), expected.split(' ').sort())
  for (const a of g.animations)
    assert(a.channels.length > 1 && a.samplers.some((s) => g.accessors[s.input].count >= 3))
}
inspect(
  'Char_Humanoid_Rig',
  'Socket_RightHand Socket_LeftHand Spine Foot.L Foot.R',
  'Idle Walk Run Sprint Jump Dodge_Roll Climb_Wall Climb_Ledge_Vault Crouch_Idle Crouch_Sneak Pickpocket_Reach Combat_Idle Sword_Slash_01 Sword_Slash_02 Parry_Block Hit_Reaction Death_Ragdoll Brawl_Idle Brawl_Punch_Left Brawl_Punch_Right Brawl_Kick Grapple_Clinch Grapple_Takedown Knockout_Fall Cast_Prep Cast_Release Slip_Stumble Exhausted_Pant Ride_Idle Ride_Gallop',
)
inspect(
  'Mount_Horse',
  'Socket_Saddle Neck Tail',
  'Horse_Idle Horse_Walk Horse_Trot Horse_Gallop Horse_Jump',
)
console.log(
  'OK · Regelstrategien, SKT, QS, Wunden, K. o., Handel, Unterricht, Replay, W20, 35 NLA-Clips',
)

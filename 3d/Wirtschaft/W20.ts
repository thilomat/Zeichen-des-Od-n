import { Vector3 as Vec3, Quaternion } from '@babylonjs/core/Maths/math.vector.js'
import { havok } from './Havok.ts'
import type { HP_ShapeId, HP_BodyId, Vector3 as XYZ } from '@babylonjs/havok'
import type { Dice } from './DSARulesEngine.ts'
const phi = (1 + Math.sqrt(5)) / 2
const vertices = [
  [-1, phi, 0],
  [1, phi, 0],
  [-1, -phi, 0],
  [1, -phi, 0],
  [0, -1, phi],
  [0, 1, phi],
  [0, -1, -phi],
  [0, 1, -phi],
  [phi, 0, -1],
  [phi, 0, 1],
  [-phi, 0, -1],
  [-phi, 0, 1],
].map(([x, y, z]) => new Vec3(x, y, z).normalize())
export const faces = [
  [0, 11, 5],
  [0, 5, 1],
  [0, 1, 7],
  [0, 7, 10],
  [0, 10, 11],
  [1, 5, 9],
  [5, 11, 4],
  [11, 10, 2],
  [10, 7, 6],
  [7, 1, 8],
  [3, 9, 4],
  [3, 4, 2],
  [3, 2, 6],
  [3, 6, 8],
  [3, 8, 9],
  [4, 9, 5],
  [2, 4, 11],
  [6, 2, 10],
  [8, 6, 7],
  [9, 8, 1],
]
export function dieShape() {
  const faceNormals = faces.map(([a, b, c]) =>
    Vec3.Cross(vertices[b].subtract(vertices[a]), vertices[c].subtract(vertices[a])).normalize(),
  )
  return { vertices, faceNormals }
}
const normals = dieShape().faceNormals
export const values: number[] = []
let next = 1
for (const [i, n] of normals.entries()) {
  if (values[i]) continue
  values[i] = next
  values[normals.findIndex((v) => n.dot(v) < -0.999)] = 21 - next++
}
// Each die has a narrow lane. No face is selected in advance. Read the upward normal at rest.
export async function tray() {
  const hp = await havok()
  const world = hp.HP_World_Create()[1],
    owned: [HP_BodyId, HP_ShapeId][] = []
  hp.HP_World_SetGravity(world, [0, -29, 0])
  hp.HP_World_SetIdealStepTime(world, 1 / 120)
  function body(shape: HP_ShapeId, pos: XYZ, dynamic = false) {
    const b = hp.HP_Body_Create()[1]
    owned.push([b, shape])
    const mode = hp.MaterialCombine.GEOMETRIC_MEAN
    hp.HP_Shape_SetMaterial(shape, [0.6, 0.47, 0.29, mode, mode])
    hp.HP_Body_SetShape(b, shape)
    hp.HP_Body_SetMotionType(b, dynamic ? hp.MotionType.DYNAMIC : hp.MotionType.STATIC)
    if (dynamic) hp.HP_Body_SetMassProperties(b, hp.HP_Shape_BuildMassProperties(shape)[1])
    hp.HP_Body_SetPosition(b, pos)
    hp.HP_World_AddBody(world, b, false)
    return b
  }
  function wall(p: XYZ, size: XYZ) {
    body(hp.HP_Shape_CreateBox([0, 0, 0], [0, 0, 0, 1], size)[1], p)
  }
  wall([0, -0.2, 0], [14, 0.4, 6])
  for (const x of [-5.4, -1.8, 1.8, 5.4]) wall([x, 3, 0], [0.12, 8, 4])
  for (const z of [-1.76, 1.76]) wall([0, 3, z], [12, 8, 0.13])
  const buffer = new Float32Array(vertices.flatMap((v) => v.asArray()))
  const ptr = hp._malloc(buffer.byteLength)
  hp.HEAPF32.set(buffer, ptr / 4)
  const bodies = [-3.6, 0, 3.6].map((x, i) => {
    const rand = () => Math.random() - 0.5
    const b = body(
      hp.HP_Shape_CreateConvexHull(ptr, vertices.length)[1],
      [x + rand(), 3 + i * 0.39, rand()],
      true,
    )
    const quaternion = new Quaternion(rand(), rand(), rand(), rand()).normalize()
    hp.HP_Body_SetOrientation(b, [quaternion.x, quaternion.y, quaternion.z, quaternion.w])
    hp.HP_Body_SetLinearVelocity(b, [7 * rand(), -1, 6 * rand()])
    hp.HP_Body_SetAngularVelocity(b, [36 * rand(), 36 * rand(), 36 * rand()])
    hp.HP_Body_SetLinearDamping(b, 0.48)
    hp.HP_Body_SetAngularDamping(b, 1.13)
    return { b, position: new Vec3(), quaternion, up: new Vec3(), face: 0 }
  })
  hp._free(ptr)
  let steps = 0,
    stable = 0,
    disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    for (const [b, s] of owned) {
      hp.HP_World_RemoveBody(world, b)
      hp.HP_Body_Release(b)
      hp.HP_Shape_Release(s)
    }
    hp.HP_World_Release(world)
  }
  function step() {
    hp.HP_World_Step(world, 1 / 120)
    steps++
    let resting = true
    for (const [i, t] of bodies.entries()) {
      const [p, q] = hp.HP_Body_GetQTransform(t.b)[1]
      t.position.set(...p)
      t.quaternion.set(...q)
      let best = -1
      for (const [j, n] of normals.entries()) {
        n.rotateByQuaternionToRef(t.quaternion, t.up)
        if (t.up.y > best) {
          best = t.up.y
          t.face = j
        }
      }
      if (best < 0.997 || p[1] > 0.86 || Math.hypot(...hp.HP_Body_GetAngularVelocity(t.b)[1]) > 0.19)
        resting = false
      if (steps % 300 === 0 && best < 0.997) {
        hp.HP_Body_SetActivationState(t.b, hp.ActivationState.ACTIVE)
        hp.HP_Body_SetPosition(t.b, [(i - 1) * 3.6, 1.09, 0])
        hp.HP_Body_SetLinearVelocity(t.b, [0, 0, 0])
        hp.HP_Body_SetAngularVelocity(t.b, [0.1, 0.42, 0.3])
      }
    }
    stable = resting ? stable + 1 : 0
    if (steps > 1500) {
      dispose()
      throw Error('Würfel verkantet. Probe wiederholen.')
    }
    if (stable >= 10) {
      dispose()
      return true
    }
    return false
  }
  return { step, bodies, dispose, result: () => bodies.map((t) => values[t.face]) as Dice }
}

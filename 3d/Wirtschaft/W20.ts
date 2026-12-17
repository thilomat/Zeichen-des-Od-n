import { Body, Box, Vec3, ConvexPolyhedron, World } from 'cannon-es'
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
].map(([x, y, z]) => new Vec3(x, y, z).unit())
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
  return new ConvexPolyhedron({
    vertices: vertices.map((v) => v.clone()),
    faces: faces.map((f) => f.slice()),
  })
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
export function tray() {
  const world = new World({ gravity: new Vec3(0, -29, 0), allowSleep: true })
  world.defaultContactMaterial.restitution = 0.26
  world.defaultContactMaterial.friction = 0.56
  const wall = (x: number, y: number, z: number, a: number, b: number, c: number) =>
    world.addBody(new Body({ shape: new Box(new Vec3(a, b, c)), position: new Vec3(x, y, z) }))
  wall(0, -0.2, 0, 7, 0.2, 3)
  for (const x of [-5.4, -1.8, 1.8, 5.4]) wall(x, 3, 0, 0.06, 4, 2)
  for (const z of [-1.76, 1.76]) wall(0, 3, z, 6, 4, 0.065)
  const bodies = [-3.6, 0, 3.6].map((x, i) => {
    const rand = () => Math.random() - 0.5
    const b = new Body({
      shape: dieShape(),
      mass: 1,
      position: new Vec3(x + rand(), 3 + i * 0.39, rand()),
      linearDamping: 0.42,
      angularDamping: 0.5,
      sleepTimeLimit: 0.18,
      sleepSpeedLimit: 0.18,
    })
    b.quaternion.set(rand(), rand(), rand(), rand())
    b.quaternion.normalize()
    b.velocity.set(7 * rand(), -1, 6 * rand())
    b.angularVelocity.set(36 * rand(), 36 * rand(), 36 * rand())
    world.addBody(b)
    return b
  })
  function top(b: Body) {
    const heights = normals.map((n) => b.quaternion.vmult(n).y)
    return heights.indexOf(Math.max(...heights))
  }
  let steps = 0
  function step() {
    world.step(1 / 120)
    steps++
    // A die leaning against a rail must finish level. Return it to the centre of its lane to settle.
    if (steps % 300 === 0)
      bodies.forEach((b, i) => {
        if (b.quaternion.vmult(normals[top(b)]).y < 0.997) {
          b.wakeUp()
          b.position.set((i - 1) * 3.6, 1.09, 0)
          b.velocity.setZero()
          b.angularVelocity.set(0.2, 0.3, 0.4)
        }
      })
    return (
      steps >= 720 ||
      bodies.every(
        (b) => b.sleepState === Body.SLEEPING && b.quaternion.vmult(normals[top(b)]).y > 0.996,
      )
    )
  }
  return { step, bodies, result: () => bodies.map((b) => values[top(b)]) as Dice }
}

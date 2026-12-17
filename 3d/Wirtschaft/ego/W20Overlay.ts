import { Engine } from '@babylonjs/core/Engines/engine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector.js'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js'
import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js'
import { faces, dieShape, tray, values } from '../W20.ts'
import type { Check, Dice } from '../DSARulesEngine.ts'

function makeDie(scene: Scene) {
  const shape = dieShape(),
    data = new VertexData(),
    uv: number[] = [],
    xyz: number[] = [],
    normals: number[] = []
  const tex = new DynamicTexture('Gravur', { width: 1280, height: 1024 }, scene, true)
  const ctx = tex.getContext() as CanvasRenderingContext2D
  faces.forEach((face, i) => {
    const x = (i % 5) * 256,
      y = Math.floor(i / 5) * 256
    const corners = [
      [128, 14],
      [6, 225],
      [250, 225],
    ]
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = '#bc8b42'
    ctx.fillRect(0, 0, 256, 256)
    ctx.beginPath()
    face.forEach((j, k) => {
      const p = corners[k],
        n = shape.faceNormals[i],
        v = shape.vertices[j]
      xyz.push(v.x, v.y, v.z)
      normals.push(n.x, n.y, n.z)
      uv.push((x + p[0]) / 1280, 1 - (y + p[1]) / 1024)
      ctx.lineTo(p[0], p[1])
    })
    ctx.closePath()
    const wash = ctx.createLinearGradient(0, 0, 174, 225)
    wash.addColorStop(0, '#46837e')
    wash.addColorStop(0.7, '#163e40')
    wash.addColorStop(1, '#0c272e')
    ctx.fillStyle = wash
    ctx.fill()
    ctx.strokeStyle = '#e7c479'
    ctx.lineWidth = 11
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffedbe'
    ctx.font = 'bold 78px Georgia, serif'
    ctx.fillText(String(values[i]), 128, 151)
    if ([6, 9].includes(values[i])) ctx.fillRect(110, 187, 36, 4)
    ctx.restore()
  })
  tex.update()
  data.positions = xyz
  data.normals = normals
  data.uvs = uv
  // Babylon front faces wind clockwise, Cannon faces counterclockwise.
  data.indices = faces.flatMap((_, i) => [3 * i, 3 * i + 2, 3 * i + 1])
  const die = new Mesh('W20', scene)
  data.applyToMesh(die)
  const mat = new StandardMaterial('Jade mit Goldfassung', scene)
  mat.diffuseTexture = tex
  mat.specularColor = new Color3(0.23, 0.2, 0.13)
  mat.emissiveColor.set(0.19, 0.18, 0.16)
  die.material = mat
  die.rotationQuaternion = Quaternion.Identity()
  return die
}
export class W20Overlay {
  private scene: Scene
  private dice: Mesh[]
  private panel: HTMLElement
  active = false
  constructor() {
    this.panel = document.getElementById('throw')!
    const canvas = document.getElementById('tray') as HTMLCanvasElement
    const engine = new Engine(canvas, true, { alpha: true, stencil: false })
    engine.setSize(1008, 350)
    const scene = (this.scene = new Scene(engine))
    scene.useRightHandedSystem = true
    scene.clearColor = new Color4(0, 0, 0, 0)
    const cam = new FreeCamera('Würfelbrett', new Vector3(0, 12, 0), scene)
    cam.upVector.set(0, 0, -1)
    cam.setTarget(Vector3.Zero())
    cam.mode = 1
    cam.orthoLeft = -5.7
    cam.orthoRight = 5.7
    cam.orthoTop = 1.98
    cam.orthoBottom = -1.98
    new HemisphericLight('Tischlicht', new Vector3(-0.4, 0.85, -0.29), scene).intensity = 1.1
    const die = makeDie(scene)
    this.dice = [die, die.clone('W20 II'), die.clone('W20 III')]
  }
  async play(label: string, resolve: (dice: Dice) => Check) {
    if (this.active) throw Error('Eine Probe läuft bereits')
    this.active = true
    let sim: Awaited<ReturnType<typeof tray>> | undefined
    try {
      sim = await tray()
      const note = document.querySelector<HTMLElement>('#throw output')!
      this.panel.hidden = false
      note.textContent = 'Die Würfel fallen …'
      document.querySelector('#throw h2')!.textContent = label
      const frame = () => new Promise<number>(requestAnimationFrame)
      let prev = await frame(),
        t = 0,
        done = false
      while (!done) {
        const time = await frame()
        t += Math.min(0.18, (time - prev) / 1000) * 1.46
        prev = time
        for (; t >= 1 / 120 && !done; t -= 1 / 120) done = sim.step()
        this.dice.forEach((m, i) => {
          const { position: p, quaternion: q } = sim!.bodies[i]
          m.position.set(p.x, p.y, p.z)
          m.rotationQuaternion!.set(q.x, q.y, q.z, q.w)
        })
        this.scene.render()
      }
      const result = resolve(sim.result())
      note.textContent = result.dice.join('   ·   ') + '   ◆   ' + result.label
      await new Promise((r) => setTimeout(r, 1050))
      return result
    } finally {
      sim?.dispose()
      this.panel.hidden = true
      this.active = false
    }
  }
}

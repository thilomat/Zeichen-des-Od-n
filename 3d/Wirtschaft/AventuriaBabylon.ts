import type { ActiveSettlement } from './AventuriaMacroSimulator.ts'
import { jobs, GOODS } from './AventuriaWorldData.ts'
import { Engine } from '@babylonjs/core/Engines/engine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js'
import '@babylonjs/core/Culling/ray.js'
import '@babylonjs/core/Rendering/edgesRenderer.js'

export const colors = ['#d9b560', '#b18343', '#9baf65', '#82a065', '#a1726c', '#49705a', '#837b6d']
export const shades = ['#d7c475', '#df9163', '#6acce5', '#acbade', '#e0e2d4', '#c77c91']
const color = (hex: string) => Color3.FromHexString(hex)
const dig = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })
// Miniature land-use preview. All persisted values are owned by the macro simulator.
// Local coordinates are metric, with north along the positive Z axis in this LH scene.
export function openVillage(canvas: HTMLCanvasElement, show: (s: string) => void, dayOffset = 1) {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: false })
  const scene = new Scene(engine)
  scene.clearColor = new Color4(0.066, 0.133, 0.154, 1)
  const camera = new ArcRotateCamera('Vogelblick', -Math.PI / 2.36, 0.71, 250, Vector3.Zero(), scene)
  camera.attachControl(canvas, true)
  camera.lowerBetaLimit = 0.03
  camera.upperBetaLimit = 1.48
  camera.lowerRadiusLimit = 8
  camera.wheelDeltaPercentage = 0.08
  camera.pinchDeltaPercentage = 0.006
  camera.maxZ = 18000
  const sky = new HemisphericLight('Himmel', new Vector3(0, 1, 0), scene)
  sky.intensity = 0.89
  const light = new DirectionalLight('Sonne', new Vector3(0.65, -1, 0.3), scene)
  light.intensity = 0.33
  const materials = new Map<string, StandardMaterial>()
  function mat(hex: string) {
    let m = materials.get(hex)
    if (!m) {
      m = new StandardMaterial(hex, scene)
      m.diffuseColor = color(hex)
      m.specularColor = Color3.Black()
      m.backFaceCulling = false
      materials.set(hex, m)
    }
    return m
  }
  function relief(
    name: string,
    triangles: number[],
    hex: string,
    description: string,
    record: unknown,
    baseX = 0,
    baseZ = 0,
  ) {
    const m = new Mesh(name, scene),
      v = new VertexData()
    v.positions = triangles
    v.indices = Array.from({ length: triangles.length / 3 }, (_, i) => i)
    v.normals = []
    VertexData.ComputeNormals(v.positions, v.indices, v.normals)
    v.applyToMesh(m)
    return stamp(m, baseX, 0, baseZ, hex, description, record)
  }
  function patch(
    x: number,
    z: number,
    y: number,
    width: number,
    depth: number,
    hex: string,
    label = '',
  ) {
    const p = stamp(
      CreateGround('Planfläche', { width, height: depth }, scene),
      x,
      y,
      z,
      hex,
      label,
      null,
    )
    p.isPickable = !!label
    return p
  }
  let root: TransformNode,
    extent = 100,
    core = 40,
    outer = false
  function stamp(
    mesh: Mesh,
    x: number,
    y: number,
    z: number,
    hex: string,
    description: string,
    record: unknown,
  ) {
    mesh.parent = root
    mesh.position.set(x, y, z)
    mesh.material = mat(hex)
    mesh.metadata = { description, record }
    return mesh
  }
  function pin(
    name: string,
    x: number,
    z: number,
    h: number,
    r: number,
    hex: string,
    text: string,
    record: unknown,
  ) {
    return stamp(
      CreateCylinder(
        name,
        { height: h, diameterTop: r * 1.35, diameterBottom: r * 2, tessellation: 9 },
        scene,
      ),
      x,
      h / 2 + 0.3,
      z,
      hex,
      text,
      record,
    )
  }
  function focus(fields: boolean) {
    outer = fields
    camera.setTarget(Vector3.Zero())
    camera.radius =
      (fields ? extent * 2.85 : core * 2.77) / Math.min(1, canvas.clientWidth / canvas.clientHeight)
  }
  function apply(state: ActiveSettlement) {
    const first = !root || scene.metadata?.economy.site.id !== state.site.id
    root?.dispose()
    root = new TransformNode(state.site.id, scene)
    scene.metadata = { economy: state }
    core = 10 + Math.max(...state.residents.map((r) => Math.max(Math.abs(r.home.x), Math.abs(r.home.z))))
    extent = Math.max(
      core,
      ...state.plots.map((p) => Math.max(Math.abs(p.x) + p.width / 2, Math.abs(p.z) + p.depth / 2)),
    )
    camera.upperRadiusLimit = extent * 8
    if (first) focus(false)
    const text =
      state.site.name +
      ' · ' +
      state.residents.length +
      ' Betten · ' +
      dig(state.treasury) +
      ' K in der Kasse · ' +
      dig(state.households) +
      ' K in Haushalten'
    const ground = stamp(
      CreateGround('Ortsfläche', { width: 2.08 * extent, height: 2.08 * extent }, scene),
      0,
      -0.1,
      0,
      '#394d44',
      text,
      state,
    )
    ground.isPickable = false
    for (const p of state.plots) {
      const desc =
        p.kind + ' · ' + dig((p.width * p.depth) / 10000) + ' ha · ' + p.shafts.length + ' Stollen'
      const c = ['wheat', 'barley', 'cattle', 'fruit', 'wine', 'timber', 'ore'].indexOf(p.good)
      const tile = stamp(
        CreateGround(p.id, { width: p.width, height: p.depth }, scene),
        p.x,
        0,
        p.z,
        colors[c],
        desc,
        p,
      )
      const lines: number[] = []
      const steps = Math.min(32, Math.max(4, Math.round(p.width / 6)))
      for (let j = 0; j < steps; j++) {
        const x0 = p.x + p.width * (j / steps - 0.5),
          x1 = x0 + (p.width * 0.16) / steps,
          z0 = p.z - p.depth / 2,
          z1 = p.z + p.depth / 2
        lines.push(x0, 0.05, z0, x1, 0.05, z1, x1, 0.05, z0, x0, 0.05, z0, x0, 0.05, z1, x1, 0.05, z1)
      }
      if (c !== 2 && c !== 6)
        relief(
          'Furchen',
          lines,
          ['#b69652', '#967033', '#9baf65', '#69915d', '#884759', '#354d36', '#72685c'][c],
          desc,
          p,
        )
      tile.enableEdgesRendering()
      tile.edgesColor = new Color4(0.16, 0.18, 0.12, 1)
      tile.edgesWidth = 1.6
      for (const a of p.shafts) pin('Stollen', a.x, a.z, 3, 2, '#262725', desc, p)
    }
    const store = stamp(
      CreateGround('Markt', { width: 2 * core, height: 2 * core }, scene),
      0,
      0.02,
      0,
      '#65583f',
      text,
      state.stock,
    )
    store.metadata.treasury = state.treasury

    patch(-0.45, 0, 0.05, 2.4, extent * 2, '#ac946b')
    patch(0, -0.55, 0.055, 2 * extent, 2.4, '#ac946b')
    patch(-0.45, -0.55, 0.06, 4.6, 4.6, '#cec197')
    // A windbreak at the four edges of the village, outside the two crossing roads.
    const trees: number[] = []
    for (let i = 0; i < 42; i++) {
      const a = i * 2.399,
        b = core * (0.9 + 0.08 * Math.sin(i * 5)),
        x = b * Math.sin(a),
        z = b * Math.cos(a)
      if (Math.abs(x) < 4 || Math.abs(z) < 4 || z < -core + 8) continue
      const h = 2 + 1.6 * Math.abs(Math.sin(i * 31.31))
      for (let k = 0; k < 6; k++) {
        const l = (k * Math.PI) / 3
        trees.push(
          x,
          h,
          z,
          x + Math.cos(l),
          0.15,
          z + Math.sin(l),
          x + Math.cos(l + Math.PI / 3),
          0.15,
          z + Math.sin(l + Math.PI / 3),
        )
      }
    }
    relief('Am Dorfsaum', trees, '#314836', 'Dorfsaum', null)

    for (const p of state.residents) {
      const job = jobs.find((j) => j.id === p.job)
      const label = p.name + ' · ' + (job?.name ?? 'Kind') + ' · ' + p.wallet + ' K · ' + p.bedId
      const { x, z } = p.home
      if (p.slot === 0) {
        const household = state.residents.filter((r) => r.home.index === p.home.index)
        const info = household.map((r) => r.name + ' · ' + r.wallet + ' K').join(' / ')
        // Paired gables and shaded eaves identify sleeping places on the planning model.
        const walls: number[] = [],
          roof: number[] = []
        const quad = (t: number[], a: number[], b: number[], c: number[], d: number[]) =>
          t.push(...a, ...c, ...b, ...a, ...d, ...c)
        for (const k of [-1, 1]) {
          quad(walls, [k, 0.09, -1.47], [k, 1.3, -1.47], [k, 1.3, 1.47], [k, 0.09, 1.47])
          quad(walls, [-1, 0.09, k * 1.47], [-1, 1.3, k * 1.47], [1, 1.3, k * 1.47], [1, 0.09, k * 1.47])
          walls.push(-1, 1.29, k * 1.47, 1, 1.29, k * 1.47, 0, 2.48, k * 1.47)
          quad(roof, [0, 2.54, -1.66], [k * 1.22, 1.13, -1.66], [k * 1.22, 1.13, 1.66], [0, 2.54, 1.66])
        }
        patch(x + 0.55, z - 0.46, 0.08, 2.92, 3.8, '#473f30')
        const angle = Math.PI / 2
        const base = relief(p.bedId, walls, '#e1c298', info, household, x, z)
        const top = relief('Dach', roof, p.child ? '#d68354' : '#8d503d', info, household, x, z)
        top.rotation.y = base.rotation.y = angle
        for (const m of [top, base]) m.scaling.set(4, 2, 3.4)
      }
      // Flat facets for each plane, with two-sided lighting in this miniature.
      mat('#e1c298').twoSidedLighting = true
      mat(p.child ? '#d68354' : '#8d503d').twoSidedLighting = true
      const pt = p.workplace && p.onShift ? p.workplace : { x: x + 1.6 + p.slot, z: z - 5 * p.home.face }
      const tint = job ? shades[job.sector - 1] : '#fff1d2'
      const h = p.child ? 1.05 : 1.55
      pin(p.id, pt.x, pt.z, h, 0.49, tint, label, p)
      stamp(
        CreateSphere('Kopf', { diameter: 0.81, segments: 4 }, scene),
        pt.x,
        h + 0.58,
        pt.z,
        '#ffe7bb',
        label,
        p,
      )
      const seat = new TransformNode(p.seatId, scene)
      seat.parent = root
      seat.position.set(x + p.home.face * (-2.57 - p.slot * 1.038), 0.46, z - 1.961 * p.home.face)
      seat.metadata = p
    }
    const incoming = state.shipments.filter((c) => c.to === state.site.id)
    incoming.forEach((c, i) => {
      const label =
        (c.mode === 'Strasse' ? 'Straße' : c.mode) +
        ' · ' +
        c.units +
        ' ' +
        GOODS[c.good][1] +
        ' ' +
        GOODS[c.good][0] +
        ' · Ankunft an Tag ' +
        (c.due + dayOffset)
      const lane = i % 10,
        rank = Math.floor(i / 10),
        z = -core + 3 + rank * 2.3 - (1 - c.progress) * 1.6
      pin(
        'Transport ' + c.id,
        (lane - 4.5) * 2.4,
        z,
        1.85,
        0.89,
        c.lost ? '#dc8660' : '#65c9d2',
        label,
        c,
      )
    })
    show(
      state.site.name +
        ' · ' +
        state.residents.length +
        ' Betten · ' +
        incoming.length +
        ' Lieferungen · ' +
        dig(state.treasury) +
        ' K',
    )
  }
  scene.onPointerPick = (_, hit) => {
    if (hit.pickedMesh?.metadata?.description) show(hit.pickedMesh.metadata.description)
  }
  const ro = new ResizeObserver(() => engine.resize())
  ro.observe(canvas)
  engine.runRenderLoop(() => scene.render())
  return {
    apply,
    focus,
    toggle() {
      focus(!outer)
      return outer
    },
    dispose() {
      ro.disconnect()
      engine.dispose()
    },
  }
}

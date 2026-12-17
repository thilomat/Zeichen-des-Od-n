import { segment } from './structure.js'
import { Engine } from '@babylonjs/core/Engines/engine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader.js'
import '@babylonjs/loaders/glTF/2.0/glTFLoader.js'
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_materials_emissive_strength.js'
import '@babylonjs/loaders/glTF/2.0/Extensions/EXT_meshopt_compression.js'
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { Matrix, Vector3 as V } from '@babylonjs/core/Maths/math.vector.js'
import { Color3 as C, Color4 } from '@babylonjs/core/Maths/math.color.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { createSurfaces } from './materials.js'
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js'
import { ColorCurves } from '@babylonjs/core/Materials/colorCurves.js'
import { Patina, FINISH } from './patina.js'
import { PointLight } from '@babylonjs/core/Lights/pointLight.js'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js'
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js'
import { HighlightLayer } from '@babylonjs/core/Layers/highlightLayer.js'
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js'
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline.js'
import '@babylonjs/core/Engines/Extensions/engine.multiRender.js'
import '@babylonjs/core/Engines/Extensions/engine.rawTexture.js'
import '@babylonjs/core/Rendering/prePassRendererSceneComponent.js'
import '@babylonjs/core/Rendering/geometryBufferRendererSceneComponent.js'
import '@babylonjs/core/Rendering/depthRendererSceneComponent.js'
import '@babylonjs/core/Culling/ray.js'
import '@babylonjs/core/Collisions/collisionCoordinator.js'
import '@babylonjs/core/Meshes/instancedMesh.js'

const { PI, sin, cos, hypot, min, max, abs, atan2 } = Math
const TAU = 2 * PI,
  H = 3.2,
  GRID = 2
const pt = (x, n, h) => new V(x, h, -n)
const clip = (x, l, h) => Math.max(l, Math.min(x, h))
import { point, relative, range } from './people.js'
export { Engine, Scene, FreeCamera, V, C, HighlightLayer, createSurfaces, TransformNode }
const moduleData = globalThis.EGO_MODULES
// The modules are packed with EXT_meshopt_compression (modelle.mjs). Babylon would load the
// decoder from its CDN. The game ships it in the bundle and stays usable offline; the empty
// script only satisfies Babylon's loader, which then finds the global decoder.
globalThis.MeshoptDecoder = MeshoptDecoder
MeshoptCompression.Configuration = {
  decoder: { url: URL.createObjectURL(new Blob(['/* MeshoptDecoder im Spiel */'], { type: 'text/javascript' })) },
}
export function floorPlan(seed = 0) {
  // The eastern stair bay is fixed. Wider variants add a complete bay to the west.
  const west = -(seed & 1) * GRID,
    door = seed & 2 ? 4 : 2,
    upperDoor = 6 - door
  const parts = [],
    boxes = [],
    lamps = [],
    loot = []
  const put = (kind, x, n, h = 0, yaw = 0, extra = {}) => {
    const row = { kind, x, n, h, yaw, ...extra }
    parts.push(row)
    if (row.reward) loot.push(row)
    return row
  }
  const solid = (x, n, h, w, d, height, angle = 0) => boxes.push({ x, n, h, w, d, height, angle })
  const sign = seed & 4 ? -1 : 1
  const addLoot = (id, kind, x, n, h, yaw) => put(kind, x, n, h, yaw, { id, reward: true })
  const light = (x, n, h, energy = 3.1, r = 4) => lamps.push({ x, n, h, energy, r })
  const candle = (x, n, h, p) => {
    put('Candelabrum', x, n, h)
    light(x, n, h + 0.574, p)
  }
  const furnishing = (kind, x, n, h, yaw, w, d, height) => {
    put(kind, x, n, h, yaw)
    solid(x, n, h, w, d, height, yaw)
  }
  for (let level = 0; level < 2; level++) {
    const h = level * H
    for (let x = west; x < 10; x += GRID) {
      for (const north of [false, true]) {
        const win = north
          ? level
            ? x === 8 || x === 4
            : x === 4 || x === 8
          : x === 0 || x === 4 || (level && x === 8)
        const kind =
          !level && !north && x === 6
            ? 'FrontDoor'
            : (level ? 'Timber' : 'Stone') + (win ? 'Window' : 'Wall')
        put(
          kind,
          north ? x : x + 2,
          north ? 8 : 0,
          h,
          north ? 0 : PI,
          kind === 'FrontDoor' ? { id: 'exit' } : {},
        )
        if (win) light(x + 1, north ? 7.53 : 0.47, h + 1.92, -2.62, 4.7)
      }
      for (let n = 0; n < 8; n += GRID) {
        if (level === 1 && x === 8 && (n === 2 || n === 4)) continue
        put('OakFloor', x, n, h)
      }
    }
    const opening = level ? upperDoor : door
    for (let n = 0; n < 8; n += GRID) {
      for (const side of [0, 1]) {
        const win = side ? n === 2 || n === 6 : n === 2 || n === 4
        put(
          (level ? 'Timber' : 'Stone') + (win ? 'Window' : 'Wall'),
          side ? 10 : west,
          side ? n + 2 : n,
          h,
          side ? -PI / 2 : PI / 2,
        )
        if (win) light(side ? 9.5 : west + 0.5, n + 1, h + 1.78, -3.22, 5.4)
      }
      const gate = opening === n
      put(gate ? 'Doorway' : 'Partition', 4, n, h, PI / 2)
      if (!gate) solid(4, n + 1, h, 0.26, 2, 3.2)
      else {
        for (const offset of [0.185, 1.815]) solid(4, n + offset, h, 0.29, 0.37, 3.2)
        put('DoorLeaf', 4, n + 0.37, h, PI / 2, { id: 'door' + level, open: !level })
      }
    }
    const w = 10 - west
    for (const n of [0, 8]) solid(west + w / 2, n, h, w, 0.26, H)
    for (const x of [west, 10]) solid(x, 4, h, 0.26, 8, H)
    // Slabs are split at the stairwell. No collider crosses the flight.
    solid((8 + west) / 2, 4, h - 0.2, 8 - west, 8, 0.2)
    if (level) {
      for (const n of [1, 7]) solid(9, n, h - 0.2, 2, 2, 0.2)
    } else solid(9, 4, -0.2, 2, 8, 0.2)
  }
  for (let x = west; x < 10; x += GRID)
    for (let n = 0; n < 8; n += GRID) {
      put('OakFloor', x, n, 2 * H)
      const k = n < 4 ? n : 6 - n
      put('Roof', n < 4 ? x : x + 2, n < 4 ? n : n + 2, 2 * H + k * 0.625, n < 4 ? 0 : PI)
    }
  put('Gable', west, 0, 2 * H, PI / 2)
  put('Gable', 10, 8, 2 * H, -PI / 2)
  put('Stair', 8, 2)
  for (const x of [8.17, 9.83]) solid(x, 4, 0, 0.137, 4.04, H)
  solid(9, 5.985, 0, 1.76, 0.04, 3.1)
  for (const n of [2, 4]) put('Balustrade', 8.04, n, H, PI / 2)
  put('Balustrade', 8, 2.035, H)
  solid(8.04, 4, H, 0.112, 4, 1.1)
  solid(9, 2.01, H, 2, 0.106, 1.05)
  // Workroom. The low chest is framed by the main window and hanging herbs.
  put('Rug', 6.06, 3.644)
  furnishing('Table', 6, 3.62, 0.023, 0, 2.4, 1.04, 0.9)
  candle(5.083, 3.85, 0.923, 4.7)
  put('Alembic', 6.69, 3.836, 0.923, -0.28)
  addLoot('case', 'Chest', 5.923, 3.49, 0.924, -0.109)
  put('Potion', 6.738, 3.328, 0.923, 0.23)
  furnishing('Bookcase', 6.936, 7.553, 0, 0, 1.91, 0.54, 2.35)
  put('DryingRack', 6.85, 7.127, 2.658)
  put('Tapestry', 4.191, 6.759, 0.651, PI / 2)
  put('Chandelier', 6.03, 5.552, 2.22)
  light(6.11, 5.51, 2.36, 5.2, 5.2)
  put('Herbs', 4.684, 7.226)
  put('Herbs', 5.29, 7.5)
  put('Scroll', 6.927, 7.345, 0.99, 0)
  furnishing('Stool', 4.889, 5.572, 0, 0, 0.42, 0.42, 0.45)

  // Kitchen wing. Keep the door sweep and the thresholds clear in every variant.
  const cx = 1.938 + west * 0.5
  furnishing('Hearth', cx, 7.361, 0, 0, 2.203, 1.085, 2.87)
  light(cx, 6.636, 0.683, 8.5, 5)
  furnishing('Table', cx, 1.144, 0, PI, 2.443, 1.06, 0.9)
  candle(cx - 0.914, 1.15, 0.9, 4.15)
  put('Herbs', cx + 0.866, 0.957, 0.9)
  put('Potion', cx - 0.512 * sign, 1.32, 0.9, -0.23)
  addLoot('spice', 'CoinPurse', cx + 0.245 * sign, 1.408, 0.9, 2.81)
  put('DryingRack', cx, 0.402, 2.492, PI)
  furnishing('Stool', cx - 0.812, 2.184, 0, 0, 0.461, 0.46, 0.501)
  put('Rug', cx, 4.15, 0, PI / 2)
  put('Tapestry', west + 0.21, 6.8, 0.66, PI / 2)
  put('Herbs', west + 0.505, 2.9)
  if (west < 0) furnishing('Bookcase', west + 0.425, 4.82, 0, PI / 2, 1.91, 0.52, 2.35)
  // Landing, private study and bedchamber.
  put('Tapestry', 6.99, 7.782, H + 0.673)
  furnishing('Table', 6.34, 6.913, H, 0, 2.4, 1.042, 0.9)
  candle(7.197, 6.983, H + 0.9, 5.35)
  put('Books', 5.519, 7.001, H + 0.9)
  put('Scroll', 6.274, 6.67, H + 0.9, 0.26)
  put('Potion', 6.803, 6.692, H + 0.9, 0)
  put('Rug', 6.093, 5.254, H)
  furnishing('Bookcase', 6.878, 0.489, H, PI, 1.9, 0.532, 2.35)
  put('Chandelier', 6.44, 3.859, H + 2.227)
  light(6.44, 3.85, H + 2.34, 5.83, 5.29)

  put('Herbs', 4.588, 1.033, H)

  put('Tapestry', cx, 7.744, H + 0.74)
  put('Rug', cx, 4.057, H)
  furnishing('Wardrobe', cx, 0.648, H, PI, 1.94, 0.85, 2.15)

  furnishing('Stool', cx - 1.312, 5.79, H, 0, 0.473, 0.469, 0.487)
  candle(cx - 1.312, 5.79, H + 0.51, 4.7)
  put('Herbs', cx + 1.265, 6.908, H)
  if (west < 0) furnishing('Bookcase', west + 0.425, 2.4, H, PI / 2, 1.91, 0.512, 2.35)
  return { west, parts, lamps, boxes, loot, door, upperDoor }
}

// Bornländische Kate (Das Unbekannte Bornland S. 3-4): Blockbau ohne Zwischendecke. Die Stube
// liegt im Westen (x 0-6), die Seni als Windfang und Lager im Osten (x 6-10) mit der Haustür.
// Petschka neben der inneren Tür, das Kücheneck vor ihrem Mundloch hinter einem Vorhang, darüber
// die Polati. Schräg gegenüber dem Ofen das schöne Eck mit Schrein und Tisch.
export const KATE = { top: 2.95, ridge: 2.95 + 0.08 + 4 * Math.tan((40 * PI) / 180) }
// Module, die nur eine Bauweise braucht. Ein Ort lädt die der anderen nicht, das spart einem
// Fachwerkdorf 2,7 MB Blockhaus und einer Kate die Steinmauern. visit-check.mjs prüft die Listen.
export const STYLE_MODULES = {
  kate: [
    ...['LogWall', 'LogWindow', 'LogDoorway', 'LogWallQ', 'LogWindowQ', 'LogDoorwayQ'],
    ...['LogCorner', 'LogCornerB', 'LogKnoten', 'Sawalinka', 'KateRoofThatch', 'KateRoofWood'],
    ...['KateChimney', 'Dymnik', 'Firstvogel', 'Holzstapel', 'Petschka', 'Polati', 'Lavka', 'Polka'],
    ...['Schrein', 'Vorhang', 'Matka', 'Pritsche', 'Fellbett', 'Schemel', 'DistantKate'],
  ],
  fachwerk: [
    ...['StoneWall', 'StoneWindow', 'TimberWall', 'TimberWindow', 'Doorway', 'Partition', 'Balustrade'],
    ...['Stair', 'Roof', 'Eave', 'Gable', 'Chimney', 'Shutter', 'Hearth', 'Bed', 'ChildBed'],
    ...['DiningChair', 'Stool', 'Wardrobe', 'Bookcase', 'Books', 'Scroll', 'Chandelier', 'Tapestry'],
    ...['Rug', 'Alembic', 'Potion', 'Distant'],
  ],
}
export function modulesFor(models, plan) {
  const skip = new Set(STYLE_MODULES[plan === 'kate' ? 'fachwerk' : 'kate'])
  return models.filter((kind) => !skip.has(kind))
}
function kate(home) {
  const parts = [],
    boxes = [],
    lamps = [],
    loot = []
  const put = (kind, x, n, h = 0, yaw = 0, extra = {}) => {
    const row = { kind, x, n, h, yaw, ...extra }
    parts.push(row)
    if (row.reward) loot.push(row)
    return row
  }
  const solid = (x, n, h, w, d, height, angle = 0) => boxes.push({ x, n, h, w, d, height, angle })
  const light = (x, n, h, energy, r) => lamps.push({ x, n, h, energy, r })
  const id = home.id,
    top = KATE.top
  // Wände in 2-m-Feldern. Giebel- und Innenwände (Q) liegen eine halbe Stammlage höher.
  ;['LogWindow', 'LogWindow', 'LogWindow', 'LogWall', 'LogDoorway'].forEach((k, i) => put(k, 2 * i + 2, 0, 0, PI))
  ;['LogWindow', 'LogWall', 'LogWall', 'LogWall', 'LogWall'].forEach((k, i) => put(k, 2 * i, 8))
  ;['LogWindowQ', 'LogWallQ', 'LogWindowQ', 'LogWallQ'].forEach((k, i) => put(k, 0, 2 * i, 0, PI / 2))
  ;['LogWallQ', 'LogWindowQ', 'LogWallQ', 'LogWallQ'].forEach((k, i) => put(k, 10, 2 * i + 2, 0, -PI / 2))
  ;['LogWallQ', 'LogWallQ', 'LogDoorwayQ', 'LogWallQ'].forEach((k, i) => put(k, 6, 2 * i, 0, PI / 2))
  put('LogCorner', 0, 0)
  put('LogCorner', 10, 8, 0, PI)
  put('LogCornerB', 10, 0, 0, PI / 2)
  put('LogCornerB', 0, 8, 0, -PI / 2)
  put('LogKnoten', 6, 0)
  put('LogKnoten', 6, 8, 0, PI)
  for (const x of [0, 2, 4]) put('Sawalinka', x, 0)
  // Stroh- oder Holzdach. Nur wenige leisten sich einen Schornstein, sonst ein Rauchabzug.
  const wood = id % 5 < 2,
    chimney = id % 10 < 3
  put(wood ? 'KateRoofWood' : 'KateRoofThatch', 0, 0)
  put(chimney ? 'KateChimney' : 'Dymnik', 5.35, 7.425)
  if (!wood && id % 3 === 0) put('Firstvogel', -0.45, 4, KATE.ridge + 0.25)
  put('Holzstapel', -0.15, 1.5, 0, PI / 2)
  solid(-0.5, 3, 0, 0.7, 3.1, 1.45)
  solid(3, -0.45, 0, 6, 0.6, 0.5)
  // Wände: Lücken nur an den Türen. Die Seni-Tür liegt bei x 8,37-9,63.
  solid(4.185, 0, 0, 8.37, 0.26, top)
  solid(9.815, 0, 0, 0.37, 0.26, top)
  solid(5, 8, 0, 10, 0.26, top)
  for (const x of [0, 10]) solid(x, 4, 0, 0.26, 8, top)
  solid(6, 2.185, 0, 0.26, 4.37, top)
  solid(6, 6.815, 0, 0.26, 2.37, top)
  put('DoorLeaf', 8.37, 0, 0, 0, { id: 'entrance', open: false })
  put('DoorLeaf', 6, 4.37, 0, PI / 2, { id: 'door0', open: true })
  for (let x = 0; x < 10; x += 2) for (let n = 0; n < 8; n += 2) put('OakFloor', x, n)
  put('Matka', 0, 4.4, top - 0.2)
  // Petschka mit Prilavok, Polati darüber, Kücheneck mit Vorhang und Bord.
  put('Petschka', 4.85, 6.875)
  solid(4.85, 6.875, 0, 2.2, 2.25, 1.9)
  solid(4.65, 5.555, 0, 1.6, 0.38, 0.47)
  light(3.55, 6.875, 0.95, 6.2, 4.6)
  put('Polati', 2.0, 5.9)
  solid(2.06, 5.96, 0, 0.14, 0.14, 1.95)
  put('Vorhang', 2.0, 5.9)
  put('Polka', 1.75, 7.875, 1.45)
  addLoot('spice', 'CoinPurse', 3.35, 7.72, 1.49, 0.4)
  // Schönes Eck: Schrein, Tisch, Bänke unter den Fenstern.
  put('Schrein', 0.13, 0.13, 1.55)
  light(0.46, 0.46, 1.25, 2.6, 3.4)
  put('Table', 1.85, 1.3)
  solid(1.85, 1.3, 0, 2.35, 1.03, 0.9)
  put('Candelabrum', 2.6, 1.35, 0.9)
  light(2.6, 1.35, 1.47, 3.6, 4.2)
  for (const n of [0.3, 2.3]) put('Lavka', 0.125, n, 0, PI / 2)
  solid(0.33, 2.3, 0, 0.42, 4, 0.47)
  put('Lavka', 2.6, 0.125, 0, PI)
  put('Polka', 0.125, 2.3, 1.72, PI / 2)
  // Eck der Hausherren mit Truhe am Fußende.
  addLoot('case', 'Chest', 0.62, 6.45, 0, 0)
  solid(0.62, 6.45, 0, 0.97, 0.61, 0.65)
  // Seni: Fässer, Kiste, Bank, Kräuter.
  for (const [x, n] of [
    [9.35, 7.3],
    [8.55, 7.45],
    [6.55, 7.4],
  ]) {
    put('Cask', x, n, -0.02)
    solid(x, n, 0, 0.74, 0.74, 0.87)
  }
  put('Crate', 9.4, 5.6)
  solid(9.4, 5.6, 0, 0.89, 0.76, 0.65)
  put('Lavka', 9.875, 4.2, 0, -PI / 2)
  solid(9.67, 3.2, 0, 0.42, 2, 0.47)
  put('DryingRack', 8.2, 6.4, 2.35)
  put('Herbs', 6.6, 1.0)
  // Tageslicht durch die Fenster, kühl und schwach (negative Energie, siehe atmosphere()).
  for (const x of [1, 3, 5]) light(x, 0.47, 1.5, -2.62, 4.7)
  light(1, 7.53, 1.5, -2.62, 4.7)
  for (const n of [1, 5]) light(0.47, n, 1.5, -3.22, 5.4)
  light(9.53, 3, 1.5, -3.22, 5.4)
  // Vor dem Haus: Werkplatz, Kiste, Fass und die Fackel neben der Tür.
  put('Crate', 6.6, -0.62)
  solid(6.6, -0.62, 0, 0.89, 0.76, 0.65)
  put('Cask', 7.45, -0.85, -0.073)
  solid(7.45, -0.85, -0.09, 0.69, 0.69, 0.874)
  put('Sconce', 7.85, -0.13, 1.1)
  lamps.push({ x: 7.85, n: -0.6, h: 1.85, energy: 5.7, r: 5.2, torch: true })
  // Werkplatz wie beim Fachwerkhaus, eine Handbreit weiter vorn wegen der Sawalinka:
  // Webstuhl, Marktstand oder eine Werkbank für Handwerker ohne Feld.
  const job = home.people.some((p) => p.job === 'weave')
    ? 'Loom'
    : home.people.some((p) => p.trade)
      ? 'MarketStall'
      : home.people.some((p) => p.job && !p.plotId)
        ? 'Table'
        : null
  if (job) {
    put(job, 2.36, -1.71)
    solid(2.36, -1.71, -0.1, job === 'Loom' ? 2.08 : 2.55, 1.16, job === 'Loom' ? 2 : 1)
    if (job === 'MarketStall')
      for (const x of [1.02, 3.7]) for (const n of [-0.85, -2.57]) solid(x, n, 0, 0.112, 0.112, 2.24)
    if (job === 'Table') put('Herbs', 2.92, -1.68, 0.909)
  }
  function addLoot(lootId, kind, x, n, h, yaw) {
    put(kind, x, n, h, yaw, { id: lootId, reward: true })
  }
  return { west: 0, parts, lamps, boxes, loot, door: 4, upperDoor: 4 }
}

export function blueprint(home) {
  const base = home.style === 'kate' ? kate(home) : fachwerk(home)
  if (home.style === 'kate') addPeople(base, home)
  segment(base,home)
  const rotation = home.face === 1 ? 0 : PI
  for (const p of [...base.parts, ...base.lamps, ...base.boxes]) {
    Object.assign(p, point(home, p.x, p.n, p.h))
    if (p.kind) p.yaw += rotation
    if (p.reward) {
      const owner =
        home.people[p.kind === 'CoinPurse' && !home.people[1]?.child && home.people[1] ? 1 : 0]
      p.owner = owner
      p.boxType = p.kind === 'Chest' ? 'chest' : 'purse'
      p.id = owner.id + '/' + p.boxType
    }
  }
  return base
}
// Beds, seats and their colliders. Sizes follow the modules.
const FOOTPRINT = {
  Bed: [1.83, 2.32, 2.39],
  ChildBed: [0.898, 1.64, 0.72],
  Pritsche: [0.86, 1.95, 0.75],
  Schemel: [0.42, 0.42, 0.5],
  DiningChair: [0.49, 0.5, 1.04],
}
function addPeople(base, home) {
  for (const person of home.people) {
    for (const anchor of [person.seat, person.bed]) {
      const { id, kind, x, n, h, yaw } = anchor
      base.parts.push({ kind, x, n, h, yaw, anchor: id })
      const size = FOOTPRINT[kind]
      if (size) base.boxes.push({ x, n, h, w: size[0], d: size[1], height: size[2], angle: yaw })
    }
  }
}
function fachwerk(home) {
  const base = floorPlan(0)
  const add = (kind, x, n, h = 0, yaw = 0, extra = {}) =>
    base.parts.push({ kind, x, n, h, yaw, ...extra })
  for (const [x, n] of [
    [8.81, -0.69],
    [9.42, -0.95],
    [4.66, -0.52],
    [0.37, -0.74],
  ]) {
    add('Cask', x, n, -0.073)
    base.boxes.push({ x, n, h: -0.092, w: 0.69, d: 0.69, height: 0.874 })
  }

  // Split the southern masonry at the 1.26 m threshold. The door pivots away from the table.
  base.boxes = base.boxes.filter(
    (b) => !(b.n === 0 && b.h === 0 && b.w === 10) && !(b.n === 2.184 && b.h === 0),
  )
  const solid = (x, n, h, w, d, height) => base.boxes.push({ x, n, h, w, d, height })
  solid(3.185, 0, 0, 6.37, 0.26, 3.2)
  solid(8.815, 0, 0, 2.37, 0.26, 3.2)
  base.parts = base.parts.filter((p) => p.kind !== 'FrontDoor' && !(p.kind === 'Stool' && p.n === 2.184))
  // Individual alterations above the lintels leave all navigation coordinates untouched.
  for (const x of [0, 2, 4, 6, 8]) {
    add('Eave', x, 0, 6.4)
    add('Eave', x + 2, 8, 6.4, PI)
  }
  const flue = [2.19, 7.88, 3.57][home.id % 3]
  add('Chimney', flue, 3.47, 7.448 + 0.26 * (home.id % 3))
  for (const x of [
    [1, 5],
    [1, 9],
    [5, 9],
  ][home.id % 3]) {
    for (const side of [-1, 1]) add('Shutter', x + 0.904 * side, -0.206, 4.104, -side * 0.189)
  }
  if (home.id === 1) add('Shutter', 5.239, -0.203, 0.922, 0.138)
  if (home.id === 2) for (const x of [0.072, 1.9]) add('Shutter', x, -0.223, 0.92)
  add('Doorway', 6, 0)
  add('DoorLeaf', 6.37, 0, 0, 0, { id: 'entrance', open: false })

  for (const person of home.people) {
    for (const anchor of [person.seat, person.bed]) {
      const { id, kind, x, n, h, yaw } = anchor
      add(kind, x, n, h, yaw, { anchor: id })
      const [w, d, size] = FOOTPRINT[kind]
      solid(x, n, h, w, d, size)
    }
  }
  const job = home.people.some((p) => p.job === 'weave')
    ? 'Loom'
    : home.people.some((p) => p.trade)
      ? 'MarketStall'
      : 'Table'
  add(job, 2.36, -1.56, 0)
  solid(2.36, -1.56, -0.1, job === 'Loom' ? 2.08 : 2.55, 1.16, job === 'Loom' ? 2 : 1)
  if (job === 'MarketStall') {
    for (const x of [1.02, 3.7]) for (const n of [-0.7, -2.42]) solid(x, n, 0, 0.112, 0.112, 2.24)
  }
  if (job === 'Table') {
    add(home.id % 3 === 0 ? 'Herbs' : 'Books', 2.92, -1.53, 0.909)
    add(home.id % 2 ? 'Potion' : 'Alembic', 1.57, -1.52, 0.902)
  }
  add('Crate', 5.39, -0.61)
  solid(5.39, -0.61, 0, 0.89, 0.76, 0.65)
  add('Sconce', 7.99, -0.119, 1.016)
  base.lamps.push({ x: 8, n: -0.61, h: 1.76, energy: 5.7, r: 5.2, torch: true })
  return base
}
export async function library(scene, plan, surfaces, progress, climate) {
  const kinds = [...new Set(plan.parts.map((p) => p.kind))],
    library = new Map(),
    finishes = new Map()
  library.fractures=new Map()
  function material(m) {
    if (finishes.has(m.name)) return finishes.get(m.name)
    finishes.set(m.name, m)
    const type = m.name.slice(2)
    surfaces.apply(m)
    // Weathering for the shell and the far houses: roofs, stone, plaster and wood.
    const finish = /Roof/.test(type)
      ? 'roof'
      : /Stone|Mortar/.test(type)
        ? 'stone'
        : /Lime/.test(type)
          ? 'plaster'
          : /Wood/.test(type)
            ? 'wood'
            : null
    if (finish && climate) new Patina(m, climate, FINISH[finish])
    // Field stone, lime and timber of a village were never this bright. Smoke and years darken them.
    if (finish === 'stone') m.albedoColor.scaleInPlace(type.includes('Mortar') ? 0.8 : 0.72)
    if (finish === 'plaster') m.albedoColor.multiplyInPlace(new C(0.8, 0.78, 0.72))
    if (finish === 'wood') m.albedoColor.scaleInPlace(0.84)
    if (type === 'Embroidery') m.albedoColor.scaleInPlace(0.58)
    if (type === 'Window') {
      m.emissiveColor.set(0.495, 1.65, 2.78)
      m.albedoColor.set(0.16, 0.29, 0.45)
    }
    // Geöltes Pergament oder Schweinsblase: trüb und bernsteinfarben, kein Himmel darin.
    if (type === 'Window_Bladder') {
      m.albedoColor.set(0.42, 0.3, 0.15)
      m.emissiveColor.set(0, 0, 0)
      m.metallic = 0
      m.roughness = 0.7
    }
    if (type === 'Flame') m.emissiveColor.set(5.5, 1.686, 0.174)
    if (type === 'Elixir') m.emissiveColor.set(0.045, 0.682, 0.43)
    m.maxSimultaneousLights = 6
    m.usePhysicalLightFalloff = true
    return m
  }
  let next = 0
  async function worker() {
    while (next < kinds.length) {
      const kind = kinds[next++],
        file = kind + '.glb',
        embedded = moduleData?.models[file]
      const { meshes } = embedded
        ? await SceneLoader.ImportMeshAsync(
            '',
            '',
            Uint8Array.from(atob(embedded), (c) => c.charCodeAt(0)),
            scene,
            undefined,
            '.glb',
          )
        : await SceneLoader.ImportMeshAsync('', './assets/modules/', file, scene, undefined, '.glb')
      const used=[],fractures=new Map()
      for(const m of meshes){
        if(!m.getTotalVertices()) continue
        let node=m
        while(node&&!node.name.includes('_Fractured_'))node=node.parent
        if(!node){used.push(m);continue}
        const label=node.name.match(/_Fractured_(\d+)/)[1]
        const shard=fractures.get(label)??{offset:V.FromArray(__KIT__.anchors[kind][Number(label)]),sources:[]}
        fractures.set(label,shard)
        m.parent=null;m.position.setAll(0);m.scaling.setAll(1);m.isVisible=m.isPickable=false
        m.material=material(m.material)
        shard.sources.push(m)
      }
      library.fractures.set(kind,[...fractures.values()])
      if (!used.length) throw Error('Leeres Modul ' + file)
      const spare = new Set()
      for (const m of used) {
        m.parent = null
        m.receiveShadows = true
        m.isVisible = false
        m.isPickable = false
        const shared = material(m.material)
        if (shared !== m.material) spare.add(m.material)
        m.material = shared
      }
      // Every module brings its own copy of M_Wood_Dark and friends. Only the first stays.
      for (const m of spare) m.dispose(false, false)
      meshes[0].dispose()
      library.set(kind, used)
      progress(library.size / kinds.length)
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  return library
}

// Horizon colour of the sky shader in terrain.js. Fog uses the same colour, so far hills
// dissolve into the sky instead of forming a pale band.
export function horizon(minute, night, out) {
  const theta = ((minute - 360) * PI) / 720
  const dusk = (1 - abs(sin(theta))) ** 2
  const day = 1 - night
  out.r = (0.83 + 0.11 * dusk) * day + 0.052 * night
  out.g = (0.83 - 0.12 * dusk) * day + 0.072 * night
  out.b = (0.8 - 0.32 * dusk) * day + 0.125 * night
  return out
}
export function atmosphere(scene, cam, fast, climate) {
  const cfg = scene.imageProcessingConfiguration
  cfg.toneMappingEnabled = true
  cfg.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES
  cfg.exposure = 1.28
  cfg.contrast = 1.16
  cfg.vignetteEnabled = true
  cfg.vignetteWeight = 0.52
  cfg.vignetteStretch = 0.3
  // A muted, earthy grade: less saturation, warm highlights, cool shadows.
  const curves = new ColorCurves()
  curves.globalSaturation = -16
  curves.highlightsHue = 38
  curves.highlightsDensity = 14
  curves.shadowsHue = 205
  curves.shadowsDensity = 12
  curves.shadowsSaturation = -10
  cfg.colorCurvesEnabled = true
  cfg.colorCurves = curves
  const pipe = new DefaultRenderingPipeline('Abendlicht', true, scene, [cam])
  pipe.fxaaEnabled = true
  pipe.bloomEnabled = true
  pipe.bloomThreshold = 0.83
  pipe.bloomWeight = 0.206
  pipe.bloomKernel = fast ? 24 : 42
  pipe.sharpenEnabled = !fast
  pipe.sharpen.edgeAmount = 0.192
  let ao
  // Ambient occlusion only on fast devices' big brothers. On phones the extra pass cost more
  // than it showed and left blotches on large walls. The prepass shares the main render,
  // forcing a separate geometry buffer drew the whole scene twice per frame.
  if (!fast && SSAO2RenderingPipeline.IsSupported) {
    ao = new SSAO2RenderingPipeline('Kontakt', scene, { ssaoRatio: 0.75, blurRatio: 1 }, [cam], false)
    ao.samples = 24
    ao.radius = 0.392
    ao.totalStrength = 1.08
    ao.base = 0.18
    ao.maxZ = 42
    ao.expensiveBlur = true
  }
  scene.environmentIntensity = 0.146
  scene.clearColor = new Color4(0.041, 0.059, 0.071, 1)
  scene.fogMode = Scene.FOGMODE_EXP2
  scene.fogColor = new C(0.22, 0.241, 0.287)
  scene.fogDensity = 0.019
  const sky = new HemisphericLight('Himmel', V.Up(), scene)
  sky.renderPriority = 5
  sky.intensity = 0.57
  sky.diffuse = new C(0.72, 0.79, 1)
  sky.groundColor = new C(0.42, 0.265, 0.165)
  const sun = new DirectionalLight('Fensterlicht', new V(-1, -0.53, 0.39).normalize(), scene)
  sun.position = pt(5, 4, 3.2).subtract(sun.direction.scale(18))
  sun.diffuse = new C(0.51, 0.758, 1)
  sun.renderPriority = 5
  sun.intensity = 2.2
  sun.shadowFrustumSize = 42
  sun.shadowMinZ = 2
  sun.shadowMaxZ = 76
  const shadow = new ShadowGenerator(fast ? 1024 : 3072, sun)
  shadow.usePercentageCloserFiltering = true
  shadow.filteringQuality = fast ? ShadowGenerator.QUALITY_LOW : ShadowGenerator.QUALITY_HIGH
  shadow.bias = 0.00029
  shadow.normalBias = 0.018
  shadow.setDarkness(0.23)
  const map = shadow.getShadowMap()
  map.refreshRate = 0
  const local = Array.from({ length: 4 }, (_, i) => new PointLight('Flamme ' + i, V.Zero(), scene))
  let lastSun = -1,
    lastFrame = -1
  const haze = new C()
  return {
    shadow,
    pipe,
    ao,
    invalidate() {
      map.resetRefreshCounter()
    },
    illuminate(time, lamps, player, night, minute, interior) {
      const day = 1 - night,
        theta = ((minute - 360) * TAU) / 1440,
        low = cos(theta) ** 2,
        grey = climate?.state['trübung'] ?? 0
      cfg.exposure = (interior ? 1.32 : 1.07) + night * 0.23
      sky.intensity = (interior ? 0.45 : 0.5) + (interior ? 0.37 : 0.58) * day
      // Sky light from above, grass and loam bounce from below.
      sky.diffuse.set(
        0.62 + 0.1 * day + 0.04 * grey,
        0.7 + 0.1 * day,
        0.86 + 0.14 * day - 0.12 * low * day - 0.1 * grey,
      )
      sky.groundColor.set(0.2 + 0.12 * day, 0.2 + 0.13 * day, 0.13 + 0.05 * day)
      sun.intensity = 0.48 + day * (interior ? 1.91 : 4.4) * (1 - 0.55 * grey)
      // Warm, low morning and evening sun, nearly white at noon, cold moonlight.
      sun.diffuse.set(
        0.47 + 0.53 * day,
        0.66 + (0.28 - 0.3 * low) * day,
        1 - (0.18 + 0.36 * low) * day,
      )
      horizon(minute, night, haze)
      // Overcast sky: the same grey the sky shader mixes in.
      const g = (0.82 + 0.1 * day) * (1 - 0.85 * night)
      haze.set(
        haze.r + (0.6 * g - haze.r) * grey * 0.7,
        haze.g + (0.62 * g - haze.g) * grey * 0.7,
        haze.b + (0.64 * g - haze.b) * grey * 0.7,
      )
      scene.fogColor.copyFrom(haze)
      scene.fogDensity = interior ? 0.013 : 0.0095 + 0.004 * low * day + 0.011 * night + 0.01 * grey
      scene.environmentIntensity = (interior ? 0.11 : 0.18) + 0.16 * day
      if (
        Math.abs(lastSun - minute) > 0.34 ||
        V.Distance(player, sun.position.add(sun.direction.scale(33))) > 4
      ) {
        sun.direction.set(-cos(theta), -0.26 - Math.abs(sin(theta)), -0.873).normalize()
        sun.position.copyFrom(player.subtract(sun.direction.scale(33)))
        lastSun = minute
        map.resetRefreshCounter()
      }
      if (time - lastFrame > (fast ? 0.27 : 0.064)) {
        map.resetRefreshCounter()
        lastFrame = time
      }
      const scores = lamps.filter(l=>!l.broken).map((l) => ({
        l,
        d:
          hypot(l.x - player.x, l.n + player.z, 1.9 * (l.h - player.y - 0.98)) /
          (l.energy > 0 ? 1.12 : 1),
      }))
      scores.sort((a, b) => a.d - b.d)
      for (const [i, lamp] of local.entries()) {
        const l = scores[i]?.l
        if (!l) {
          lamp.intensity = 0
          continue
        }
        const warm = l.energy > 0
        lamp.position.set(l.x, l.h, -l.n)
        lamp.diffuse.set(...(warm ? [1, 0.466, 0.159] : [0.284, 0.624, 1]))
        lamp.intensity = warm
          ? l.energy *
            (l.torch ? night : 0.52 + 0.48 * night) *
            (1 + 0.029 * sin(time * 6 + l.x) + 0.026 * sin(time * 11.38 + l.n))
          : -l.energy * (0.73 + 0.64 * day)
        lamp.range = l.r
      }
    },
  }
}

function buildHouse(scene, plan, library, sun, opened, home, side) {
  const roots = [],
    shadows = [],
    flames = []
  const shell = new Set([
    'Roof',
    'Gable',
    'Eave',
    'Chimney',
    'Shutter',
    'StoneWall',
    'StoneWindow',
    'TimberWall',
    'TimberWindow',
    'Sconce',
    'LogWall',
    'LogWindow',
    'LogDoorway',
    'LogWallQ',
    'LogWindowQ',
    'LogCorner',
    'LogCornerB',
    'LogKnoten',
    'Sawalinka',
    'KateRoofThatch',
    'KateRoofWood',
    'KateChimney',
    'Dymnik',
    'Firstvogel',
    'Holzstapel',
  ])
  const pieces=[]
  const actors = new Map(),
    walls = [],
    lampMaterials = new Set()
  function collider({ x, n, h, w, d, height, angle = 0 }, target = null, rigid = true) {
    const b = CreateBox('UCX_' + (target?.id || 'Wand'), { width: w, depth: d, height }, scene)
    b.position.copyFrom(pt(x, n, h + height / 2))
    b.rotation.y = angle
    b.isVisible = false
    b.isPickable = true
    b.checkCollisions = rigid
    b.metadata = { ray: true, target }
    b.computeWorldMatrix(true)
    walls.push(b)
    return b
  }
  if (side === 'inside') for (const footprint of plan.boxes) collider(footprint).ownerIndex=footprint.index
  for (const [i, p] of plan.parts.entries()) {
    const outside = home.face * (p.n - home.z)
    const category =
      outside < -4.01
        ? 'market'
        : shell.has(p.kind) || (outside <= -3.99 && ['DoorLeaf', 'Doorway'].includes(p.kind))
          ? 'shell'
          : 'inside'
    if (category !== side) continue
    const root = new TransformNode(p.id || p.kind + i, scene)
    roots.push(root)
    root.position.copyFrom(pt(p.x, p.n, p.h))
    root.rotation.y = p.yaw
    if (p.open) root.rotation.y += PI / 2
    const obj = { ...p, root, meshes: [], t: 0, to: 0 }
    obj.index=i;obj.key=home.id+':'+i;obj.home=home;pieces.push(obj)
    if (p.id) actors.set(p.id, obj)
    for (const src of library.get(p.kind)) {
      const isRamp = src.name.includes('_Collision_')
      const m =
        p.id || isRamp
          ? src.clone(p.kind + i + '_' + src.name, null, true)
          : src.createInstance(p.kind + i + '_' + src.name)
      m.isVisible = !isRamp
      m.isPickable = false
      m.parent = root
      if(!isRamp)m.breakable=obj
      if (p.id) m.receiveShadows = true
      if (isRamp) {
        m.checkCollisions = true
        m.isPickable = true
        m.metadata = { ray: true, target: null, slope: true }
      }
      if (src.name.includes('_Lid_')) {
        if (!obj.lid) {
          obj.lid = new TransformNode('Deckelscharnier', scene)
          obj.lid.parent = root
          obj.lid.position.copyFrom(src.position)
        }
        m.parent = obj.lid
        m.position.setAll(0)
      }
      if (
        !isRamp &&
        m.material?.name !== 'M_Window' &&
        m.material?.name !== 'M_Window_Bladder' &&
        m.material?.name !== 'M_Flame' &&
        !['OakFloor', 'Rug'].includes(p.kind) &&
        (shell.has(p.kind) || p.id || p.kind === 'Table' || p.kind === 'Bed')
      )
        sun.shadow.addShadowCaster(m, false)
      if (m.material?.name === 'M_Window') lampMaterials.add(m.material)
      if (!p.id) m.freezeWorldMatrix()
      if (m.material?.name === 'M_Flame') flames.push(m)
      shadows.push(m)
      obj.meshes.push(m)
    }
    if (!p.id) continue
    if (p.kind === 'DoorLeaf') {
      obj.t = obj.to = p.open ? 1 : 0
      const b = collider({ x: 0, n: 0, h: 0, w: 1.26, d: 0.143, height: 2 }, obj)
      b.position.set(0.628, 1, 0)
      b.parent = root
      b.computeWorldMatrix(true)
      obj.box = b
    } else if (p.kind === 'FrontDoor') {
      obj.box = collider({ x: p.x - 1, n: 0.145, h: 0, w: 1.31, d: 0.1, height: 2.28 }, obj, false)
    } else {
      const [w, d, height] = {
        Chest: [0.97, 0.608, 0.647],
        Potion: [0.35, 0.35, 0.486],
        CoinPurse: [0.394, 0.354, 0.339],
        Scroll: [0.552, 0.209, 0.198],
      }[p.kind]
      obj.box = collider({ ...p, w, d, height, angle: p.yaw }, obj, false)
      if (opened.has(p.id)) {
        obj.taken = true
        if (obj.lid) {
          obj.t = obj.to = 1
          obj.lid.rotation.x = -1.54
        } else root.setEnabled(false)
        obj.box.setEnabled(false)
      }
    }
  }

  return {
    actors,home,pieces,
    walls,
    flames,
    lampMaterials,
    dispose() {
      for (const m of shadows) sun.shadow.removeShadowCaster(m, false)
      for (const r of roots) r.dispose()
      for (const b of walls) if (!b.isDisposed()) b.dispose()
    },
  }
}
export function stream(scene, library, shine, manager, opened) {
  let epoch=0
  const blocks = new Map(),
    doors = new Map()
  let nearby = [],
    actors = [],
    lamps = [],
    prev = { x: Infinity, n: Infinity }
  const local = (x, n) => nearby.find((h) => range(h, x, n) === 0)
  function update(x, n, fast, yaw) {
    if (hypot(x - prev.x, n - prev.n) < 0.65 && abs(yaw - prev.yaw) < 0.52) return
    prev = { x, n, yaw }
    const view = []
    for (const h of manager.homes)
      if (abs(h.x - x) < 112 && abs(h.z - n) < 112) {
        const d = range(h, x, n),
          forward = (h.x - x) * sin(yaw) + (h.z - n) * cos(yaw)
        view.push({ h, d, score: d + (forward < 0 ? 16 : 0) - 0.26 * forward })
      }
    view.sort((a, b) => a.score - b.score)
    nearby = view.map((v) => v.h)
    const keep = new Set()
    lamps = []
    actors = []
    for (const [i, { h, d }] of view.entries()) {
      const shell = (h.damaged&&d<26)||d < 3.6 || (d < (fast ? 10.5 : 16) && i < (fast ? 1 : 4))
      const close = d < 3.48
      const shop = d < (fast ? 14 : 21)
      for (const key of [
        shell ? 'shell' : 'far',
        ...(close ? ['inside'] : []),
        ...(shop ? ['market'] : []),
      ]) {
        const id = h.id + '/' + key
        keep.add(id)
        let block = blocks.get(id)
        if (!block) {
          if (key === 'far') {
            const instances = library.get(h.style === 'kate' ? 'DistantKate' : 'Distant').map((m) => {
              const a = m.createInstance('Fern · ' + h.id)
              a.position.set(h.x - 5 * h.face, 0, -h.z + 4 * h.face)
              a.rotationQuaternion = null
              a.rotation.y = h.face === 1 ? 0 : PI
              a.isPickable = false
              a.isVisible = true
              a.freezeWorldMatrix()
              return a
            })
            block = {
              dispose() {
                instances.forEach((m) => m.dispose())
              },
            }
          } else {
            h.plan ??= blueprint(h)
            block = buildHouse(scene, h.plan, library, shine, opened, h, key)
            for (const a of block.actors.values()) {
              a.home = h
              if (a.kind === 'DoorLeaf') {
                a.token = h.id + '/' + a.id
                a.to = a.t = doors.get(a.token) ?? a.to
                a.root.rotation.y = a.yaw + (a.t * PI) / 2
                a.box.computeWorldMatrix(true)
              }
            }
          }
          epoch++;blocks.set(id, block)
        }
        if (block.actors) actors.push(...block.actors.values())
        if (key === 'shell') lamps.push(...h.plan.lamps.filter((l) => close || l.torch))
      }
    }
    for (const [k, b] of blocks)
      if (!keep.has(k)) {
        b.dispose()
        epoch++;blocks.delete(k)
      }
    shine.invalidate()
  }
  const farGlass = library.get('Distant')?.find((m) => m.material.name === 'M_Window')?.material
  const skin = library.get('LogWindow')?.find((m) => m.material.name === 'M_Window_Bladder')?.material
  function animate(dt, night, inside) {
    if (farGlass)
      farGlass.emissiveColor.set(0.012 + 0.49 * night, 0.028 + 0.16 * night, 0.055 + 0.014 * night)
    const glass = inside ? 1 - 0.974 * night : 0.022
    // Die Haut leuchtet innen am Tag warm durch und glimmt nachts von außen im Ofenschein.
    if (skin) {
      const fire = night * (inside ? 0.12 : 1)
      skin.emissiveColor.set(1.15 * glass + 0.7 * fire, 0.78 * glass + 0.33 * fire, 0.34 * glass + 0.06 * fire)
    }
    for (const block of blocks.values()) {
      if (!block.flames) continue
      for (const m of block.flames) m.isVisible = night > 0.07 || !!inside
      for (const m of block.lampMaterials)
        m.emissiveColor.set(
          0.495 * glass + night * 0.596,
          1.65 * glass + night * 0.194,
          2.78 * glass + night * 0.024,
        )
    }
    for (const a of actors) {
      if (a.kind === 'DoorLeaf') {
        const x = a.x + 0.63 * cos(a.yaw),
          n = a.n + 0.63 * sin(a.yaw)
        const passing = manager.near.some(
          (p) =>
            p.home === a.home &&
            p.clip === 'Walk' &&
            abs(p.h - a.h) < 0.51 &&
            hypot(p.x - x, p.n - n) < 1.76,
        )
        if (passing && !a.to) {
          a.auto = true
          a.to = 1
        }
        if (!passing && a.auto) {
          a.auto = false
          a.to = doors.get(a.token) ?? (a.open ? 1 : 0)
        }
      }
      if (a.to === a.t) continue
      a.t += Math.sign(a.to - a.t) * min(abs(a.to - a.t), dt / (a.lid ? 0.83 : 0.44))
      const mix = a.t * a.t * (3 - 2 * a.t)
      if (a.lid) a.lid.rotation.x = -1.54 * mix
      else if (a.kind === 'DoorLeaf') {
        a.root.rotation.y = a.yaw + (PI / 2) * mix
        a.box.computeWorldMatrix(true)
      }
      shine.invalidate()
    }
  }
  return {
    local,
    get epoch(){return epoch},
    update,
    animate,
    doors,
    get actors() {
      return actors
    },
    get lamps() {
      return lamps
    },
    blocks,
  }
}
export function walker(scene, cam, localHouse, relief, limit) {
  const body = new Mesh('Spieler', scene)
  body.ellipsoid = new V(0.252, 0.816, 0.252)
  body.ellipsoidOffset = new V(0, 0.816, 0)
  body.collisionRetryCount = 5
  body.isPickable = body.isVisible = false
  const pos = body.position
  const keys = new Set()
  let yaw = -0.335,
    pitch = -0.188,
    velocity = 0,
    steps = 0,
    nextStep = 0.41
  let stick = [0, 0]
  const aim = () => {
    cam.position.copyFrom(pos)
    cam.position.y += 1.603 + 0.012 * sin(steps * 4.6)
    cam.setTarget(cam.position.add(new V(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch))))
    cam.getViewMatrix(true)
  }
  function reset(x = 6.72, n = 1.276, h = 0.008, a = -0.335, b = -0.188) {
    pos.copyFrom(pt(x, n, h))
    steps = 0
    nextStep = 0.41
    yaw = a
    pitch = b
    velocity = 0
    body.computeWorldMatrix(true)
    aim()
  }
  reset()
  function roofAt(x, n) {
    const h = localHouse(x,n)
    if (!h||h.roofHole?.(x,n)) return 0
    const r = relative(h,x,n)
    const rise = Math.min(r.n, 8-r.n)
    return h.style === 'kate' ? 3.19 + rise * Math.tan(40*PI/180) : 6.62 + rise * .625
  }
  function height(x, n, lastY) {
    const home = localHouse(x, n)
    if (lastY > 2.75) {
      const roof = roofAt(x, n)
      if (roof && lastY > roof - 0.42) return roof
    }
    if (!home) return relief(x, n) - 0.015
    if (home.style === 'kate'||home.floorHole?.(x,n)) return 0
    ;({ x, n } = relative(home, x, n))
    if (x > 8.095 && x < 9.905 && n > 1.92 && n < 6.12) {
      if(home.noStair)return 0
      if (n < 2.1 && lastY > 2.6) return H
      if (n > 5.9 && lastY < 0.7) return 0
      const t = clip((n - 2) / 4, 0, 1)
      return min(H, t * H + 0.027 * min(1, t * 48))
    }
    return lastY >= 1.64 ? H : 0
  }
  const move = (dx, dn, dt) => {
    dx = clip(pos.x + dx, -limit.x, limit.x) - pos.x
    dn = clip(-pos.z + dn, -limit.n, limit.n) + pos.z
    const y = height(pos.x + dx, -pos.z + dn, pos.y)
    velocity = max(-4, velocity + scene.gravity.y * dt)
    const rise = y + 0.004 - pos.y
    const dy = velocity > 0 ? velocity * dt : rise > -0.096 && rise < 0.12 ? rise : max(velocity * dt, rise < 0 ? rise : -1)
    body.computeWorldMatrix(true)
    body.moveWithCollisions(new V(dx, dy, -dn))
    const base = height(pos.x, -pos.z, pos.y)
    if (velocity <= 0 && pos.y < base + 0.048 && pos.y > base - 0.13) {
      pos.y = base + 0.005
      velocity = 0
    }
    if (!Number.isFinite(pos.y) || pos.y < -60) reset()
    body.computeWorldMatrix(true)
  }
  return {
    body,
    roofAt,
    jump(duration) {
      if (abs(pos.y-height(pos.x,-pos.z,pos.y))>.08||velocity>0) return false
      velocity=-scene.gravity.y*duration/2
      return true
    },
    pos,
    keys,
    reset,
    aim,
    get yaw() {
      return yaw
    },
    get pitch() {
      return pitch
    },
    look(dx, dy) {
      yaw += dx * 0.00239
      pitch = clip(pitch - dy * 0.00239, -1.34, 1.28)
      aim()
    },
    joy(x, y) {
      stick = [x, y]
    },
    stop() {
      keys.clear()
      stick = [0, 0]
    },
    step(dt, onStep, factor = 1, roll = false) {
      const key = (a, b) => Number(keys.has(a) || keys.has(b))
      const ahead = roll ? 1 : key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown') + stick[1]
      const side = roll ? 0 : key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft') + stick[0]
      yaw += (Number(keys.has('KeyR')) - Number(keys.has('KeyQ'))) * 1.6 * dt
      if (ahead || side || velocity>0 || pos.y > height(pos.x, -pos.z, pos.y) + 0.05) {
        const iters = max(1, Math.ceil(dt * 65))
        const speed =
          ((key('ShiftLeft', 'ShiftRight') ? 3.4 : 2.19) * factor * dt) / max(1, hypot(ahead, side)) / iters
        const before = pos.clone()
        for (let i = 0; i < iters; i++)
          move(
            (ahead * sin(yaw) + side * cos(yaw)) * speed,
            (ahead * cos(yaw) - side * sin(yaw)) * speed,
            dt / iters,
          )
        // Count ground travel only. Colliding, turning and landing cannot retrigger a step.
        const length = hypot(before.x - pos.x, before.z - pos.z)
        if (length > 0.0005 && Math.abs(pos.y - height(pos.x, -pos.z, pos.y)) < 0.065) {
          steps += length
          if (steps >= nextStep) {
            nextStep += key('ShiftLeft', 'ShiftRight') ? 1.17 : 0.954
            onStep?.(localHouse(pos.x, -pos.z) ? 'oak' : 'earth')
          }
        }
      }
      aim()
    },
  }
}

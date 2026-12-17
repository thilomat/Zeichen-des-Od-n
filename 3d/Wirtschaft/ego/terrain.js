import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { Vector3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js'
import '@babylonjs/core/Meshes/thinInstanceMesh.js'
import { Wind } from './wind.js'
import { Boden } from './patina.js'
import { picture } from './materials.js'
import { range } from './people.js'

const { abs, min, max, hypot, sin, cos, PI, floor } = Math
const clip = (t) => min(1, max(0, t))
const smooth = (t) => t * t * (3 - 2 * t)
const lerp = (a, b, t) => a + (b - a) * t
// Perlin gradients shared by the terrain and walking surface. An integer hash picks one of
// 32 unit gradients. Same kind of field as before, about four times faster than hashing
// with sin(), which matters because a 40 m tile evaluates it some 60 000 times.
const GX = new Float64Array(32),
  GZ = new Float64Array(32)
for (let k = 0; k < 32; k++) {
  GX[k] = cos((k * PI) / 16)
  GZ[k] = sin((k * PI) / 16)
}
function lattice(a, b) {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) & 31
}
function perlin(x, z) {
  const i = floor(x),
    j = floor(z),
    u = x - i,
    v = z - j
  const dot = (a, b) => {
    const k = lattice(a, b)
    return GX[k] * (x - a) + GZ[k] * (z - b)
  }
  return lerp(
    lerp(dot(i, j), dot(i + 1, j), smooth(u)),
    lerp(dot(i, j + 1), dot(i + 1, j + 1), smooth(u)),
    smooth(v),
  )
}
function firmament(scene) {
  const sky = CreateSphere(
    'Atmosphäre',
    { diameter: 290, segments: 18, sideOrientation: Mesh.BACKSIDE },
    scene,
  )
  sky.isPickable = false
  sky.applyFog = false
  sky.infiniteDistance = true
  const shader = new ShaderMaterial(
    'Himmel',
    scene,
    {
      vertexSource: `precision highp float; attribute vec3 position;uniform mat4 worldViewProjection;
 varying vec3 eye;void main(){eye=position;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `precision highp float;varying vec3 eye;uniform float night;uniform float hour;
uniform float overcast;uniform float strikeLight;uniform float storm;
 float hash(vec2 p){return fract(sin(dot(p,vec2(65.48,119.7)))*43758.5453);}
 float clouds(vec2 p){vec2 a=floor(p);vec2 b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1.,0.)),b.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),b.x),b.y);}
 void main(){
 vec3 d=normalize(eye);float h=max(.001,d.y);
 vec3 sun=normalize(vec3(cos(hour),sin(hour),.594));
 float hot=max(0.,dot(d,sun));float dusk=pow(1.-abs(sin(hour)),2.);
 vec3 sky=mix(vec3(.86,.814,.666),vec3(.089,.236,.387),sqrt(h));
 vec2 p=d.xz/(h+.16)*2.+hour;
 float c=.49*clouds(p)+.27*clouds(2.4*p)+.14*clouds(5.1*p)+.08*clouds(13.6*p);
 vec3 amber=vec3(1.,.51,.19);
 sky=mix(sky,mix(vec3(.94,.93,.89),amber,dusk*.69),smoothstep(.41-.3*overcast,.72-.16*overcast,c)*.79);
 sky=mix(sky,vec3(.6,.62,.64)*(.82+.24*c),overcast*.7);
 hot*=1.-.75*overcast;
 sky+=vec3(1.,.72,.38)*pow(hot,24.)*.84+vec3(1.,.93,.84)*pow(hot,2300.)*4.;
 float star=step(.998,hash(floor((d.xy+d.z)*580.)))*smoothstep(0.,.36,h);
 vec3 moonlight=vec3(.043,.061,.106)*(.77+c)+vec3(star*.6);
 gl_FragColor=vec4(mix(sky,moonlight,night)*(1.-storm*.64)+vec3(.62,.78,1.)*strikeLight,1.);}`,
    },
    { attributes: ['position'], uniforms: ['worldViewProjection', 'night', 'hour', 'overcast','storm','strikeLight'] },
  )
  shader.backFaceCulling = false
  sky.material = shader
  return (n, t, overcast = 0,storm=0,flash=0) => {
    shader.setFloat('storm',storm);shader.setFloat('strikeLight',flash)
    shader.setFloat('night', n)
    shader.setFloat('overcast', overcast)
    shader.setFloat('hour', ((t - 360) * Math.PI) / 720)
  }
}
// Small geometry writer for irregular rods, foliage, flowers and chips of stone. No sprite cards.
class Geometry {
  constructor() {
    this.pos = []
    this.idx = []
    this.uv = []
    this.colors = []
  }
  v(x, y, z, c) {
    this.pos.push(x, y, z)
    this.uv.push(x * 0.7 + z * 0.49, y * 0.8 + z * 0.38)
    this.colors.push(...c, 1)
    return this.pos.length / 3 - 1
  }
  face(a, b, c) {
    this.idx.push(a, b, c)
  }
  blade(x, y, z, a, r, h, w, c) {
    const u = cos(a),
      v = sin(a)
    const start = this.v(
      x - v * w,
      y,
      z + u * w,
      c.map((k) => k * 0.41),
    )
    this.v(
      x + v * w,
      y,
      z - u * w,
      c.map((k) => k * 0.54),
    )
    this.v(x + u * r * 0.31 - v * w * 0.67, y + h * 0.68, z + v * r * 0.31 + u * w * 0.67, c)
    this.v(x + u * r * 0.31 + v * w * 0.67, y + h * 0.68, z + v * r * 0.31 - u * w * 0.67, c)
    this.v(
      x + u * r,
      y + h,
      z + v * r,
      c.map((k) => k * 1.34),
    )
    this.face(start, start + 2, start + 1)
    this.face(start + 1, start + 2, start + 3)
    this.face(start + 2, start + 4, start + 3)
  }
  rod(x, y, z, X, Y, Z, r, R, c, sides = 6) {
    const p = new Vector3(x, y, z),
      q = new Vector3(X, Y, Z),
      axis = q.subtract(p).normalize()
    const u = Vector3.Cross(axis, abs(axis.y) > 0.9 ? Vector3.Right() : Vector3.Up()).normalize(),
      v = Vector3.Cross(axis, u)
    const start = this.pos.length / 3
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < sides; i++) {
        const a = (i * 2 * PI) / sides
        const pt = (j ? q : p)
          .add(u.scale(cos(a) * (j ? R : r)))
          .addInPlace(v.scale(sin(a) * (j ? R : r)))
        this.v(
          pt.x,
          pt.y,
          pt.z,
          c.map((k) => k * (0.74 + 0.11 * j + 0.16 * sin(a))),
        )
      }
    for (let i = 0; i < sides; i++) {
      const a = start + i,
        b = start + ((i + 1) % sides)
      this.face(a, b, a + sides)
      this.face(b, b + sides, a + sides)
    }
  }
  // Jagged, drooping cone tier with a closed underside. Tips get the light colour.
  cone(x, y, z, radius, height, sides, inner, outer, phase = 0) {
    const apex = this.v(x, y + height, z, outer.map((k) => k * 1.12))
    const ring = []
    for (let i = 0; i < sides; i++) {
      const a = (i * 2 * PI) / sides + phase
      const r = radius * (i % 2 ? 0.74 : 1) * (0.93 + 0.14 * sin(i * 2.7 + phase))
      ring.push(this.v(x + cos(a) * r, y - (i % 2 ? 0.02 : 0.07) * radius, z + sin(a) * r, i % 2 ? inner : outer))
    }
    const hub = this.v(x, y + 0.12 * height, z, inner.map((k) => k * 0.7))
    for (let i = 0; i < sides; i++) {
      const p = ring[i],
        q = ring[(i + 1) % sides]
      this.face(apex, q, p)
      this.face(hub, p, q)
    }
  }
  mesh(scene, key, mat) {
    const mesh = new Mesh(key, scene),
      data = new VertexData()
    data.positions = this.pos
    data.indices = this.idx
    data.uvs = this.uv
    data.colors = this.colors
    data.normals = []
    VertexData.ComputeNormals(this.pos, this.idx, data.normals, { useRightHandedSystem: true })
    data.applyToMesh(mesh)
    mesh.receiveShadows = true
    mesh.isPickable = false
    mesh.material = mat
    mesh.useVertexColors = true
    return mesh
  }
}

export function landscape(scene, surfaces, sun, library, snapshot, manager, fast, climate, style = {}) {
  let state = 49575 + snapshot.site.x * 31 + snapshot.site.z
  const rng = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const update = firmament(scene)
  const plain = new StandardMaterial('Laub und Gräser', scene)
  plain.specularColor.setAll(0.02)
  plain.emissiveColor.set(0.024, 0.024, 0.009)
  plain.twoSidedLighting = false
  plain.backFaceCulling = false
  // Grass, flowers and grain share a material that bends in the wind.
  const meadow = plain.clone('Wiesengras')
  meadow.emissiveColor.set(0.03, 0.034, 0.012)
  const wind = new Wind(meadow, fast ? 0.8 : 1)
  const gravel = new PBRMaterial('M_Stone_Rough', scene)
  gravel.metallic = 0
  gravel.backFaceCulling = false
  gravel.twoSidedLighting = true
  surfaces.apply(gravel)
  // Ground from the CC0 photo textures of the main game: meadow as albedo, the soil normal
  // map for both, mud from a second texture. Boden blends them per vertex and adds puddles.
  const soil = new PBRMaterial('M_Erde', scene)
  soil.metallic = 0
  soil.roughness = 0.92
  soil.backFaceCulling = false
  soil.twoSidedLighting = true
  soil.albedoTexture = picture(scene, 'leafy_grass_diff.jpg')
  soil.albedoTexture.uScale = soil.albedoTexture.vScale = 0.62
  soil.bumpTexture = picture(scene, 'forest_ground_04_nor_gl.jpg')
  soil.bumpTexture.uScale = soil.bumpTexture.vScale = 0.62
  soil.bumpTexture.level = 0.85
  soil.invertNormalMapY = true
  new Boden(soil, climate, picture(scene, 'forest_ground_04_diff.jpg'))
  const tufts = new Geometry(),
    pine = new Geometry(),
    twigs = new Geometry(),
    bush = new Geometry(),
    stone = new Geometry(),
    blooms = new Geometry(),
    hay = new Geometry(),
    birch = new Geometry()
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39
    tufts.blade(
      0.32 * cos(a),
      0,
      0.32 * sin(a),
      a,
      0.53 * rng() + 0.19,
      0.56 + rng() * 0.68,
      0.03 + 0.026 * rng(),
      [0.25 + 0.12 * rng(), 0.36 + rng() * 0.15, 0.075],
    )
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 2.377
    blooms.blade(0, 0, 0, a, 0.34, 0.6, 0.078, [0.19, 0.27, 0.06])
    blooms.blade(0, 0.82, 0, a, 0.18, 0.13, 0.084, [0.98, 0.634, 0.106])
  }
  blooms.rod(0, 0, 0, 0, 0.89, 0, 0.022, 0.01, [0.22, 0.351, 0.08], 4)
  const brown = [0.42, 0.237, 0.101]
  twigs.rod(-0.56, 0, 0, 0.54, 0.037, 0.109, 0.032, 0.011, brown, 5)
  twigs.rod(0, 0.016, 0.06, 0.33, 0.09, -0.18, 0.023, 0.009, brown, 4)
  for (let j = 0; j < 9; j++) {
    const a = j * 2.4,
      x = 0.51 * cos(a),
      z = 0.51 * sin(a),
      y = 0.5 + 0.46 * rng()
    bush.rod(0, 0, 0, x, y, z, 0.026, 0.008, brown, 4)
    for (let i = 0; i < 14; i++) {
      const k = a + i * 2.399
      bush.blade((x * i) / 14, (y * i) / 14, (z * i) / 14, k, 0.29, 0.16 + rng() * 0.22, 0.086, [
        0.125 + 0.11 * rng(),
        0.266 + 0.09 * rng(),
        0.053,
      ])
    }
  }
  // Fir in drooping, jagged tiers. Smooth normals, dark inside, light tips.
  // About 200 triangles instead of 600 flat blades, and a closed silhouette.
  pine.rod(0, 0, 0, 0.004, 0.3, 0.004, 0.032, 0.022, [0.3, 0.19, 0.11], 6)
  for (let k = 0, tiers = 6; k < tiers; k++) {
    const f = k / (tiers - 1)
    const tone = 0.82 + 0.3 * rng()
    pine.cone(
      0.006 * k,
      0.16 + 0.135 * k,
      0.004 * k,
      0.42 - 0.31 * f + 0.03 * rng(),
      0.31 - 0.05 * f,
      13,
      [0.045 * tone, 0.11 * tone, 0.07 * tone],
      [0.13 * tone, 0.27 * tone, 0.13 * tone],
      rng() * 6,
    )
  }
  // Birch for the Bornland: white bark with dark bands, thin twigs, a loose drooping crown.
  for (let i = 0; i < 9; i++) {
    const y0 = i * 0.115,
      y1 = y0 + 0.115,
      lean = (y) => 0.05 * (y / 1.04) ** 2
    const band = i % 3 === 1 ? [0.19, 0.17, 0.15] : [0.8 - 0.05 * (i % 2), 0.78, 0.71]
    birch.rod(lean(y0), y0, 0, lean(y1), y1, 0, 0.024 - 0.0017 * i, 0.0225 - 0.0017 * i, band, 6)
  }
  for (let j = 0; j < 7; j++) {
    const a = j * 2.4,
      y = 0.38 + j * 0.075
    birch.rod(0.02, y, 0, 0.02 + 0.2 * cos(a), y + 0.17, 0.2 * sin(a), 0.006, 0.002, [0.24, 0.21, 0.18], 4)
  }
  for (let k = 0; k < 46; k++) {
    const a = k * 2.399,
      t = k / 46,
      y = 0.42 + 0.58 * t + 0.05 * sin(k * 1.7),
      r = 0.24 * sin(PI * (0.15 + 0.8 * t)) + 0.03
    const x = 0.03 + r * cos(a),
      z = r * sin(a)
    const tone = 0.85 + 0.3 * rng()
    birch.blade(x, y, z, a + 0.6, 0.13, -0.11, 0.034, [0.3 * tone, 0.45 * tone, 0.13 * tone])
    if (k % 3 === 0) birch.blade(x, y + 0.03, z, a + 2.1, 0.1, -0.08, 0.03, [0.42 * tone, 0.5 * tone, 0.16])
  }
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3,
        r = [0.77, 1, 0.38][i] * (0.77 + rng() * 0.38),
        k = i * 6 + j
      const g = 0.22 + rng() * 0.19
      stone.v(cos(a) * r, [-0.27, 0.13, 0.57][i] + rng() * 0.091, sin(a) * r * 0.732, [
        g,
        g * 0.853,
        g * 0.751,
      ])
      if (i < 2) {
        const u = i * 6 + ((j + 1) % 6)
        stone.face(k, k + 6, u)
        stone.face(u, k + 6, u + 6)
      }
    }
  for (let i = 1; i < 5; i++) stone.face(12, 13 + i, 12 + i)
  // Trampled straw and hay on the mud, lying flat.
  for (let i = 0; i < 7; i++)
    hay.blade(0.18 * cos(i * 2.2), 0.004, 0.18 * sin(i * 2.2), i * 2.2 + 0.4, 0.2 + 0.12 * rng(), 0.012, 0.011, [
      0.5 + 0.12 * rng(),
      0.38 + 0.08 * rng(),
      0.16,
    ])

  // One draw per kind of plant. Tiles only deliver matrices, the carriers below collect
  // them. Small plants and grain stay within one tile of the player, trees and hedges
  // reach the full streaming range.
  const carriers = new Map()
  function carrier(key, shape, mat, near, cast = false) {
    const mesh = shape.mesh(scene, key, mat)
    // Always drawn, so the bounding box over thousands of instances is never needed.
    mesh.alwaysSelectAsActiveMesh = true
    mesh.doNotSyncBoundingInfo = true
    mesh.setEnabled(false)
    if (cast) sun.shadow.addShadowCaster(mesh, false)
    carriers.set(key, { meshes: [mesh], near })
  }
  function kitCarrier(kind, mat, near) {
    const meshes = library.get(kind).map((src) => {
      const mesh = src.clone(kind + ' · Bestand', null, true)
      // A shared Babylon geometry would let one matrix buffer overwrite the other.
      mesh.makeGeometryUnique()
      mesh.isVisible = true
      mesh.isPickable = false
      mesh.alwaysSelectAsActiveMesh = true
      mesh.doNotSyncBoundingInfo = true
      if (mat) mesh.material = mat
      mesh.setEnabled(false)
      return mesh
    })
    carriers.set(kind, { meshes, near })
  }
  carrier('Gräser', tufts, meadow, true)
  carrier('Blüten', blooms, meadow, true)
  carrier('Äste', twigs, plain, true)
  carrier('Kiesel', stone, gravel, true)
  carrier('Stroh', hay, plain, true)
  const tree=plain.clone('Wind im Geäst'),crown=new Wind(tree,.008)
  carrier('Baumsaum', pine, tree, false, !fast)
  carrier('Birken', birch, tree, false, !fast)
  carrier('Gebüsch', bush, plain, false)
  kitCarrier('Grain', null, true)
  kitCarrier('Hedge', null, false)
  // Own copy of the straw material, so beds and racks with the same finish stay still.
  const straw = carriers.get('Grain').meshes[0].material.clone('Ähren im Wind')
  for (const m of carriers.get('Grain').meshes) m.material = straw
  const gust = new Wind(straw, 0.7)

  const { plots } = snapshot
  const homes = new Map(manager.homes.map((h) => [h.x + ';' + h.z, h]))
  const limit = {
    x: Math.max(...plots.map((p) => abs(p.x) + p.width / 2)) + 28,
    n:
      Math.max(...plots.map((p) => abs(p.z) + p.depth / 2), ...manager.homes.map((h) => abs(h.z) + 30)) +
      28,
  }
  const core = abs(plots[0].x) - plots[0].width / 2
  const borders = plots.filter((p) => p.x > 0)
  function plotAt(x, n) {
    if (abs(x) < core || abs(x) > core + plots[0].width) return
    let a = 0,
      b = borders.length
    while (a < b) {
      const k = (a + b) >> 1,
        p = borders[k]
      if (n < p.z - p.depth / 2) b = k
      else if (n > p.z + p.depth / 2) a = k + 1
      else return plots[k + (x > 0 ? borders.length : 0)]
    }
  }
  function lot(x, n) {
    const c = (7 + 13 * Math.round((abs(x) - 7) / 13)) * Math.sign(x)
    const r = (10 + 20 * floor(abs(n) / 20)) * Math.sign(n)
    return homes.get(c + ';' + r)
  }
  const inTown = (x, n) => abs(x) < core && abs(n) < core * 1.35
  const bed=x=>-core+6+2.7*sin(x*.085)
  function relief(x, n) {
    const h = lot(x, n)
    const shoulder = h ? clip(max(abs(x - h.x) - 5.25, abs(n - h.z) - 6.75) / 2.1) : 1
    const wild = clip(max(abs(x) - core, abs(n) - core * 1.35) / 31)
    return (
      -.048 - .97*smooth(clip(1-abs(x-bed(n))/3.15))*shoulder +

      (0.64 * perlin(x * 0.21, n * 0.21) * 0.27 + 0.11 * perlin(0.52 * x, 0.52 * n)) * shoulder +
      wild * (perlin(x * 0.022, n * 0.022) * 6.8 + perlin(x * 0.005, n * 0.005) * 13)
    )
  }
  const lane = (x, n) => {
    const h = lot(x, n)
    const road = min(
      abs(x),
      abs(abs(x) - core + 1.4),
      inTown(x, n) ? abs(n - 20 * Math.round(n / 20)) : 0.72 * abs(n),
      // The market square is trodden bare, its rim frays into the meadow.
      max(0, hypot(x, n) - 8.6) * 1.15,
    )
    if (!h) return road
    const side = h.face * (n - h.z)
    return min(road, hypot(1.48 * (x - h.x - 2 * h.face), max(0, side + 4)), abs(side + 7.82) * 1.62)
  }
  // Multipliers for the meadow photo, whose own colour is dark and realistic.
  const tint = {
    wheat: [2.7, 2.05, 0.95],
    barley: [2.55, 1.85, 0.85],
    cattle: [2, 2.45, 1.55],
    fruit: [1.95, 2.3, 1.45],
    wine: [2.25, 2, 1.3],
    timber: [1.55, 1.85, 1.25],
    ore: [2.5, 2.35, 2.25],
  }
  const lush = [1.75, 2.45, 1.45],
    dry = [2.55, 2.4, 1.35]
  // Mud on lanes, the market square and the drip line around every house.
  function muddy(x, n, d) {
    const h = lot(x, n)
    const eaves = h ? clip(1.55 - range(h, x, n) * 1.05 - 0.3 * perlin(x * 1.3 + 2.1, n * 1.3)) : 0
    return max(clip(1.9 - d), eaves)
  }
  const chunks = new Map(),
    size = 40
  function tile(a, b) {
    const tiles = [],
      sets = {}
    state = (((a * 17149) ^ (b * 93911) ^ (snapshot.site.x * 31 + snapshot.site.z)) >>> 0) + 1
    const sx = a * size,
      sn = b * size
    function pack(key, group, spin) {
      if (!group.length) return
      const array = new Float32Array(16 * group.length)
      group.forEach(([x, n, y, s, h = s, r = s, yaw = spin ? 2 * PI * rng() : 0], i) => {
        Matrix.Compose(
          new Vector3(s, h, r),
          Quaternion.RotationYawPitchRoll(yaw, 0, 0),
          new Vector3(x, y, -n),
        ).copyToArray(array, i * 16)
      })
      sets[key] = array
    }
    const groundModel = new Geometry(),
      div = fast ? 50 : 68,
      soilData = []
    for (let j = 0; j <= div; j++)
      for (let i = 0; i <= div; i++) {
        const x = sx + (size * i) / div,
          n = sn + (size * j) / div,
          k = j * (div + 1) + i
        const land = plotAt(x, n)
        // Smooth noise only. Random values per vertex made the ground speckled.
        const d =
          lane(x, n) +
          0.18 * sin(x * 2 + cos(n * 6)) +
          0.41 * perlin(x * 0.72, n * 0.72) +
          0.13 * perlin(x * 2.3 + 7.1, n * 2.3)
        const trail = clip(1.9 - d),
          rut = clip(1.8 - abs(d - 0.54) * 6) * trail
        const field = land?.good === 'wheat' || land?.good === 'barley'
        const mud = max(muddy(x, n, d), field ? 0.55 : 0)
        const spot = clip(0.5 + 0.95 * perlin(x * 0.36 + 13.1, n * 0.36 - 4.7) + 0.3 * perlin(x * 1.2, n * 1.2))
        const patch = clip(0.5 + 1.4 * perlin(x * 0.09 + 3.7, n * 0.09 - 1.9)),
          fine = perlin(x * 1.6 - 2.3, n * 1.6 + 5.1)
        const green = tint[land?.good] || lush.map((c, r) => lerp(c, dry[r], patch))
        groundModel.v(
          x,
          relief(x, n) - 0.02 - 0.055 * rut,
          -n,
          green.map((c) => c * (0.93 + 0.14 * fine)),
        )
        soilData.push(mud, rut, spot)
        groundModel.uv[k * 2] = x * 0.48
        groundModel.uv[k * 2 + 1] = n * 0.48
        if (i < div && j < div)
          groundModel.idx.push(k, k + 1, k + div + 1, k + 1, k + div + 2, k + div + 1)
      }
    const ground = groundModel.mesh(scene, 'Trift ' + a + '/' + b, soil)
    ground.setVerticesData('boden', new Float32Array(soilData), false, 3)
    tiles.push(ground)
    const grass = [],
      fir = [],
      birches = [],
      flowers = [],
      bushes = [],
      pebbles = [],
      branches = [],
      wheat = [],
      rails = [],
      litter = []

    for (let i = 0; i < (fast ? 1050 : 2400); i++) {
      const x = sx + rng() * size,
        n = sn + rng() * size,
        h = lot(x, n)
      if (h && abs(x - h.x) < 5.09 && abs(n - h.z) < 4.1) continue
      const y = relief(x, n),
        d = lane(x, n),
        land = plotAt(x, n)
      const mire = muddy(x, n, d)
      if (mire > 0.5) {
        if (i % 7 === 0) pebbles.push([x, n, y - 0.031, 0.021 + rng() * 0.086, 0.027, 0.077])
        else if (i % 4 === 0) litter.push([x, n, y - 0.03, 0.8 + 0.5 * rng()])
        continue
      }
      if (mire > 0.22) {
        if (i % 3 === 0) grass.push([x, n, y - 0.05, 0.17, 0.1 + 0.05 * rng(), 0.16])
        continue
      }
      if (land?.good === 'wheat' || land?.good === 'barley') {
        const s = land.good === 'barley' ? 0.81 : 1.04
        wheat.push([x, n, y - 0.07, s, s * (0.82 + rng() * 0.32), s, rng() * PI * 2])
        continue
      }
      const s = 0.124 + rng() * 0.315
      grass.push([x, n, y - 0.057, s * 1.59, s, s * 1.34])
      if (i % 9 === 0) flowers.push([x, n, y - 0.047, s * 0.83, s * 1.17, s])
      if (i % 19 === 0) branches.push([x, n, y - 0.017, s])
      if (d < 2.1) continue
      if (h && h.face * (n - h.z) < -4.1) {
        if (i % 8 === 0) grass.push([x, n, y - 0.08, 0.31, 0.51, 0.28])
        continue
      }
      const forest = land?.good === 'timber',
        wild = !land && !h
      if (
        (forest && i % 15 === 0) ||
        (wild && i % 54 === 0) ||
        (land?.good === 'fruit' && i % 68 === 0)
      ) {
        const scale = 3.88 + rng() * 8.05
        const kind = rng() < (style.birch ?? 0) ? birches : fir
        kind.push([x, n, y - 0.21, scale * (0.82 + 0.2 * rng()), scale, scale * (0.82 + 0.2 * rng())])
      } else if (i % 40 === 0 && land?.good !== 'cattle')
        bushes.push([x, n, y - 0.07, s * 2.7, s * 3.1, s * 2.7])
    }
    // Sow in staggered rows; the same parcel mask controls both species and colour.
    for (let row = 0; row < 50; row++)
      for (let col = 0; col < (fast ? 32 : 48); col++) {
        const n = sn + (row + 0.5) * 0.8,
          x = sx + (size * (col + 0.12 + rng() * 0.75)) / (fast ? 32 : 48)
        const p = plotAt(x, n)
        if (!p || !['wheat', 'barley'].includes(p.good) || lane(x, n) < 1.36) continue
        const scale = p.good === 'wheat' ? 1.1 : 0.88
        wheat.push([
          x,
          n,
          relief(x, n) - 0.06,
          1.08,
          scale * (0.86 + rng() * 0.22),
          0.91,
          rng() * PI * 2,
        ])
      }
    for (let n = sn; n < sn + size; n += 2)
      for (const x of [-core, core]) {
        const p = plotAt(x, n)
        if (x >= sx && x < sx + size && p && abs(n - p.z) > 2.7 && abs(n) > 2.1)
          rails.push([x, n, relief(x, n), 1, 1, 1, PI / 2])
      }
    for (let x = sx; x < sx + size; x += 2) {
      if (abs(x) < core || abs(x) > limit.x - 28) continue
      for (const p of borders.filter((p) => p.good === 'cattle')) {
        const n = p.z - p.depth / 2
        if (n >= sn && n < sn + size) rails.push([x, n, relief(x, n), 1, 1, 1, 0])
      }
    }
    // Ivy every 15 cm instead of every 10 cm. Same look, a third less geometry.
    const vines = new Geometry()
    for (const h of manager.homes.filter(
      (h) => style.ivy !== false && h.x >= sx && h.x < sx + size && h.z >= sn && h.z < sn + size,
    ))
      for (const at of [0.08, 3.9, 8.19, 9.64]) {
        const height = 1.6 + rng() * 4.68
        for (let j = 0; j < 3; j++) {
          let previous = null
          const phase = rng() * 6
          for (let i = 0; i < height / 0.15; i++) {
            const y = i * 0.15,
              x = h.x + h.face * (at - 5) + 0.18 * sin(y * 2 + phase) + 0.073 * j,
              z = -h.z + h.face * (4.183 + 0.039 * rng())
            if (previous) vines.rod(...previous, x, y, z, 0.009, 0.006, [0.164, 0.106, 0.045], 4)
            previous = [x, y, z]
            const k = i * 2.39
            const leaf = [0.115 + rng() * 0.084, 0.159 + rng() * 0.187, 0.023]
            vines.blade(x, y, z, k, 0.21, -0.091, 0.062, leaf)
            vines.blade(x, y, z, k + 1.63, 0.16, 0.06, 0.068, leaf)
          }
        }
      }
    if (vines.pos.length) tiles.push(vines.mesh(scene, 'Efeuranken', plain))

    pack('Gräser', grass, true)
    pack('Blüten', flowers, true)
    pack('Äste', branches, true)
    pack('Kiesel', pebbles, true)
    pack('Stroh', litter, true)
    pack('Baumsaum', fir, true)
    pack('Birken', birches, true)
    pack('Gebüsch', bushes, true)
    pack('Grain', wheat, false)
    pack('Hedge', rails, false)
    return { a, b, meshes: tiles, sets }
  }
  let epoch=0
  const fixtures=new Map(),dirtyCarriers=new Set()
  function register(key,c,all){
    const type={Baumsaum:'Prop_Fir',Birken:'Prop_Fir',Hedge:'Hedge',Grain:'Grain'}[key]
    if(!type)return
    for(let i=0;i<all.length;i+=16){
      const x=all[i+12],h=all[i+13],n=-all[i+14]
      const id=key+'/'+(type==='Grain'?floor(x/4)+':'+floor(n/4):x.toFixed(2)+':'+n.toFixed(2))
      let obj=fixtures.get(id)
      if(!obj){
        const scale=type==='Prop_Fir'?all[i+5]/6.32:1
        const plot=type==='Prop_Fir'?null:plotAt(x,n)||plotAt(x+Math.sign(x)*.25,n)
        const yaw=Math.atan2(-all[i+2],all[i])
        obj={key:id,x,n,h,scale,yaw,plot,kind:type,thin:true,rows:[],height:type==='Prop_Fir'?all[i+5]:1,
          radius:type==='Prop_Fir'?.4:type==='Grain'?1.33:.76,hidden:false,
          hide(hidden){
           if(this.hidden===hidden)return
           this.hidden=hidden
           for(const [j,y] of this.rows)all[j]=hidden?-150:y
           dirtyCarriers.add(c)
          }}
        fixtures.set(id,obj)
      }
      obj.rows.push([i+13,h])
    }
  }
  function gather(i, j) {
    epoch++;fixtures.clear()
    for (const [key, c] of carriers) {
      const parts = []
      let total = 0
      for (const t of chunks.values()) {
        if (c.near && max(abs(t.a - i), abs(t.b - j)) > 1) continue
        const part = t.sets[key]
        if (!part) continue
        parts.push(part)
        total += part.length
      }
      if (!total) {
        for (const m of c.meshes) m.setEnabled(false)
        continue
      }
      const all = new Float32Array(total)
      let o = 0
      for (const part of parts) {
        all.set(part, o)
        o += part.length
      }
      register(key,c,all)
      for (const m of c.meshes) {
        m.thinInstanceSetBuffer('matrix', all, 16, !['Baumsaum','Birken','Grain','Hedge'].includes(key))
        m.setEnabled(true)
      }
    }
  }
  // New tiles are built one per frame, nearest first. Crossing a tile border used to
  // build five tiles at once and stalled a frame for 15 to 25 ms.
  let last = '',
    queue = [],
    centre = [0, 0],
    primed = false
  function stream(x, n) {
    const i = floor(x / size),
      j = floor(n / size)
    const key = i + ',' + j
    if (key !== last) {
      last = key
      centre = [i, j]
      for (const [k, t] of chunks)
        if (abs(t.a - i) > 2 || abs(t.b - j) > 2) {
          t.meshes.forEach((m) => m.dispose())
          chunks.delete(k)
        }
      queue = []
      for (let u = i - 2; u <= i + 2; u++)
        for (let v = j - 2; v <= j + 2; v++) if (!chunks.has(u + ',' + v)) queue.push([u, v])
      queue.sort((p, q) => max(abs(p[0] - i), abs(p[1] - j)) - max(abs(q[0] - i), abs(q[1] - j)))
      if (!primed) {
        for (const [u, v] of queue) chunks.set(u + ',' + v, tile(u, v))
        queue = []
        primed = true
      }
      gather(i, j)
      sun.invalidate?.()
      return
    }
    if (!queue.length) return
    const [u, v] = queue.shift()
    chunks.set(u + ',' + v, tile(u, v))
    gather(...centre)
    sun.invalidate?.()
  }
  return {
    stream,fixtures,bed,get epoch(){return epoch},
    refreshFixtures(){
      for(const c of dirtyCarriers)for(const m of c.meshes)m.thinInstanceBufferUpdated('matrix')
      dirtyCarriers.clear()
    },
    relief,
    walkHeight(x,n){
      const y=relief(x,n),snow=climate.state.schnee
      return Math.max(y+snow*.073,climate.state.frozen?climate.state.level:-100)
    },
    limit,
    plotAt,
    update(night, t, seconds = 0) {
      const w = climate.state
      update(night,t,w['trübung'],w.storm,w.flash)
      const force=w.wind??.25
      wind.time=gust.time=crown.time=seconds
      wind.strength=1+2*force;gust.strength=.6+1.12*force;crown.strength=.005+.029*force
      meadow.diffuseColor.set(w.wiese[0], w.wiese[1], w.wiese[2])
    },
    carriers,
  }
}

import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { Vector3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js'
import '@babylonjs/core/Meshes/thinInstanceMesh.js'

const { abs, min, max, hypot, sin, cos, PI, floor } = Math
const clip = (t) => min(1, max(0, t))
const smooth = (t) => t * t * (3 - 2 * t)
const lerp = (a, b, t) => a + (b - a) * t
const hash = (x, y) => {
  const a = sin(x * 157.3 + y * 491.7) * 43758.5453
  return a - floor(a)
}
// Perlin gradients shared by the terrain and walking surface.
function perlin(x, z) {
  const i = floor(x),
    j = floor(z),
    u = x - i,
    v = z - j
  const dot = (a, b) => {
    const t = hash(a, b) * PI * 2
    return cos(t) * (x - a) + sin(t) * (z - b)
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
 sky=mix(sky,mix(vec3(.94,.93,.89),amber,dusk*.69),smoothstep(.41,.72,c)*.79);
 sky+=vec3(1.,.72,.38)*pow(hot,24.)*.84+vec3(1.,.93,.84)*pow(hot,2300.)*4.;
 float star=step(.998,hash(floor((d.xy+d.z)*580.)))*smoothstep(0.,.36,h);
 vec3 moonlight=vec3(.043,.061,.106)*(.77+c)+vec3(star*.6);
 gl_FragColor=vec4(mix(sky,moonlight,night),1.);}`,
    },
    { attributes: ['position'], uniforms: ['worldViewProjection', 'night', 'hour'] },
  )
  shader.backFaceCulling = false
  sky.material = shader
  return (n, t) => {
    shader.setFloat('night', n)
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

export function landscape(scene, surfaces, sun, library, snapshot, manager, fast) {
  let state = 49575 + snapshot.site.x * 31 + snapshot.site.z
  const rng = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const update = firmament(scene)
  const plain = new StandardMaterial('Laub und Gräser', scene)
  plain.specularColor.setAll(0.02)
  plain.emissiveColor.set(0.024, 0.024, 0.009)
  plain.twoSidedLighting = false
  plain.backFaceCulling = false
  const gravel = new PBRMaterial('M_Stone_Rough', scene)
  gravel.metallic = 0
  gravel.backFaceCulling = false
  gravel.twoSidedLighting = true
  surfaces.apply(gravel)
  const soil = new PBRMaterial('M_Erde', scene)
  soil.metallic = 0
  soil.backFaceCulling = false
  soil.twoSidedLighting = true
  surfaces.apply(soil, 4)
  const tufts = new Geometry(),
    pine = new Geometry(),
    twigs = new Geometry(),
    bush = new Geometry(),
    stone = new Geometry(),
    blooms = new Geometry()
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
      [0.215 + 0.108 * rng(), 0.306 + rng() * 0.13, 0.063],
    )
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 2.377
    blooms.blade(0, 0, 0, a, 0.34, 0.6, 0.078, [0.16, 0.22, 0.048])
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
  pine.rod(0, 0, 0, 0.012, 1, 0.014, 0.026, 0.002, brown, 8)
  for (let i = 0; i < 65; i++) {
    const a = 2.399 * i,
      y = 0.147 + i * 0.0127,
      r = (1.03 - y) * (0.216 + rng() * 0.14)
    const x = r * cos(a),
      z = r * sin(a)
    const c = [0.086 + rng() * 0.043, 0.18 + 0.07 * rng(), 0.106]
    pine.blade(0.008, y, 0.006, a, r, 0.005 - r * 0.12, 0.34 * r, c)
    for (const s of [-1, 1])
      pine.blade(0.27 * x, y, 0.27 * z, a + s * 0.37, 0.69 * r, -r * 0.23, 0.258 * r, c)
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
  function relief(x, n) {
    const h = lot(x, n)
    const shoulder = h ? clip(max(abs(x - h.x) - 5.25, abs(n - h.z) - 6.75) / 2.1) : 1
    const wild = clip(max(abs(x) - core, abs(n) - core * 1.35) / 31)
    return (
      -0.048 +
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
    )
    if (!h) return road
    const side = h.face * (n - h.z)
    return min(road, hypot(1.48 * (x - h.x - 2 * h.face), max(0, side + 4)), abs(side + 7.82) * 1.62)
  }
  const tint = {
    wheat: [0.61, 0.425, 0.115],
    barley: [0.58, 0.356, 0.072],
    cattle: [0.19, 0.336, 0.098],
    fruit: [0.25, 0.27, 0.078],
    wine: [0.34, 0.23, 0.09],
    timber: [0.105, 0.206, 0.068],
    ore: [0.32, 0.293, 0.255],
  }
  const chunks = new Map(),
    size = 40
  function tile(a, b) {
    const tiles = []
    state = (((a * 17149) ^ (b * 93911) ^ (snapshot.site.x * 31 + snapshot.site.z)) >>> 0) + 1
    const sx = a * size,
      sn = b * size
    function scatter(shape, group, key, mat = plain, cast = false) {
      if (!group.length) return
      const mesh = shape.mesh(scene, key, mat)
      const array = new Float32Array(16 * group.length)
      group.forEach(([x, n, y, s, h = s, r = s, yaw = 2 * PI * rng()], i) => {
        Matrix.Compose(
          new Vector3(s, h, r),
          Quaternion.RotationYawPitchRoll(yaw, 0, 0),
          new Vector3(x, y, -n),
        ).copyToArray(array, i * 16)
      })
      mesh.thinInstanceSetBuffer('matrix', array, 16, true)
      if (cast) sun.shadow.addShadowCaster(mesh, false)
      tiles.push(mesh)
      return mesh
    }

    function batch(kind, group) {
      if (!group.length) return
      const matrix = new Float32Array(group.length * 16)
      group.forEach(([x, n, y, s, h = s, r = s, yaw = 0], i) =>
        Matrix.Compose(
          new Vector3(s, h, r),
          Quaternion.RotationYawPitchRoll(yaw, 0, 0),
          new Vector3(x, y, -n),
        ).copyToArray(matrix, i * 16),
      )
      for (const src of library.get(kind)) {
        const mesh = src.clone(kind + a + '_' + b, null, true)
        // A shared Babylon geometry would let the last tile overwrite all earlier matrix buffers.
        mesh.makeGeometryUnique()
        mesh.isVisible = true
        mesh.isPickable = false
        mesh.thinInstanceSetBuffer('matrix', matrix, 16, true)
        tiles.push(mesh)
      }
    }
    const groundModel = new Geometry(),
      div = fast ? 50 : 68
    for (let j = 0; j <= div; j++)
      for (let i = 0; i <= div; i++) {
        const x = sx + (size * i) / div,
          n = sn + (size * j) / div,
          k = j * (div + 1) + i
        const land = plotAt(x, n)
        const d =
          lane(x, n) + 0.18 * sin(x * 2 + cos(n * 6)) + 0.41 * perlin(x * 0.72, n * 0.72) + 0.19 * rng()
        const trail = clip(1.9 - d),
          rut = clip(1.8 - abs(d - 0.54) * 6) * trail
        const wet = clip(0.31 + perlin(x * 0.32, n * 0.32) * 1.13 + rut * 0.33)
        const moss = tint[land?.good] || [0.216, 0.256, 0.077]
        const albedo = moss.map(
          (c, r) => lerp(c, [0.55, 0.322, 0.172][r], trail) * (0.91 + 0.38 * rng() - 0.56 * wet),
        )
        groundModel.v(x, relief(x, n) - 0.02 - 0.015 * rut, -n, albedo)
        groundModel.uv[k * 2] = x * 0.48
        groundModel.uv[k * 2 + 1] = n * 0.48
        if (i < div && j < div)
          groundModel.idx.push(k, k + 1, k + div + 1, k + 1, k + div + 2, k + div + 1)
      }
    tiles.push(groundModel.mesh(scene, 'Trift ' + a + '/' + b, soil))
    const grass = [],
      fir = [],
      flowers = [],
      bushes = [],
      pebbles = [],
      branches = [],
      wheat = [],
      rails = []

    for (let i = 0; i < (fast ? 890 : 2020); i++) {
      const x = sx + rng() * size,
        n = sn + rng() * size,
        h = lot(x, n)
      if (h && abs(x - h.x) < 5.09 && abs(n - h.z) < 4.1) continue
      const y = relief(x, n),
        d = lane(x, n),
        land = plotAt(x, n)
      if (d < 1.38) {
        if (i % 5 === 0) pebbles.push([x, n, y - 0.031, 0.021 + rng() * 0.086, 0.027, 0.077])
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
        (forest && i % 13 === 0) ||
        (wild && i % 47 === 0) ||
        (land?.good === 'fruit' && i % 59 === 0)
      ) {
        const scale = 3.88 + rng() * 8.05
        fir.push([x, n, y - 0.21, scale, scale, scale])
      } else if (i % 35 === 0 && land?.good !== 'cattle')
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
    const vines = new Geometry()
    for (const h of manager.homes.filter(
      (h) => h.x >= sx && h.x < sx + size && h.z >= sn && h.z < sn + size,
    ))
      for (const at of [0.08, 3.9, 8.19, 9.64]) {
        const height = 1.6 + rng() * 4.68
        for (let j = 0; j < 3; j++) {
          let previous = null
          const phase = rng() * 6
          for (let i = 0; i < height * 10; i++) {
            const y = i / 10,
              x = h.x + h.face * (at - 5) + 0.18 * sin(y * 2 + phase) + 0.073 * j,
              z = -h.z + h.face * (4.183 + 0.039 * rng())
            if (previous) vines.rod(...previous, x, y, z, 0.009, 0.006, [0.164, 0.106, 0.045], 4)
            previous = [x, y, z]
            const k = i * 2.39
            const leaf = [0.115 + rng() * 0.084, 0.159 + rng() * 0.187, 0.023]
            vines.blade(x, y, z, k, 0.191, -0.091, 0.056, leaf)
            vines.blade(x, y, z, k + 1.63, 0.143, 0.06, 0.062, leaf)
          }
        }
      }
    if (vines.pos.length) tiles.push(vines.mesh(scene, 'Efeuranken', plain))

    scatter(tufts, grass, 'Gräser')
    scatter(blooms, flowers, 'Blüten')
    scatter(twigs, branches, 'Äste')
    scatter(stone, pebbles, 'Kiesel', gravel)
    scatter(pine, fir, 'Baumsaum')
    scatter(bush, bushes, 'Gebüsch')
    batch('Grain', wheat)
    batch('Hedge', rails)
    return tiles
  }
  let last = ''
  function stream(x, n) {
    const i = floor(x / size),
      j = floor(n / size)
    const key = i + ',' + j
    if (key === last) return
    last = key
    for (const [k, list] of chunks) {
      const [u, v] = k.split(',').map(Number)
      if (abs(u - i) > 2 || abs(v - j) > 2) {
        list.forEach((m) => m.dispose())
        chunks.delete(k)
      }
    }
    for (let u = i - 2; u <= i + 2; u++)
      for (let v = j - 2; v <= j + 2; v++) {
        const k = u + ',' + v
        if (!chunks.has(k)) chunks.set(k, tile(u, v))
      }
  }
  return { stream, relief, limit, plotAt, update }
}

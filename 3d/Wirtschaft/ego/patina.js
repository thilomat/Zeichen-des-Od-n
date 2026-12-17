import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js'

// Noise in world space. Both plugins carry their own copy with their own prefix, a material
// never has both.
const noise = (p) => `
float ${p}Hash(vec2 q){vec3 r=fract(vec3(q.xyx)*vec3(.1031,.103,.0973));r+=dot(r,r.yzx+33.33);return fract((r.x+r.y)*r.z);}
float ${p}Noise(vec2 q){vec2 i=floor(q);vec2 f=fract(q);f=f*f*(3.-2.*f);
 return mix(mix(${p}Hash(i),${p}Hash(i+vec2(1,0)),f.x),mix(${p}Hash(i+vec2(0,1)),${p}Hash(i+1.),f.x),f.y);}
float ${p}Fbm(vec2 q){return .55*${p}Noise(q)+.3*${p}Noise(q*2.13+7.1)+.15*${p}Noise(q*4.37-3.3);}
`

// How strongly each finish weathers: moss on top, moss in the damp zone, wet gloss on top,
// snow on top | rising damp, mud splashes, rain streaks, variation between houses.
export const FINISH = {
  roof: [[1, 0, 1, 1], [0, 0, 0.35, 1]],
  stone: [[0.15, 0.9, 0.94, 0], [1, 1, 0.9, 1]],
  plaster: [[0, 0.4, 0, 0], [1, 1, 1, 1]],
  wood: [[0, 0.3, 0.74, 0], [0.8, 0.4, 0.5, 1]],
}

// Weathering of the houses in world space: rising damp, mud splashes along the base, rain
// streaks, moss, wet gloss and snow. Interiors share the finishes, so moss, wet gloss and snow
// only go on roofs, the floor never gets mud.
export class Patina extends MaterialPluginBase {
  constructor(material, climate, finish) {
    super(material, 'Patina', 220, { PATINA: false })
    this.climate = climate
    this.finish = finish
    this._enable(true)
    // The glTF material may already carry compiled defines. Without this the plugin stays silent.
    this.markAllDefinesAsDirty()
  }
  getClassName() {
    return 'Patina'
  }
  prepareDefines(defines) {
    defines.PATINA = true
  }
  getUniforms() {
    return {
      ubo: [
        { name: 'patW', size: 4, type: 'vec4' },
        { name: 'patA', size: 4, type: 'vec4' },
        { name: 'patB', size: 4, type: 'vec4' },
      ],
      vertex:'#ifdef PATINA\nuniform vec4 patW;uniform vec4 patA;\n#endif\n',
      fragment: '#ifdef PATINA\nuniform vec4 patW;uniform vec4 patA;uniform vec4 patB;\n#endif\n',
    }
  }
  bindForSubMesh(ubo) {
    const w = this.climate.state,
      [a, b] = this.finish
    ubo.updateFloat4('patW', w['nässe'], w.moos, w.dreck, w.schnee)
    ubo.updateFloat4('patA', a[0], a[1], a[2], a[3])
    ubo.updateFloat4('patB', b[0], b[1], b[2], b[3])
  }
  getCustomCode(type) {
    if (type==='vertex')return {CUSTOM_VERTEX_UPDATE_WORLDPOS:`
#ifdef PATINA
worldPos.y+=patW.w*patA.w*(.115+.025*sin(worldPos.x*3.1)*cos(worldPos.z*2.7));
#endif
`}
    if (type !== 'fragment') return null
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: '#ifdef PATINA\n' + noise('pat') + '#endif\n',
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
#ifdef PATINA
{
  vec3 pW = vPositionW;
  vec3 pN = normalize(vNormalW);
  float pUp = clamp(pN.y, 0., 1.);
  float pSide = 1. - abs(pN.y);
  float pAge = patHash(floor(pW.xz / 9.7) + 3.1);
  float pEdge = patFbm(pW.xz * 2.3 + pW.y * 1.1) - .5;
  float pDamp = (1. - smoothstep(.45, 1.5, pW.y + pEdge * .6)) * pSide * patB.x;
  float pSplash = (1. - smoothstep(.05, .55, pW.y + pEdge * .35)) * pSide * patB.y * patW.z;
  float pBlotch = patFbm(pW.xz * .45 + vec2(pW.y * .6, -pW.y * .4)) - .5;
  float pStreak = smoothstep(.5, .92, patFbm(vec2(dot(pW.xz, vec2(.83, .55)) * 4.1, pW.y * .32))) * pSide * patB.z * patW.z;
  float pMoss = smoothstep(.42, .78, patFbm(pW.xz * 1.7 + pW.y * 2.3)) * (pUp * patA.x + pDamp * patA.y) * patW.y;
  vec3 pA = surfaceAlbedo;
  float pL = dot(pA, vec3(.3, .59, .11));
  // Weathered: greyer, greener and darker overall, in large uneven patches.
  float pDirt = patFbm(pW.xz * .9 + vec2(pW.y * .7, pW.y * .3));
  pA = mix(pA, vec3(pL) * vec3(.88, .89, .8), .38 * patB.z * patW.z);
  pA *= mix(1., .72 + .26 * pDirt, patW.z * patB.z);
  pA = mix(pA, vec3(pL) * vec3(.82, .78, .7), pDamp * .45);
  pA *= 1. - pDamp * (.3 + .35 * patW.x);
  pA = mix(pA, vec3(.07, .05, .033), pSplash * (.55 + .3 * patW.x));
  pA *= 1. - pStreak * (.45 + .4 * pAge * patB.w);
  pA *= (1. + (pAge - .5) * .26 * patB.w) * (1. + pBlotch * .38 * patB.z);
  pA = mix(pA, pA * vec3(1.04, .97, .86), .5 * patW.z * patB.z);
  pA = mix(pA, vec3(.05, .072, .024), pMoss * (.5 + .3 * pAge));
  pA *= 1. - patW.x * .2 * pUp * patA.z;
  float pSnow = patW.w * patA.w * smoothstep(.45, .8, pUp + .3 * (patFbm(pW.xz * 1.9) - .5));
  surfaceAlbedo = mix(pA, vec3(.8, .83, .88), pSnow);
}
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: `
#ifdef PATINA
metallicRoughness.g *= 1. - .5 * patW.x * patA.z * clamp(normalize(vNormalW).y, 0., 1.);
#endif
`,
    }
  }
}

// Ground: meadow from the albedo texture, mud from a second texture, chosen per vertex.
// Attribute boden = (mud, wheel rut, puddle spot). Puddles grow with wetness, lie flat,
// shine and mirror the same sky gradient as the sky dome.
export class Boden extends MaterialPluginBase {
  constructor(material, climate, mud) {
    super(material, 'Boden', 230, { BODEN: false })
    this.climate = climate
    this.mud = mud
    this._enable(true)
    this.markAllDefinesAsDirty()
  }
  getClassName() {
    return 'Boden'
  }
  prepareDefines(defines) {
    defines.BODEN = true
  }
  getAttributes(attributes) {
    attributes.push('boden')
  }
  getSamplers(samplers) {
    samplers.push('matschSampler')
  }
  isReadyForSubMesh() {
    return this.mud.isReady()
  }
  hasTexture(texture) {
    return texture === this.mud
  }
  getActiveTextures(list) {
    list.push(this.mud)
  }
  getUniforms() {
    return {
      ubo: [
        { name: 'bodW', size: 4, type: 'vec4' },
        { name: 'bodS', size: 4, type: 'vec4' },
        { name: 'bodWiese', size: 4, type: 'vec4' },
      ],
      vertex:'#ifdef BODEN\nuniform vec4 bodW;\n#endif\n',
      fragment: '#ifdef BODEN\nuniform vec4 bodW;uniform vec4 bodS;uniform vec4 bodWiese;\n#endif\n',
    }
  }
  bindForSubMesh(ubo) {
    const w = this.climate.state,
      g = w.wiese
    ubo.updateFloat4('bodW', w['nässe'], w.laub, w.schnee, w.dreck)
    ubo.updateFloat4('bodS', w.stunde, w.nacht, w['trübung'], w.sekunden)
    ubo.updateFloat4('bodWiese', g[0], g[1], g[2], 0)
    ubo.setTexture('matschSampler', this.mud)
  }
  getCustomCode(type) {
    if (type === 'vertex')
      return {
        CUSTOM_VERTEX_DEFINITIONS: '#ifdef BODEN\nattribute vec3 boden;\nvarying vec3 vBoden;\n#endif\n',
        CUSTOM_VERTEX_UPDATE_WORLDPOS:`
#ifdef BODEN
worldPos.y+=bodW.z*(.09+.025*sin(worldPos.x*1.72)*cos(worldPos.z*1.47)+.08*smoothstep(0.,5.,worldPos.y))*(1.-.44*boden.x);
#endif
`,
        CUSTOM_VERTEX_MAIN_END: '#ifdef BODEN\nvBoden = boden;\n#endif\n',
      }
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef BODEN
varying vec3 vBoden;
uniform sampler2D matschSampler;
${noise('bod')}
float bodWater() {
  float wobble = (bodFbm(vPositionW.xz * 1.9) - .5) * .34 + (bodNoise(vPositionW.xz * 7.3) - .5) * .08;
  return (smoothstep(.6, .95, vBoden.z + wobble) * (.35 + .75 * bodW.x) + .45 * vBoden.y * bodW.x + wobble * .3)
    * smoothstep(.45, .85, vBoden.x) * step(.03, bodW.x) * (1. - bodW.z);
}
float bodPuddle() { return smoothstep(.56, .7, bodWater()); }
float bodRim() { return smoothstep(.4, .58, bodWater()); }
vec3 bodSky(vec3 d) {
  float h = max(.001, d.y);
  vec3 sun = normalize(vec3(cos(bodS.x), sin(bodS.x), .594));
  float hot = max(0., dot(d, sun));
  vec3 c = mix(vec3(.86, .814, .666), vec3(.089, .236, .387), sqrt(h));
  c = mix(c, vec3(.6, .62, .64), bodS.z * .7);
  c += vec3(1., .72, .38) * pow(hot, 24.) * .84 * (1. - .7 * bodS.z);
  return mix(c, vec3(.043, .061, .106), bodS.y);
}
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
#ifdef BODEN
float bodenPfuetze = bodPuddle();
{
  vec2 bUv = vPositionW.xz * .29;
  vec3 bMud = mix(toLinearSpace(texture2D(matschSampler, bUv).rgb),
    toLinearSpace(texture2D(matschSampler, bUv * .37 + .21).rgb), .45);
  bMud *= vec3(1.78, 1.24, .9) * (1.24 - .42 * bodW.x) * (1. - .3 * vBoden.y);
  vec3 bMeadow = surfaceAlbedo * bodWiese.rgb;
  float bLeaf = smoothstep(.58, .82, bodNoise(vPositionW.xz * 2.7)) * bodW.y;
  bMeadow = mix(bMeadow, vec3(.2, .085, .03), bLeaf * .6);
  vec3 bA = mix(bMeadow, bMud, vBoden.x);
  bA *= 1. - bodRim() * .3 - bodenPfuetze * .5;
  float bDrift = bodFbm(vPositionW.xz * 1.7) + .25 * bodNoise(vPositionW.xz * 12.);
  float bSnow = smoothstep(.22, .89, bodW.z * (1. + .24 * smoothstep(0., 4., vPositionW.y)) + .58 * (bDrift - .5) - .16 * vBoden.x - .32 * vBoden.y);
  surfaceAlbedo = mix(bA, vec3(.78, .81, .86), bSnow);
  normalW = normalize(mix(normalW, normalize(vNormalW), max(.57*bSnow,bodenPfuetze)));
}
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: `
#ifdef BODEN
metallicRoughness.g = mix(mix(metallicRoughness.g * (1. - .4 * bodW.x * vBoden.x), .3, bodRim()), .05, bodPuddle());
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
#ifdef BODEN
if (bodenPfuetze > .001) {
  vec3 bUp = vec3(0., 1., 0.);
  float bF = .03 + .97 * pow(1. - max(dot(viewDirectionW, bUp), 0.), 5.);
  // Murky water: dim sky, a little brown, broken up by small ripples.
  float bRipple = .78 + .22 * bodNoise(vPositionW.xz * 9. + vec2(bodS.w * 1.3, bodS.w * .7));
  vec3 bMirror = bodSky(reflect(-viewDirectionW, bUp)) * .36 * bRipple + vec3(.03, .022, .013);
  finalColor.rgb = mix(finalColor.rgb, bMirror, min(.8, bF * 1.15) * bodenPfuetze);
}
#endif
`,
    }
  }
}

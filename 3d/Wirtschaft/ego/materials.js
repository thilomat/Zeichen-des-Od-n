import { NoiseProceduralTexture } from '@babylonjs/core/Materials/Textures/Procedurals/noiseProceduralTexture.js'
import { ProceduralTexture } from '@babylonjs/core/Materials/Textures/Procedurals/proceduralTexture.js'
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore.js'
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js'

// CC0 photo textures of the main game in ../Texturen (Poly Haven). The offline build embeds
// them as data URLs in EGO_TEXTURES, studio.mjs copies them next to Siedlung.html otherwise.
export function picture(scene, name) {
  const url = globalThis.EGO_TEXTURES?.[name] || './Texturen/' + name
  const texture = new Texture(url, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE)
  texture.anisotropicFilteringLevel = 8
  return texture
}

// All coordinates are periodic. The same scalar height field drives colour, tangent normals and roughness.
// mapIndex 0 = linear albedo multiplier, 1 = tangent normal, 2 = AO / perceptual roughness / metallic.
ShaderStore.ShadersStore.weavePixelShader = `
precision highp float;
varying vec2 vUV;
uniform sampler2D seedField;
uniform float style, mapIndex, resolution;
float hash(vec2 p) {
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float band(vec2 p,vec2 frequency){
 vec2 f=p*frequency;vec2 a=floor(f);vec2 b=fract(f);
 b=b*b*(3.-2.*b);
 return mix(mix(hash(mod(a,frequency)),hash(mod(a+vec2(1,0),frequency)),b.x),
     mix(hash(mod(a+vec2(0,1),frequency)),hash(mod(a+1.,frequency)),b.x),b.y);
}
float n(vec2 p,float f){return band(p,vec2(f));}
void main(){
 vec2 uv=vUV;
 float fibre=n(uv,213.);
 float dust=hash(floor(uv*resolution));
 float seed=texture2D(seedField,vec2(.5)+vec2(.47)*sin(uv*6.2831853)).r;
 float wet=.6*n(uv,5.)+.4*seed;
 float a=n(uv,19.);
 float mid=n(uv,65.);
 float relief=0.;vec3 tint=vec3(1.);
 float rough=.64;
 if(style<.5){
   // Quarter-sawn boards with eye-shaped knots, checking and dark spring growth.
   vec2 knot=fract(uv*vec2(2.,3.)+vec2(.18,.32))-.5;
   knot*=vec2(1.0,1.67);
   float d=length(knot);
   float k=exp(-19.*d*d);
   float wave=uv.y+.009*band(uv,vec2(4.,14.))+.019*wet+.146*k*knot.y;
   float ring=.5+.5*sin(6.283185*wave*61.+k*8.*sin(d*55.));
   float grit=band(vec2(uv.x,wave),vec2(8.,205.));
   float split=smoothstep(.72,.92,band(vec2(uv.x,wave),vec2(8.,405.)));
   float growth=pow(ring,6.);
   float scar=1.-smoothstep(.028,.116,d);
   relief=grit*.39+.15*ring+.15*dust+.12*mid-.32*split-.16*scar;
   tint=vec3(.42+grit*.41+.14*wet+.12*dust-.23*growth-.32*split-.27*scar);
   tint.gb*=.82+.19*mid;
   rough=.51+.22*grit+.18*wet;
 }else if(style<1.5){
   float pit=1.-smoothstep(.14,.28,fibre);
   float seam=abs(n(uv+vec2(mid*.014),8.)-.445);
   float oxide=smoothstep(.54,.84,wet+.15*mid);
   relief=.32*a+.3*mid+.32*fibre+.18*dust-.48*pit-.16*(1.-smoothstep(.0,.021,seam));
   tint=mix(vec3(.85,.89,.97),vec3(.72,.616,.435),oxide)*(.27+.6*relief+.31*dust);
   rough=.64+.29*mid-.14*wet;
 }else if(style<2.5){
   vec2 q=uv*6.283185*112.;
   float stitch=sin(q.x)*cos(q.y)*.5+.5;
   relief=.37*stitch+.17*mid+.19*dust+.16*sin(q.x*2.+cos(q.y));
   tint=vec3(.52+.28*stitch+.14*dust+.08*wet);rough=.74+.21*stitch;
 }else if(style<3.5){
   float rust=smoothstep(.56,.76,.39*wet+.38*mid+.36*fibre);
   relief=.17*mid+.25*dust-.24*rust;
   tint=mix(vec3(.61+.32*fibre),vec3(.75,.31,.16),rust);
   rough=.27+.43*rust+.19*dust;
 }else if(style<4.5){
   float gravel=.33*mid+.4*fibre+.2*dust;
   relief=.25*a+.52*gravel+.13*wet;
   tint=vec3(.22+.94*gravel+.15*a);
   rough=.48+.31*a+.17*fibre;
 }else{
   // Turf for the ground: crossing blades, clumps and a few bare specks. Low contrast,
   // so the vertex colours of meadow, field and path still decide the look.
   float s1=band(uv+vec2(.021*mid,0.),vec2(128.,32.));
   float s2=band(uv.yx+vec2(.017*a,0.),vec2(128.,32.));
   float blades=max(s1,s2);
   float clump=n(uv,16.);
   float speck=smoothstep(.8,.97,band(uv,vec2(64.)));
   relief=.5*blades+.28*clump+.12*dust-.34*speck;
   tint=vec3(.8+.3*blades+.12*clump-.3*speck);
   tint.r*=1.+.08*speck;
   rough=.8+.14*clump;
 }
 vec3 normal=normalize(vec3(-dFdx(relief)*1.59,-dFdy(relief)*1.59,1.));
 vec3 orm=vec3(clamp(.84+.25*relief,0.,1.),clamp(rough,.09,.98),1.);
 gl_FragColor=vec4(mapIndex<.5?tint:mapIndex<1.5?normal*.5+.5:orm,1.);
}`
export function createSurfaces(scene, low) {
  const source = new NoiseProceduralTexture('Faserverlauf', 256, scene)
  source.octaves = 6
  source.animationSpeedFactor = 0
  source.persistence = 0.61
  source.brightness = 0.52
  source.refreshRate = 0
  const sets = new Map()
  function get(kind) {
    if (sets.has(kind)) return sets.get(kind)
    const size = low ? 512 : 1024
    const maps = [0, 1, 2].map((channel) => {
      const tex = new ProceduralTexture(
        'Oberfläche ' + kind + ' / ' + channel,
        size,
        'weave',
        scene,
        null,
        true,
      )
      tex.setFloat('style', kind).setFloat('resolution', size).setFloat('mapIndex', channel)
      tex.setTexture('seedField', source)
      tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE
      tex.gammaSpace = false
      tex.refreshRate = 0
      tex.anisotropicFilteringLevel = 4
      return tex
    })
    sets.set(kind, maps)
    return maps
  }
  function apply(m, force) {
    const name = m.name
    const kind =
      force ??
      (/Wood|Roof|Hide|Shoes/.test(name)
        ? 0
        : /Stone|Mortar|Lime/.test(name)
          ? 1
          : /Cloth|Damask|Linen|Hair|Vellum/.test(name)
            ? 2
            : /Iron|Brass|Copper|Buckle|Embroidery/.test(name)
              ? 3
              : /Skin/.test(name)
                ? 4
                : -1)
    if (kind === -1) return m
    const [albedo, normal, orm] = get(kind)
    if (!name.includes('Skin')) m.albedoTexture = albedo
    m.bumpTexture = normal
    m.metallicTexture = orm
    m.useRoughnessFromMetallicTextureAlpha = false
    m.useRoughnessFromMetallicTextureGreen = true
    m.useMetallnessFromMetallicTextureBlue = true
    m.useAmbientOcclusionFromMetallicTextureRed = true
    m.roughness = kind === 3 ? 0.89 : 1
    if (kind === 5 && m.bumpTexture) m.bumpTexture.level = 0.7
    m.invertNormalMapX = false
    m.invertNormalMapY = true
    return m
  }
  return { source, sets, apply }
}

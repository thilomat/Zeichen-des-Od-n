import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js'

// Lets grass, flowers and grain sway. The bend grows with the height above the tuft's
// base, slow gusts travel across the world, so neighbouring tufts move together.
export class Wind extends MaterialPluginBase {
  constructor(material, strength = 1) {
    super(material, 'Wind', 210, { WIND: false })
    this.time = 0
    this.strength = strength
    this._enable(true)
    this.markAllDefinesAsDirty()
  }
  getClassName() {
    return 'Wind'
  }
  prepareDefines(defines) {
    defines.WIND = true
  }
  getUniforms() {
    return {
      ubo: [
        { name: 'windTime', size: 1, type: 'float' },
        { name: 'windStrength', size: 1, type: 'float' },
      ],
      vertex: '#ifdef WIND\nuniform float windTime;\nuniform float windStrength;\n#endif\n',
    }
  }
  bindForSubMesh(ubo) {
    ubo.updateFloat('windTime', this.time)
    ubo.updateFloat('windStrength', this.strength)
  }
  getCustomCode(type) {
    if (type !== 'vertex') return null
    return {
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef WIND
  float windLift = max(0.0, positionUpdated.y) * length(finalWorld[1].xyz);
  float windGust = sin(windTime * 1.6 + worldPos.x * 0.31 + worldPos.z * 0.19) * 0.65
    + sin(windTime * 3.7 + worldPos.x * 1.7 - worldPos.z * 0.9) * 0.22;
  worldPos.xz += vec2(0.83, 0.47) * (windGust + 0.35) * windLift * windLift * 0.32 * windStrength;
#endif
`,
    }
  }
}

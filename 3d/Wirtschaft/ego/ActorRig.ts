import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader.js'
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import type { Scene } from '@babylonjs/core/scene.js'
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js'
import type { AssetContainer } from '@babylonjs/core/assetContainer.js'

class Layer {
  clips = new Map<string, AnimationGroup>()
  weights = new Map<AnimationGroup, number>()
  current = ''
  play(name: string, dt: number, rate: number, once: boolean) {
    const next = this.clips.get(name)
    if (!next) throw Error('Clip fehlt · ' + name)
    if (name !== this.current) {
      this.current = name
      next.start(!once, rate)
      this.weights.set(next, 0)
    }
    next.speedRatio = rate
    for (const [clip, prev] of this.weights) {
      const weight = prev + ((next === clip ? 1 : 0) - prev) * (1 - Math.exp(-dt * 21))
      if (clip !== next && weight < 0.008) {
        clip.stop()
        this.weights.delete(clip)
        continue
      }
      this.weights.set(clip, weight)
      clip.setWeightForAllAnimatables(weight)
    }
  }
}
export async function model(scene: Scene, file: string) {
  const src = (globalThis as typeof globalThis & { EGO_MODULES?: { models: Record<string, string> } })
    .EGO_MODULES?.models[file]
  return SceneLoader.LoadAssetContainerAsync(
    src ? '' : './assets/modules/',
    src ? Uint8Array.from(atob(src), (c) => c.charCodeAt(0)) : file,
    scene,
    undefined,
    '.glb',
  )
}
export class ActorRig {
  root: TransformNode
  meshes: AbstractMesh[]
  lower = new Layer()
  upper = new Layer()
  sockets = new Map<string, TransformNode>()
  sword?: TransformNode
  constructor(
    scene: Scene,
    asset: AssetContainer,
    shadow: ShadowGenerator,
    name: string,
    horse = false,
  ) {
    const inst = asset.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true })
    const root = (this.root = new TransformNode(name, scene))
    for (const node of inst.rootNodes) node.parent = root
    this.meshes = root.getChildMeshes().filter((m) => m.getTotalVertices())
    for (const m of this.meshes) {
      m.receiveShadows = true
      m.isPickable = false
      shadow.addShadowCaster(m, false)
    }
    for (const t of root.getChildTransformNodes())
      if (t.name.startsWith('Socket_')) this.sockets.set(t.name, t)
    for (const source of inst.animationGroups) {
      if (horse) {
        this.lower.clips.set(source.name, source)
        continue
      }
      const below = new AnimationGroup(name + ' / ' + source.name + ' · Beine', scene)
      const above = new AnimationGroup(name + ' / ' + source.name + ' · Arme', scene)
      for (const a of source.targetedAnimations) {
        const group = /Spine|Head|Arm|Forearm|Hand/.test(a.target.name) ? above : below
        group.addTargetedAnimation(a.animation, a.target)
      }
      this.lower.clips.set(source.name, below)
      this.upper.clips.set(source.name, above)
      source.dispose()
    }
    if (!horse) {
      const h = (this.sword = new TransformNode('Schwert', scene))
      h.parent = this.socket('RightHand')
      for (const [y, w, l, c] of [
        [0.4, 0.046, 0.78, '#b3c9cc'],
        [0.01, 0.22, 0.025, '#bc9654'],
        [-0.091, 0.033, 0.181, '#582a16'],
        [-0.18, 0.063, 0.045, '#b49450'],
      ] as const) {
        const part = CreateBox('Klinge', { width: w, height: l, depth: 0.019 }, scene)
        part.parent = h
        part.position.y = y
        part.isPickable = false
        const metal = new StandardMaterial('Stahl', scene)
        metal.diffuseColor = Color3.FromHexString(c).scale(0.57)
        metal.specularColor.set(0.19, 0.2, 0.17)
        part.material = metal
      }
    }
  }
  socket(name: string) {
    const bone = this.sockets.get('Socket_' + name)
    if (!bone) throw Error('Fehlender Anker ' + name)
    return bone
  }
  play(dt: number, base: string, upper = base, speed = 1, once = false) {
    this.lower.play(base, dt, speed, once && upper === base)
    if (this.upper.clips.size) this.upper.play(upper, dt, upper === base ? speed : 1, once)
  }
}

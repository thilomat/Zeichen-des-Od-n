import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import '@babylonjs/core/Animations/animatable.js'
import '@babylonjs/core/Animations/animationGroup.js'

const cloth = ['#33847e', '#aa4b22', '#556230', '#7575a2', '#bc7621', '#973633']
export async function citizens(scene, manager, shadow, surfaces, relief, fast) {
  const templates = await Promise.all(
    ['Adult', 'Child'].map((role) => {
      const file = 'Char_' + role + '.glb',
        embedded = globalThis.EGO_MODULES?.models[file]
      return SceneLoader.LoadAssetContainerAsync(
        embedded ? '' : './assets/modules/',
        embedded ? Uint8Array.from(atob(embedded), (c) => c.charCodeAt(0)) : file,
        scene,
        undefined,
        '.glb',
      )
    }),
  )
  const shade = new StandardMaterial('Standfläche', scene)
  const texture = new DynamicTexture('Kontakt', 64, scene, false)
  const context = texture.getContext(),
    r = context.createRadialGradient(32, 32, 1, 32, 32, 32)
  r.addColorStop(0, 'rgba(12,9,4,.72)')
  r.addColorStop(1, 'rgba(8,5,2,0)')
  context.fillStyle = r
  context.fillRect(0, 0, 64, 64)
  texture.update()
  texture.hasAlpha = true
  shade.diffuseTexture = texture
  shade.useAlphaFromDiffuseTexture = true
  shade.backFaceCulling = false
  const visuals = []
  // Six clothing and hair variants are enough. Every figure used to clone all nine
  // materials, now each variant exists once and all figures share it.
  const finishes = new Map()
  function finish(source, variant) {
    const key = source.uniqueId + '|' + variant
    let m = finishes.get(key)
    if (m) return m
    m = source.clone(source.name + ' ' + variant)
    surfaces.apply(m)
    const name = source.name
    if (name.includes('Tunic') || name.includes('Mantle')) {
      const colour = Color3.FromHexString(cloth[(variant + (name.includes('Mantle') ? 2 : 0)) % 6])
      m.albedoColor = colour.scale(1.34)
    }
    if (name.includes('Hair')) m.albedoColor.scaleInPlace([1, 1.9, 1.7, 0.77, 0.41, 2.4][variant])
    finishes.set(key, m)
    return m
  }
  function create(person, i) {
    const entries = templates[+person.child].instantiateModelsToScene((n) => n, false, {
      doNotInstantiate: true,
    })
    const root = new TransformNode(person.name, scene)
    for (const n of entries.rootNodes) n.parent = root
    const motions = new Map(entries.animationGroups.map((a) => [a.name, a]))
    const meshes = root.getChildMeshes().filter((m) => m.getTotalVertices())
    for (const m of meshes) {
      const name = m.material.name
      const tinted = /Tunic|Mantle|Hair/.test(name)
      m.material = finish(m.material, tinted ? i % 6 : 0)
      m.isPickable = false
      m.receiveShadows = true
      m.alwaysSelectAsActiveMesh = false
      m.doNotSyncBoundingInfo = false
      shadow.addShadowCaster(m, false)
    }
    const contact = CreateDisc(
      'Stand · ' + person.name,
      { radius: person.child ? 0.245 : 0.33, tessellation: 12 },
      scene,
    )
    contact.rotation.x = Math.PI / 2
    contact.material = shade
    contact.isPickable = false
    const box = CreateBox('Gespräch · ' + person.name, { size: 1 }, scene)
    box.isVisible = false
    box.isPickable = true
    const actor = { id: person.id, person, kind: 'NPC', meshes, box, root, entries, motions, contact }
    box.metadata = { ray: true, target: actor }
    visuals.push(actor)
    return actor
  }
  function update(x, n, inside, wagons) {
    const distance = (p) => Math.hypot(p.x - x, p.n - n)
    const close = manager.near.filter(
      (p) =>
        distance(p) < (fast ? 16 : 31) &&
        (!inside || inside === p.home || distance(p) < 9) &&
        (!['Sleep', 'Sit'].includes(p.clip) || inside === p.home || distance(p) < 6),
    )
    for (const w of wagons) if (w.root.isEnabled() && distance(w.driver) < 32) close.push(w.driver)
    close.sort((a, b) => distance(a) - distance(b))
    const desired = new Set(close.slice(0, fast ? 10 : 24))
    for (const v of visuals)
      if (!desired.has(v.person)) {
        v.root.setEnabled(false)
        v.box.setEnabled(false)
        v.contact.setEnabled(false)
        if (v.clip) {
          v.motions.get(v.clip).stop()
          v.clip = null
        }
        v.free = true
      }
    for (const person of desired) {
      let v = visuals.find((o) => o.person === person && !o.free)
      if (!v) {
        v =
          visuals.find((o) => o.free && o.person.child === person.child) ||
          create(person, visuals.length)
        v.free = false
        v.person = person
        v.id = person.id
        v.root.name = person.name
        v.root.setEnabled(true)
        v.box.setEnabled(true)
        v.contact.setEnabled(true)
      }
      const { person: p, root, box, motions } = v
      if (v.clip !== p.clip) {
        const old = motions.get(v.clip),
          next = motions.get(p.clip)
        old?.stop()
        if (!next) throw Error('Fehlender Clip ' + p.clip)
        next.start(true, p.clip === 'Walk' ? 1.08 : 1)
        if (p.clip === 'Idle' || p.clip === 'Sit' || p.clip === 'Work')
          next.goToFrame(next.to * (((p.home.id * 0.19) % 0.65) + (p.child ? 0.27 : 0.03)))
        v.clip = p.clip
      }
      const sleep = p.clip === 'Sleep',
        sit = p.clip === 'Sit'
      const h = p.h + (p.h === 0 && Math.abs(p.n - p.home.z) > 4 ? relief(p.x, p.n) - 0.013 : 0)
      root.position.set(p.x, h - (sit ? 0.46 : 0), -p.n)
      if (p.trade && p.clip === 'Work' && (distance(p) < 3.25 || p.job !== 'weave')) {
        const angle = distance(p) < 3.25 ? Math.atan2(p.x - x, n - p.n) : p.yaw + Math.PI
        root.rotation.y = angle + Math.PI
      } else root.rotation.y = p.yaw + (sleep ? 0 : Math.PI)
      v.contact.isVisible = !sit && !sleep
      v.contact.position.set(p.x, h + 0.019, -p.n)
      const height = sleep ? 0.35 : sit ? 0.88 : p.child ? 1.32 : 1.81
      box.scaling.set(0.53, height, sleep ? 1.58 : 0.48)
      box.position.set(p.x, h + height * 0.5, -p.n)
      box.computeWorldMatrix(true)
    }
  }
  return { visuals, update }
}

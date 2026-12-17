// Packt die Blender-Module mit EXT_meshopt_compression. Knapp 60 Prozent kleiner, gleiche Knoten.
//
//   node modelle.mjs                 packt assets/modules und ../assets/modules, soweit vorhanden
//   node modelle.mjs ordner …        packt die angegebenen Ordner
//
// Nach jedem Blender-Lauf erneut starten. Bereits gepackte Dateien bleiben unverändert.
// Positionen werden nicht quantisiert: Das würde Skalierung und Versatz in die Knoten
// schreiben, kit.js setzt aber Deckel-Drehpunkte und Instanzen direkt aus den Knoten.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const folders = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['assets/modules', '../assets/modules'].map((f) => join(here, f)).filter(existsSync)
await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const packed = (path) => {
  const b = readFileSync(path)
  const json = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)))
  return json.extensionsUsed?.includes('EXT_meshopt_compression')
}
const transforms = (node) => JSON.stringify([node.getName(), node.getTranslation(), node.getRotation(), node.getScale()])
let before = 0,
  after = 0,
  count = 0
for (const folder of folders)
  for (const name of readdirSync(folder).filter((n) => n.endsWith('.glb'))) {
    const path = join(folder, name),
      size = statSync(path).size
    if (packed(path)) continue
    const doc = await io.read(path)
    const nodes = doc.getRoot().listNodes().map(transforms).join()
    // Vertex colours are tints between 0 and 1, eight bits per channel are enough.
    for (const mesh of doc.getRoot().listMeshes())
      for (const prim of mesh.listPrimitives()) {
        const colour = prim.getAttribute('COLOR_0')
        if (!colour || colour.getComponentType() !== 5126) continue
        const source = colour.getArray(),
          bytes = new Uint8Array(source.length)
        for (let i = 0; i < source.length; i++) bytes[i] = Math.round(Math.min(1, Math.max(0, source[i])) * 255)
        prim.setAttribute(
          'COLOR_0',
          doc.createAccessor().setType(colour.getType()).setArray(bytes).setNormalized(true).setBuffer(colour.getBuffer()),
        )
        if (!colour.listParents().some((p) => p !== doc.getRoot())) colour.dispose()
      }
    if (doc.getRoot().listNodes().map(transforms).join() !== nodes)
      throw Error('Knoten verändert: ' + path)
    doc
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
    await io.write(path, doc)
    before += size
    after += statSync(path).size
    count++
  }
const mb = (n) => (n / 1048576).toFixed(1).replace('.', ',') + ' MB'
console.log(count ? `${count} Module gepackt: ${mb(before)} → ${mb(after)}` : 'Alle Module sind bereits gepackt.')

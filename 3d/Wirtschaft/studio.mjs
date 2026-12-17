import { copyFileSync, readdirSync, existsSync } from 'node:fs'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { readFileSync as file, writeFileSync as write, mkdirSync as mkdir } from 'node:fs'
import { join, resolve } from 'node:path'
const here = fileURLToPath(new URL('.', import.meta.url))
const read = (path) => file(join(here, path), 'utf8')
const moduleText = async (name, define = {}) =>
  (
    await build({
      entryPoints: [join(here, name)],
      define,
      minify: true,
      bundle: true,
      write: false,
      legalComments: 'inline',
      format: 'iife',
      target: 'es2022',
    })
  ).outputFiles[0].text
export async function makeEconomy(root, inline = false, publicAssets = false) {
  const worker = await moduleText('MacroWorker.ts')
  const text = await moduleText('atlas.js', { __AV_WORKER__: JSON.stringify(worker) })
  const fonts = ['cinzel', 'alegreya', 'alegreya-sans']
  let content = read('Atlas.html'),
    visit = read('ego/world.html')
  const sockets = {},
    anchors = {},
    models = [],
    embedded = {}
  const local = join(here, 'assets/modules')
  const src =
    !publicAssets && existsSync(join(local, 'Char_Adult.glb')) ? local : join(here, '../assets/modules')
  if (!existsSync(join(src, 'Char_Adult.glb'))) throw Error('Zuerst npm run blender starten.')
  if (!inline) mkdir(join(root, 'assets/modules'), { recursive: true })
  for (const name of readdirSync(src).filter((n) => n.endsWith('.glb'))) {
    const path = join(src, name),
      target = join(root, 'assets/modules', name)
    const glb = file(path),
      model = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
    if (model.images?.length || model.textures?.length || model.buffers.some((b) => b.uri))
      throw Error('Externe Textur ' + name)
    for (const node of model.nodes)
      if (node.extras?.shard) {
        const map = (anchors[name.slice(0, -4)] ??= {})
        map[node.extras.shard] = node.extras.anchor
      }
    for (const node of model.nodes)
      if (node.name?.startsWith('SOCKET_')) sockets[name.slice(0, -4)] = node.translation
    if (!name.startsWith('Mount_') && !name.startsWith('Char_') && name !== 'FrontDoor.glb')
      models.push(name.slice(0, -4))
    if (inline) embedded[name] = glb.toString('base64')
    else if (resolve(path) !== resolve(target)) copyFileSync(path, target)
  }
  // CC0 photo textures of the main game, used by the ground of the visit.
  const pictures = {}
  const textures = ['leafy_grass_diff.jpg', 'forest_ground_04_diff.jpg', 'forest_ground_04_nor_gl.jpg']
  const shelf = publicAssets
    ? join(here, '../Texturen')
    : [join(here, 'Texturen'), join(here, '../Texturen')].find((d) => existsSync(join(d, textures[0])))
  if (!shelf) throw Error('Texturen fehlen: ' + textures.join(', '))
  if (!inline) mkdir(join(root, 'Texturen'), { recursive: true })
  for (const name of textures) {
    const path = join(shelf, name),
      target = join(root, 'Texturen', name)
    if (inline) pictures[name] = 'data:image/jpeg;base64,' + file(path).toString('base64')
    else if (resolve(path) !== resolve(target)) copyFileSync(path, target)
  }
  const preload = inline
    ? 'window.EGO_MODULES=' +
      JSON.stringify({ models: embedded }) +
      ';window.EGO_TEXTURES=' +
      JSON.stringify(pictures) +
      ';'
    : ''
  const game =
    preload +
    (await moduleText('ego/main.js', {
      __KIT__: JSON.stringify({ sockets, models, anchors }),
      __HAVOK__: JSON.stringify(
        file(new URL(import.meta.resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm'))).toString(
          'base64',
        ),
      ),
      'import.meta.url': '"file:///HavokPhysics.js"',
    }))
  for (const [i, tag] of ['CINZEL', 'SERIF', 'SANS'].entries()) {
    const family = fonts[i],
      path = import.meta.resolve(
        '@fontsource/' + family + '/files/' + family + '-latin-500-normal.woff2',
      )
    visit = visit.replace(
      'FONT_' + tag,
      'data:font/woff2;base64,' + file(new URL(path)).toString('base64'),
    )
    content = content.replace(
      'FONT_' + tag,
      'data:font/woff2;base64,' + file(new URL(path)).toString('base64'),
    )
  }
  content = content.replace('/*ATLAS*/', () => text.replaceAll('</script', '<\\/script'))
  const licenses = [
    '@babylonjs/core/license.md',
    '@babylonjs/havok/LICENSE',
    ...fonts.map((f) => '@fontsource/' + f + '/LICENSE'),
  ]
    .map((path) => {
      const dir = path.split('/').slice(0, -1).join('/')
      if (dir === '@babylonjs/havok')
        return file(new URL('../../LICENSE', import.meta.resolve(dir)), 'utf8')
      const pkg = fileURLToPath(import.meta.resolve(dir + '/package.json'))
      return file(join(pkg, '..', path.split('/').at(-1)), 'utf8')
    })
    .join('\n')
  mkdir(root, { recursive: true })
  write(join(root, 'Aventurien.html'), content + '\n<!--' + licenses.replaceAll('--', '—') + '-->')
  write(
    join(root, 'Siedlung.html'),
    visit.replace('/*VISIT*/', () => game.replaceAll('</script', '<\\/script')) +
      '\n<!--' +
      licenses.replaceAll('--', '—') +
      '-->',
  )
  return worker
}
if (process.argv[1] && resolve(process.argv[1]) === join(here, 'studio.mjs'))
  await makeEconomy(here, process.argv.includes('--inline'))

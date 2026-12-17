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
export async function makeEconomy(root) {
  const worker = await moduleText('MacroWorker.ts')
  const text = await moduleText('atlas.js', { __AV_WORKER__: JSON.stringify(worker) })
  const fonts = ['cinzel', 'alegreya', 'alegreya-sans']
  let content = read('Atlas.html')
  for (const [i, tag] of ['CINZEL', 'SERIF', 'SANS'].entries()) {
    const family = fonts[i],
      path = import.meta.resolve(
        '@fontsource/' + family + '/files/' + family + '-latin-500-normal.woff2',
      )
    content = content.replace(
      'FONT_' + tag,
      'data:font/woff2;base64,' + file(new URL(path)).toString('base64'),
    )
  }
  content = content.replace('/*ATLAS*/', () => text.replaceAll('</script', '<\\/script'))
  const licenses = ['@babylonjs/core/license.md', ...fonts.map((f) => '@fontsource/' + f + '/LICENSE')]
    .map((path) => {
      const dir = path.split('/').slice(0, -1).join('/')
      const pkg = fileURLToPath(import.meta.resolve(dir + '/package.json'))
      return file(join(pkg, '..', path.split('/').at(-1)), 'utf8')
    })
    .join('\n')
  mkdir(root, { recursive: true })
  write(join(root, 'Aventurien.html'), content + '\n<!--' + licenses.replaceAll('--', '—') + '-->')
  return worker
}
if (process.argv[1] && resolve(process.argv[1]) === join(here, 'studio.mjs')) await makeEconomy(here)

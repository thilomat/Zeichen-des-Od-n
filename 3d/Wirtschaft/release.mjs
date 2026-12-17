// Update only the embedded economics worker inside the committed campaign bundle.
// No other part of Odun-Babylon.js is compiled or replaced.
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Script } from 'node:vm'
import { makeEconomy } from './studio.mjs'
const source = dirname(fileURLToPath(import.meta.url))
const root = join(source, '..')
const target = join(root, 'Odun-Babylon.js')
const old = readFileSync(target, 'utf8')
const landmark = old.indexOf('Unbekannter Haushalt')
const prefix = 'new Blob([`'
const begin = old.lastIndexOf(prefix, landmark)
const end = old.indexOf('`],{type:"text/javascript"}', landmark)
if (
  landmark < 0 ||
  begin < 0 ||
  end < 0 ||
  end - begin > 120000 ||
  !old.slice(begin, end).includes('self.onmessage=')
)
  throw Error('Worker-Grenzen prüfen')
// The public tree is the source of truth for all original textures and settlement modules.
const worker = await makeEconomy(root, false, true)
const escaped = worker.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${')
const result = old.slice(0, begin + prefix.length) + escaped + old.slice(end)
new Script(result)
if (old !== result) {
  const tmp = target + '.worker.tmp'
  if (existsSync(tmp)) throw Error('Temporäre Datei existiert bereits')
  writeFileSync(tmp, result, { flag: 'wx' })
  renameSync(tmp, target)
}

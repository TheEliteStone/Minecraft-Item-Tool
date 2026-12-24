import { createRequire } from 'module'
import { existsSync, readdirSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import { open } from 'yauzl'

const require = createRequire(import.meta.url)

function listInstances() {
  const curse = join(homedir(), 'curseforge', 'minecraft', 'Instances')
  const prism = join(homedir(), 'AppData', 'Roaming', 'PrismLauncher', 'instances')
  const out = []
  if (existsSync(curse)) {
    for (const name of readdirSync(curse)) out.push(`curseforge:${name}`)
  }
  if (existsSync(prism)) {
    for (const name of readdirSync(prism)) out.push(`prism:${name}`)
  }
  return out
}

function countZip(path, pred) {
  return new Promise((resolve, reject) => {
    open(path, { lazyEntries: true }, (err, zip) => {
      if (err || !zip) return reject(err)
      let count = 0
      zip.readEntry()
      zip.on('entry', (entry) => {
        if (pred(entry.fileName.replace(/\\/g, '/'))) count += 1
        zip.readEntry()
      })
      zip.on('end', () => resolve(count))
      zip.on('error', reject)
    })
  })
}

const instances = listInstances()
console.log('instances', instances.length)
for (const id of instances) console.log(' ', id)

const vanilla = join(
  homedir(),
  'AppData',
  'Roaming',
  'PrismLauncher',
  'libraries',
  'com',
  'mojang',
  'minecraft',
  '1.21.1',
  'minecraft-1.21.1-client.jar'
)
const recipes = await countZip(vanilla, (name) => /^data\/minecraft\/recipes?\//.test(name) && name.endsWith('.json'))
const models = await countZip(vanilla, (name) => /^assets\/minecraft\/models\/item\/.+\.json$/.test(name))
console.log('vanilla 1.21.1 recipes', recipes, 'item models', models)

const atm = join(homedir(), 'curseforge', 'minecraft', 'Instances', 'All the Mods 10 - ATM10', 'mods')
const jars = readdirSync(atm).filter((name) => name.endsWith('.jar'))
console.log('ATM10 jars', jars.length)
console.log('sql.js', Boolean(require.resolve('sql.js')))

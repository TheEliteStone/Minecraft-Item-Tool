import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'fs'
import { join } from 'path'
import initSqlJs from 'sql.js'

const dump = join(process.cwd(), '.cache', 'sample-dump')
rmSync(dump, { recursive: true, force: true })
mkdirSync(join(dump, 'icons'), { recursive: true })
writeFileSync(
  join(dump, 'manifest.json'),
  JSON.stringify({
    packName: 'sample',
    minecraftVersion: '1.21.1',
    loader: 'neoforge',
    itemCount: 2,
    recipeCount: 1,
    dumpedAt: new Date().toISOString()
  })
)
writeFileSync(
  join(dump, 'items.json'),
  JSON.stringify([
    { id: 'minecraft:oak_planks', name: 'Oak Planks', mod: 'minecraft', tooltip: ['minecraft:oak_planks'], tags: ['minecraft:planks'], kind: 'item' },
    { id: 'minecraft:stick', name: 'Stick', mod: 'minecraft', tooltip: ['minecraft:stick'], tags: [], kind: 'item' }
  ])
)
writeFileSync(
  join(dump, 'recipes.jsonl'),
  JSON.stringify({
    id: 'minecraft:crafting/0',
    category: 'minecraft:crafting',
    categoryName: 'Crafting',
    inputs: [{ id: 'minecraft:oak_planks', count: 2 }],
    outputs: [{ id: 'minecraft:stick', count: 4 }],
    catalysts: [{ id: 'minecraft:crafting_table', count: 1 }],
    slots: [],
    extras: {}
  }) + '\n'
)
writeFileSync(join(dump, 'icons', 'minecraft_stick.png'), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))

const SQL = await initSqlJs()
const db = new SQL.Database()
db.run(`
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
  CREATE TABLE items (id TEXT PRIMARY KEY, name TEXT, mod TEXT, tooltip TEXT, tags TEXT, kind TEXT, icon TEXT);
  CREATE TABLE recipes (id TEXT PRIMARY KEY, category TEXT, category_name TEXT, json TEXT);
  CREATE TABLE recipe_inputs (recipe_id TEXT, item_id TEXT);
  CREATE TABLE recipe_outputs (recipe_id TEXT, item_id TEXT);
  CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT, catalysts TEXT);
`)
const manifest = JSON.parse(readFileSync(join(dump, 'manifest.json'), 'utf8'))
const items = JSON.parse(readFileSync(join(dump, 'items.json'), 'utf8'))
db.run('BEGIN')
for (const item of items) {
  db.run('INSERT OR REPLACE INTO items(id, name, mod, tooltip, tags, kind, icon) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    item.id,
    item.name,
    item.mod,
    JSON.stringify(item.tooltip ?? []),
    JSON.stringify(item.tags ?? []),
    item.kind === 'fluid' ? 'fluid' : 'item',
    ''
  ])
}
for (const line of readFileSync(join(dump, 'recipes.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean)) {
  const recipe = JSON.parse(line)
  db.run('INSERT OR REPLACE INTO recipes(id, category, category_name, json) VALUES (?, ?, ?, ?)', [
    recipe.id,
    recipe.category,
    recipe.categoryName,
    JSON.stringify(recipe)
  ])
  for (const input of recipe.inputs) db.run('INSERT INTO recipe_inputs(recipe_id, item_id) VALUES (?, ?)', [recipe.id, input.id])
  for (const output of recipe.outputs) db.run('INSERT INTO recipe_outputs(recipe_id, item_id) VALUES (?, ?)', [recipe.id, output.id])
}
db.run('INSERT INTO categories(id, name, catalysts) VALUES (?, ?, ?)', [
  'minecraft:crafting',
  'Crafting',
  JSON.stringify(['minecraft:crafting_table'])
])
db.run('COMMIT')
db.run('INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)', ['mode', 'complete'])
db.run('INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)', ['indexedAt', manifest.dumpedAt])

const mode = db.exec("SELECT value FROM meta WHERE key='mode'")[0].values[0][0]
const itemCount = db.exec('SELECT COUNT(*) FROM items')[0].values[0][0]
const recipeCount = db.exec("SELECT COUNT(*) FROM recipe_outputs WHERE item_id = 'minecraft:stick'")[0].values[0][0]
console.log(JSON.stringify({ mode, itemCount, recipeCount, minecraftVersion: manifest.minecraftVersion }))
if (mode !== 'complete' || itemCount !== 2 || recipeCount !== 1) process.exit(1)
